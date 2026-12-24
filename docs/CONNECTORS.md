# Connector setup

Postie reaches Claude, Box, Deepgram and Pinecone through [Sprites connectors](https://docs.fly.io/sprites/concepts/connectors). Fly.io stores each credential and adds it to requests after they leave the Sprite. **No partner key goes in this repository, in `.env`, or on the Sprite.**

## 1. Add the connectors

In the Fly.io dashboard, choose your organization, then **Sprites → Connectors → Add connector**.

| Connector | What you need | Notes |
|---|---|---|
| Anthropic | An API key from the Claude Console | Set a low spending limit first. Only the Messages API and model list are forwarded. |
| Box | Sign in with Box and approve | Grants read and write to your whole Box account. A separate Box account for Postie is safer. |
| Deepgram | An API key | Saving the key runs a short billed test transcription. |
| Pinecone | An API key that can list, describe and create indexes, use vectors, and run inference | Postie creates an index called `postie-letters`. Indexes can only be deleted in the Pinecone console. |

## 2. Give your Sprite access

A connector with no access policy refuses every Sprite. On each one, open the access settings, turn off **Allow all sprites**, set the name prefix to your Sprite's name (`postie-demo` or `postie-personal`), and save.

A prefix also matches longer names: `postie` would match `postie-test`.

## 3. Check

See what the Sprite can reach:

```bash
fly sprites exec -s postie-demo -- bash -lc "cd ~/postie && npm run connectors"
```

Then make one small real request to each connected service, through the same code the app uses:

```bash
fly sprites exec -s postie-demo -- bash -lc "cd ~/postie && npm run connectors:test"
```

The live test costs a little on each account. It leaves a test file in Box under "Postie archive / Connection test" and one test entry in Pinecone. Use `postie-personal` in both commands for the personal Sprite.

| Status | Meaning |
|---|---|
| `connected` | Ready |
| `restricted` | The connector exists, but its policy doesn't include this Sprite |
| `available` | Not set up yet |
| `not_on_sprite` | You are running this on your own computer |

The first command also prints Fly.io's usage example for each connector.

## Confirm on the first real run

These parts follow the documentation but have not been run against live accounts yet:

- **Box uploads.** Box takes uploads on a different host from its other calls, and Fly.io's page doesn't show the gateway path. Postie uses `/api/2.0/files/content`. If archiving fails, compare it with the printed usage example and set `BOX_UPLOAD_PATH`.
- **Pinecone.** Creating the index, `/embed`, and `/indexes/postie-letters/query`.
- **Claude.** Postie asks for a fallback model through a beta header, which the gateway needs to pass on.

## Which mode uses what

| | Demo mode | Personal mode |
|---|---|---|
| Claude | Reads visitors' uploads, within a daily limit | Yes |
| Deepgram | Yes, within a daily limit | Yes |
| Box | Off, so visitors' letters are not copied | Inbox and archive |
| Pinecone | Off, for the same reason | Search |
