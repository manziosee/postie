# Connector setup

Postie reaches Groq, Box, Deepgram and Pinecone (and, if you choose, Gemini or Claude) through [Sprites connectors](https://docs.fly.io/sprites/concepts/connectors). Fly.io stores each credential and adds it to requests after they leave the Sprite. **No partner key goes in this repository, in `.env`, or on the Sprite.**

## 1. Add the connectors

In the Fly.io dashboard, choose your organization, then **Sprites → Connectors → Add connector**.

| Connector | What you need | Notes |
|---|---|---|
| Google Gemini (optional) | A free API key from [Google AI Studio](https://aistudio.google.com/apikey) | On the free plan, Google may use what you send to improve its products, and staff may read it. Send invented letters only. |
| Custom API, for Groq | A free key from [console.groq.com/keys](https://console.groq.com/keys). Name it `Groq`, base URL `https://api.groq.com/openai/v1`, key in the `Authorization` header with the prefix `Bearer` | Reads letters in both modes. Groq [doesn't keep them by default](https://console.groq.com/docs/your-data) and doesn't train on them, but may log requests for up to 30 days to fix faults or look into abuse. |
| Anthropic (optional, paid) | An API key from the Claude Console. Used instead of Gemini when connected | Set a low spending limit first. Only the Messages API and model list are forwarded. |
| Box | Sign in with Box and approve | Grants read and write to your whole Box account. A separate Box account for Postie is safer. |
| Deepgram | An API key | Saving the key runs a short billed test transcription. |
| Pinecone | An API key that can list, describe and create indexes, use vectors, and run inference | Postie creates an index called `postie-letters`. Indexes can only be deleted in the Pinecone console. |

### AgentMail, for email

1. Make a free account at [agentmail.to](https://agentmail.to) and create an API key.
2. Add the **AgentMail** connector with that key, and give it the same access prefix as the others.
3. Open **Connect email** in Postie. It makes its own address the first time.

The public version asks AgentMail to call `/webhook/agentmail` whenever an email arrives. The call wakes the Sprite, its signature is checked with a secret that can only prove a call is genuine, and the email itself is fetched through the connector. The private version can't be called from outside, so it looks every hour from 06:30 to 22:30.

The free plan allows 3 inboxes and 3,000 emails a month, 100 a day. Postie uses one inbox for everyone and accepts mail only for an address whose owner has written from it with a code. AgentMail's terms don't allow health records or bank account and card data, and ask for users aged 18 or over, so Postie says so when people register.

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

## Telegram (optional)

Telegram lets people forward messages and photos to Postie as if it were a contact. It is off until you do this:

1. In Telegram, write to @BotFather, send `/newbot`, and copy the token.
2. In Fly.io, add two **Custom API** connectors. Both put the token in the address (`url_path`), and both allow only the `postie-` name prefix.

| Provider name | Base address |
|---|---|
| `telegram` | `https://api.telegram.org/bot{token}` |
| `tgfiles` | `https://api.telegram.org/file/bot{token}` |

3. Restart Postie. "Connect Telegram" then appears on the Connect page. A chat is linked only by a code from that page, and login codes are never read.

This needs a public address, so it works on the demo Sprite, not on the private one.

## Good to know

- **Gemini.** The connector forwards `generateContent`, not the newer Interactions API.
- **Pinecone.** Just after its index is created, the gateway may answer 502 for a minute. Run the test again.

- **Groq.** The free plan allows about 100 requests a day and few words a minute, so letters added at the same moment wait for each other.

Not yet run against a live account:

- **Claude.** Postie asks for a fallback model through a beta header, which the gateway needs to pass on.

## Which mode uses what

| | Demo mode | Personal mode |
|---|---|---|
| Gemini | Off. Its free terms rule out visitors in Europe, and Google staff may read what is sent. With a paid plan and no Groq, deploy with `POSTIE_VISITOR_AI=on` | Only with `POSTIE_READER=gemini`. Invented letters only on the free plan |
| Groq | Reads visitors' uploads after they accept a notice: up to 3 pages, 5 letters each, 40 letters a day in all | Yes, up to 6 photos or a PDF. The deploy script sets `POSTIE_READER=groq`, so nothing else is tried if Groq can't be reached |
| Claude | Reads visitors' uploads, within a daily limit | Yes |
| Deepgram | Yes, within a daily limit | Yes |
| Box | Off, so visitors' letters are not copied | Inbox and archive |
| Pinecone | Off, for the same reason | Search |
