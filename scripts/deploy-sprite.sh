#!/usr/bin/env bash
# Puts Postie on a Fly.io Sprite, or updates it.
#
#   scripts/deploy-sprite.sh demo      public URL, separate sample mailbox per visitor
#   scripts/deploy-sprite.sh personal  private URL, your own mailbox, Box and Pinecone on
#
# Optional: SPRITE=name  ORG=fly-org  TIMEZONE=Africa/Kigali
#           POSTIE_VISITOR_AI=on  visitors may add letters with Gemini; only on its paid plan
#           POSTIE_READER=groq|gemini|claude  the only service that reads letters (personal: groq)
# Uses your `fly auth login`, or SPRITE_TOKEN when it is set (as in GitHub Actions).
#
# The new version is built beside the running one, then swapped in. If it does not
# answer with its own version, the previous one is put back and this script fails.
set -euo pipefail

command -v fly >/dev/null || fly() { flyctl "$@"; } # GitHub Actions installs only flyctl

MODE="${1:-}"
[[ "$MODE" == demo || "$MODE" == personal ]] || { sed -n '2,10p' "$0"; exit 1; }
SPRITE="${SPRITE:-postie-$MODE}"
TIMEZONE="${TIMEZONE:-Africa/Kigali}"
HOME_DIR="${SPRITE_HOME:-/home/sprite}"
APP="$HOME_DIR/postie"
DATA="$HOME_DIR/postie-data" # outside the code, so a deploy never touches the letters
PORT="${APP_PORT:-8080}"
org=(); [[ -n "${ORG:-}" && -z "${SPRITE_TOKEN:-}" ]] && org=(-o "$ORG") # a token already names its organization
settings=("POSTIE_MODE=$MODE" "POSTIE_DATA_DIR=$DATA" "TZ=$TIMEZONE") # TZ decides when "today" begins
[[ "$MODE" == demo && -z "${POSTIE_READER:-}" ]] || settings+=("POSTIE_READER=${POSTIE_READER:-groq}")
[[ -n "${POSTIE_VISITOR_AI:-}" ]] && settings+=("POSTIE_VISITOR_AI=$POSTIE_VISITOR_AI")
# AgentMail calls the public version when an email arrives. The private one is closed to it, so it looks every hour.
if [[ "$MODE" == demo && -z "${CI:-}" ]]; then
  URL="$(fly sprites url "${org[@]}" "$SPRITE" 2>/dev/null | grep -oE 'https://[a-z0-9.-]+\.sprites\.app' | head -1 || true)"
  [[ -z "$URL" ]] || settings+=("POSTIE_URL=$URL")
fi
service_env=(-e "PORT=$PORT"); for s in "${settings[@]}"; do service_env+=(-e "$s"); done

on_sprite() { fly sprites exec "${org[@]}" -s "$SPRITE" --no-stdin --no-port-forward --timeout "${LIMIT:-2m}" -- bash -lc "$1"; }
die() { echo "$*" >&2; exit 1; }

cd "$(dirname "$0")/.."
[[ -n "${SPRITE_TOKEN:-}" ]] || fly auth whoami >/dev/null || die "Sign in first: fly auth login"

if [[ -n "${CI:-}" ]]; then
  fly sprites config "${org[@]}" "$SPRITE" >/dev/null || die "GitHub can't reach the Sprite $SPRITE. Deploy once from your computer first, then run scripts/setup-ci.sh."
else
  names="$(fly sprites list "${org[@]}" -q --prefix "$SPRITE")"
  grep -qxF "$SPRITE" <<<"$names" || fly sprites create "${org[@]}" "$SPRITE" --skip-console
fi

