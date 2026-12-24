#!/usr/bin/env bash
# Lets GitHub Actions deploy to one Sprite. Run it once, after the first deploy.
#
#   ORG=your-fly-org scripts/setup-ci.sh [sprite-name]     (default: postie-demo)
#
# The token goes straight from Fly.io to GitHub's secret store. It is never printed or
# saved here, works on this one Sprite only, and stops working after 60 days.
set -euo pipefail

SPRITE="${1:-postie-demo}"
[[ -n "${ORG:-}" ]] || { sed -n '2,7p' "$0"; echo; echo "Your organizations:"; fly orgs list; exit 1; }
cd "$(dirname "$0")/.."
gh repo view >/dev/null || { echo "Connect this folder to its GitHub repository first." >&2; exit 1; }
fly sprites config -o "$ORG" "$SPRITE" >/dev/null || { echo "Deploy once first: ORG=$ORG scripts/deploy-sprite.sh demo" >&2; exit 1; }

token="$(fly tokens create sprites --org "$ORG" --name "github-$SPRITE" --sprite "$SPRITE" --expiry 1440h)"
[[ -n "$token" ]] || { echo "Fly.io returned no token." >&2; exit 1; }
printf %s "$token" | gh secret set SPRITE_TOKEN
gh variable set FLY_ORG --body "$ORG"
gh variable set SPRITE_NAME --body "$SPRITE"
[[ -z "${TIMEZONE:-}" ]] || gh variable set TIMEZONE --body "$TIMEZONE"
echo "Done. Every push to main that passes its checks now deploys to $SPRITE."