VERSION="${GITHUB_SHA:-$(git rev-parse HEAD 2>/dev/null || echo local)}"
VERSION="${VERSION:0:12}-$(date -u +%Y%m%d%H%M%S)"
echo "Copying version $VERSION (never .env, data, docs or node_modules)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
echo "$VERSION" > "$work/VERSION"
tar czf "$work/postie.tar.gz" --exclude=./docs --exclude=./node_modules --exclude=./web/dist --exclude=./data --exclude='.env' --exclude=./.git --exclude=./VERSION . -C "$work" VERSION
# Through exec, because `file push` does not work with a Sprites token.
fly sprites exec "${org[@]}" -s "$SPRITE" --stdin --no-port-forward --timeout 5m -- bash -c "cat > $HOME_DIR/postie.tar.gz" < "$work/postie.tar.gz"
sum="$(sha256sum < "$work/postie.tar.gz" | cut -d' ' -f1)"
on_sprite "echo '$sum  $HOME_DIR/postie.tar.gz' | sha256sum -c --quiet" || die "The upload did not arrive whole."

echo "Building it beside the running version"
LIMIT=10m on_sprite "set -e
rm -rf $APP.next && mkdir -p $APP.next $DATA
tar xzf $HOME_DIR/postie.tar.gz -C $APP.next --no-same-owner && rm -f $HOME_DIR/postie.tar.gz
cd $APP.next
node -e 'const [a,b]=process.versions.node.split(\".\");if(+a<22||(+a===22&&+b<13)){console.error(\"Postie needs Node 22.13 or newer, found \"+process.version);process.exit(1)}'
npm ci --no-audit --no-fund
npm run build"

# A private mailbox must be private before anything is served.
[[ "$MODE" == demo || -n "${CI:-}" ]] || fly sprites config update "${org[@]}" "$SPRITE" --url-auth sprite

echo "Swapping it in"
on_sprite "set -e
rm -rf $APP.previous
if [ -d $APP ]; then mv $APP $APP.previous; fi
mv $APP.next $APP"

# From GitHub only the code changes: Fly.io's service command does not work with a Sprites
# token, so the Sprite restarts its own service. To change settings, deploy from a computer.
start() {
  if [[ -z "${CI:-}" ]]; then
    fly sprites services register "${org[@]}" -s "$SPRITE" http --port "$PORT" --cwd "$APP" "${service_env[@]}" -- bash -lc "npm start" || return 1
  fi
  on_sprite "sprite-env services restart http >/dev/null"
}
healthy() {
  on_sprite "for i in \$(seq 30); do curl -fsS -m 3 http://localhost:$PORT/api/health 2>/dev/null | grep -qF '\"version\":\"$VERSION\"' && exit 0; sleep 1; done; exit 1"
}

if ! { start && healthy; }; then
  echo "The new version did not start. Its last lines:" >&2
  on_sprite "sprite-env services logs http --lines 20" >&2 || true
  on_sprite "[ -d $APP.previous ] && rm -rf $APP.failed && mv $APP $APP.failed && mv $APP.previous $APP" || die "There is no earlier version to go back to."
  start || die "The earlier version was put back but could not be restarted."
  die "The earlier version was put back. Nothing was deployed."
fi

if [[ -z "${CI:-}" ]]; then
  echo "Scheduling the morning round (07:00 $TIMEZONE)"
  fly sprites automations create "${org[@]}" -s "$SPRITE" morning-round --cron '0 7 * * *' --timezone "$TIMEZONE" \
    --exec --after sleep_if_woken --timeout 10m -- bash -lc "cd $APP && env ${settings[*]@Q} POSTIE_ROUND=automation npm run review"

  [[ "$MODE" == demo ]] || fly sprites automations create "${org[@]}" -s "$SPRITE" mail-check --cron '30 6-22 * * *' --timezone "$TIMEZONE" \
    --exec --after sleep_if_woken --timeout 5m -- bash -lc "cd $APP && env ${settings[*]@Q} npm run mail"

  [[ "$MODE" == personal ]] || fly sprites config update "${org[@]}" "$SPRITE" --url-auth public
fi

echo; echo "Version $VERSION is running. Connectors this Sprite can use:"
on_sprite "cd $APP && npm run --silent connectors" || true
[[ -n "${CI:-}" ]] || { echo; fly sprites url "${org[@]}" "$SPRITE"; }
