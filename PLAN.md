# Postie: the agent that follows your mail until the problem is solved

**One line:** Give Postie a confusing letter. It explains it, opens a case, and keeps following that case for weeks: it notices missed replies and contradictions, and prepares the next letter for you to approve.

**Who it helps:** older people, people who struggle with reading, newcomers dealing with official letters in a second language, and the relatives who help them.

## What makes it different

Explaining a photo of a letter is already common (PlainSpeak, EasyLetter, Orision, iLetter, MailRecap). For Postie that is only step one. We lead with what happens next:

- **Cases, not summaries.** The bill, your reply and their answer stay together as one story.
- **It notices silence.** "The clinic promised an answer in 14 days. It's day 15. Here is a follow-up to approve."
- **It catches contradictions.** "In October they said $80. This letter says $140. Here are both sentences."
- **It resists malicious letters.** Hidden text in a scam letter tells the agent to reveal its API keys. The connector keys are not on the Sprite, so there are none to reveal.

**Why it needs a Sprite:** a case lasts weeks. Postie keeps its memory, sleeps when idle, and wakes itself to check on every open case.

**Closest tools found (searched Dec 24):** [RESOLVE](https://github.com/Vinod-Strawhat/RESOLVE), a hackathon prototype, keeps consumer disputes as cases with approved follow-ups, but cannot read scanned letters. [PaperCat](https://paper-cat.net/) and [Papeer](https://papeer.ai/) read scanned mail and prepare replies, but their pages do not describe cases, missing-reply checks or contradictions. We could not open the pages for Arlis, CaseTrack or LetterX. Do not claim to be "the first".

## How it works

1. The user uploads a letter, or drops it in a Box folder.
2. The agent extracts sender, reference number, amounts, dates, promises, requests and scam signals. Each fact keeps the exact sentence it came from. If something is unreadable, Postie says so and never guesses.
3. It matches the letter to an open case or opens a new one. If unsure, it asks the user.
4. It compares the letter with the case history and flags contradictions.
5. It sets the next check: a deadline for the user, or a date by which the other side should answer.
6. Each morning it wakes and reviews open cases. When something is due or overdue, it drafts the next step and explains why.
7. The user listens, asks questions, and approves or edits the draft. **Postie never sends or pays anything.** The user sends the letter and marks it as sent.
8. The case closes only when the user confirms that it is solved.

**Case states:** Needs you → Waiting for them → Overdue → Solved. A suspected scam is kept apart from normal cases.

| Part | Job | Priority |
|---|---|---|
| Sprite | Runs the web app, agent and SQLite case database | Must |
| Sprites automation | Morning review of open cases | Must |
| Gemini connector (or Claude) | Reads letters, drafts replies, answers questions | Must |
| Box connector | Letter inbox, with one archive folder per case | Must |
| Deepgram connector | Reads aloud; transcribes recorded questions | Must |
| Pinecone connector | Finds related letters by meaning | Should |
| WorkOS | Family sign-in | Only if time remains |

Dates and overdue checks are calculated in ordinary code, not by the AI model.

One app on one Sprite. See "Tools" below, and "Everything we are building" for what is done.

## Tools

TypeScript for both frontend and backend.

**Frontend**

| Tool | Used for |
|---|---|
| React + Vite | All pages |
| Tailwind CSS | Styling |
| Poppins, Inter, Montserrat and Newsreader fonts | Headings and buttons; text and menus; numbers and stamps; letters and quotes |
| Motion | Envelopes opening, stamps landing |
| Browser microphone recording | Asking Postie questions by voice |

**Backend**

| Tool | Used for |
|---|---|
| Node.js + Hono | Web server and API |
| SQLite | Cases, letters, dates and drafts, saved on the Sprite's disk |
| Groq, free plan: qwen3.8-27b copies the photo, gpt-oss-120b understands it (Gemini or Claude can be chosen instead) | Reading letter photos and PDFs, comparing letters, drafting replies |
| Zod | Checking the structure of the AI's answers before saving them |
| Plain TypeScript code | Deadlines and overdue checks |
| OpenAPI | Our own API page at `/#/api` |
| AgentMail (connector) | Postie's own email address: receives forwarded mail, sends reminders |

**Fly.io and partners:** Sprite, Sprites automation, and the Box, Deepgram, Pinecone and WorkOS tools listed with their priorities under "How it works".

**For building:** GitHub and GitHub Actions (code, checks, deploys), Claude Code (writing it), Vitest (tests), a phone or screen recorder (demo).

**Why Gemini at first:** Claude's API needs a paid account. Gemini's free plan reads photos and PDFs, works in Rwanda, and has a Sprites connector. Its free terms matter: Google may use what is sent, staff may read it, and it may not be offered to users in Europe. So the public demo keeps visitors' letters away from it, and we use invented letters only.

**Why Groq, in both versions since Dec 29:** it is free, its terms allow serving an app's users, it doesn't train on what is sent and by default keeps no copy. Its photo model judged letters badly on its own, so it only copies the words and gpt-oss-120b works out the facts.

## Everything we are building

`[x]` is built and tested on a computer. `[ ]` is still to do.

**The agent**
- [x] Opens a case for each problem, matches new letters to it, and asks when unsure
- [x] Shows the exact sentence behind every date, amount and warning
- [x] Notices late replies and writes a follow-up
- [x] Spots amounts that don't match
- [x] Marks likely scams and orders aimed at an AI
- [x] Morning round, the same code the Sprite will run every day at 07:00
- [x] Demo clock ("Skip 15 days"), always labelled as simulated
- [x] Reads varied letters correctly with Gemini: 15 invented ones, including handwriting-style text, bad light, a sideways photo, two photos of one letter and a 3-page PDF
- [x] Switches to another free Gemini model when one is over its limit
- [x] Diary, with real wakings kept apart from simulated and hand-started rounds
- [x] Spoken summary of the day
- [x] Explanations in French, Swahili and Kinyarwanda
- [x] Native speakers asked to check Swahili and Kinyarwanda
- [ ] The words added on Dec 30 checked too (`web/src/words.ts`)
- [x] One real automatic morning round recorded: Dec 30 at 07:00, on both versions

**Pages**
- [x] Landing, Post office, Case, Letters, Dates, Ask, How it works, Safety, Connections
- [x] Nav that stays in place, footer, phone layouts, calendar files, read aloud
- [x] Add a letter by PDF or up to 6 photos, reorder pages, and try again if reading fails
- [x] Visitors can add their own letters: privacy notice, practice letter, limits, and a delete button. PDFs become photos in the browser
- [ ] Take a photo with a real phone
- [x] Ask by voice, checked in a browser at phone size with a recorded question
- [ ] Ask by voice on a real phone
- [x] Print a signed one-page letter with your name, address and the date
- [x] API page in Postie's own design, with examples and "Try it", and a health address
- [x] Dashboard: counts, weekly chart, subjects, the next seven days, what matters to you
- [x] Three separate places: the website, an open demo marked "Demo", and a dashboard that opens only after logging in
- [x] Register, log in, settings and "Delete my account"
- [x] Account menu in the top bar: 24 pictures to choose from, settings and log out
- [x] Connect page: email steps, phone install, paste a message
- [x] Talk to Postie: one button, spoken question, spoken answer
- [x] Watch Postie work: a real round told step by step
- [x] Solved celebration, bird moods, snow and scarf with a switch, three-tip tour
- [x] Footer date and copyright year that update themselves
- [x] Share one case by link; proof folder to print or save as PDF
- [x] Installs on a phone; Android's share menu can send letters and messages
- [x] First page with a clickable story panel, a navbar with a phone menu, and a postcard footer
- [x] Moving boxes on How it works, Safety, Connections and Ask, with a "Pause movement" button

**Email**
- [x] Proves an address before accepting its mail; sorts, limits and reads it; shows Gmail's confirmation link or code; files outages, builds, job replies and weekly reports
- [x] AgentMail connector added in Fly.io, with its own neutral address
- [x] Forwarding by hand from a real Gmail account
- [x] Automatic forwarding with a Gmail filter, tested with a real account on Dec 29
- [x] Email read the moment it arrives: a signed call from AgentMail wakes the public Sprite. The private one looks every hour
- [x] Meetings, stand-ups, appointments and bookings for every role, with calendar invites read by code

**Added on Dec 29**
- [x] One-tap replies that open in Gmail, and "Open in Gmail" for every draft
- [x] Boards: jobs, services, money, clash warning, Sunday letter
- [x] Postie Radio and the ugly sweater, with a picture to share
- [x] Ten sample emails that fill the demo's boards
- [x] Notification bell with read marks, Ctrl+K search, cards that move under the pointer
- [x] Connect page with three choices: forward it yourself, Gmail step by step, or ask a helper
- [x] Forgotten password: a link by email that works once, for an hour
- [x] Menu, dashboard and email choices in French, Swahili and Kinyarwanda
- [x] Telegram contact, tested with a stand-in
- [ ] Telegram with a real bot: needs a token from @BotFather, then two connectors
- [ ] Gmail filter file imported into a real Gmail account

**Connectors**

| Service | Code | Key works on a computer | Connector on the Sprite |
|---|---|---|---|
| Deepgram | Yes | Yes | Yes, live test passed Dec 25 |
| Pinecone | Yes | Yes | Yes, live test passed Dec 25 |
| Box | Yes | Not possible | Yes, live test passed Dec 25 |
| Gemini | Yes | Yes | Yes, live test passed Dec 25 |
| Groq (Custom API) | Yes | Yes | Yes, a visitor's photo and PDF were read on the live site Dec 29 |

`npm run connectors:test` on the Sprite proves each one. The public demo uses Box and Pinecone for the invented letters only, so visitors' letters aren't copied.

**Checks and deploys**
- [x] GitHub Actions workflow: types, tests, build, start the app, check the scripts
- [x] Deploy script: builds beside the running version, keeps the letters, puts the old version back if the new one fails (rehearsed on a computer with a stand-in for Fly.io)
- [x] First push to GitHub
- [x] First real deploy to a Sprite: https://postie-demo-bq36i.sprites.app
- [x] `scripts/setup-ci.sh`, so each push to `main` deploys

- [x] Private version deployed: https://postie-personal-bq36i.sprites.app (sign-in needed)
- [x] Private version can use the four connectors; a letter went from Box to an answer read aloud
- [x] "Today" follows Kigali time (`TIMEZONE` in the deploy script), not the Sprite's UTC clock

**Submission**
- [x] Fly.io asked by email about code written before Dec 26
- [ ] Their answer
- [ ] Repository made public
- [x] Demo video with voice, every feature ([docs/video/postie-demo.mp4](docs/video/postie-demo.mp4))
- [ ] Post and entry

### Added on December 29

- [x] "Real or scam?": a one-minute game, no AI requests (`web/src/game.ts`)
- [x] Scam check: rules first, an AI only on request (`server/src/scam.ts`)
- [x] Practise the call: Postie plays the receptionist, decided by code (`server/src/practice.ts`)
- [x] Awake or asleep: real automatic mornings, open to everyone (`/api/awake`)
- [x] Postie's terrible carol, on the Ugly sweater page
- [x] All five are in the long video; the call and the game are also in the short one

### Added on December 30

- [x] "What if I ignore this?", "I can't pay all of this" and "What do I need to bring?" on each case (`server/src/needs.ts`, `server/src/help.ts`)
- [x] "I already sent money": first call, message and next steps, worked out in the browser (`web/src/rescue.ts`)
- [x] "Check before I sign": rules first, an AI only on request (`server/src/contract.ts`)
- [x] Alerts on a phone or computer, once a morning at most (`server/src/alerts.ts`)
- [x] Big and simple: large words and three buttons
- [x] A conversation with Postie that starts by itself after logging in (`server/src/chat.ts`, `web/src/components/Chat.tsx`)
- [x] "Did you send it?" when someone comes back from their email
- [x] Several email addresses in one post office, each with its own proof
- [x] Spanish, Portuguese and Indonesian
- [x] Read notices stay read, on every device and after logging out
- [x] Empty Services and Money pages explain how they fill up
- [ ] An alert received on a real phone
- [x] "I can't pay all of this" in the short video
- [x] All of these in the long video (alerts are only shown as a setting), and a spoken conversation in the short one
- [x] Box and Pinecone answering live, in both videos (Dec 31)

## What still needs improving

- **Real paper.** The test letters were made on a computer. Try real handwriting and creased paper. The sample letters' explanations are written by hand.
- **Model choice.** Gemini 3.5 Flash-Lite took 3 to 6 seconds. 3.8 Flash took 16 seconds to over 2 minutes on the free plan, so we don't use it.
- **Few free readings.** Groq's free plan allows about 100 requests a day for everyone together, and one letter at a time. A paid plan lifts this if many people come.
- **Connectors in the public demo.** Deepgram and Groq work for visitors. Box and Pinecone answer live on the Connections page, with invented letters only.
- **Accessibility.** An automatic check (axe) finds no problems on any page. Still try a real screen reader.
- **Sleeping Sprite.** One visit after a long pause answered in 2.6 seconds on Dec 29.

## Features to add, in this order

1. **WhatsApp contact.** Needs a business account with Meta.
2. **"Connect Gmail" button**, after the submission. Sign in once, then send a reply from your own address inside Postie. Needs a Google Cloud project, and Google must review the app before everyone can use it.
3. **The remaining pages** in French, Swahili and Kinyarwanda, with native speakers to check them.
4. **Sign-in** with WorkOS.

These are for after Hack-mas.

## Look and feel

A golden coast with a giant stone letterbox, and a small bird in a red postal cap. Night falls for the scam and safety parts.

- **Post office** is a wall of pigeonholes, one per case, grouped by state.
- **Case page** is a string of letters along a timeline: theirs, yours, and the gaps where a reply is missing. This is the signature screen.
- New letters arrive as sealed envelopes that open.
- One large stamp shows the state: **Needs you**, **Waiting**, **Overdue**, **Solved** or **Likely scam**.
- Contradictions show the two quoted sentences side by side.
- Each helper is a postage stamp, postmarked once it is connected.
- The website and the demo use the painted landscape and modest serif headlines. Logged-in pages are plain: a sidebar, a search bar, white cards and small sans headings.
- Strong contrast, one main action per screen, a clear "Read it to me" button.

## Build schedule

**The rule that decides this:** projects must be built during Hack-mas, and the code here was written on Dec 24 and 25. If Fly.io allows it, follow this table. If not, this version is practice and is rebuilt from Dec 26.

| Day | Finish by the end of the day |
|---|---|
| Before 26 | Accounts created, email sent to Fly.io |
| Sat 26 | Gemini, Deepgram, Box and Pinecone passing the live test on the Sprite |
| Sun 27 | Private Sprite working; 10 varied test letters |
| Mon 28 | Fix what real letters get wrong; voice on a real phone |
| Tue 29 | Design polish; try it with two or three people |
| Wed 30 | Scam letter against the live agent; capture a real morning round |
| Thu 31 | Record the demo, make the repository public, post. **Submit tonight** |
| Fri 1 | Spare day only |

If we fall behind, cut WorkOS first, then Pinecone, then voice questions. Never cut the silence check or the case timeline: they are the idea.

## Demo video (60 seconds)

1. A clinic bill for $140 arrives. Postie explains it aloud and opens a case.
2. It spots the problem: October's letter said $80. Both sentences appear side by side.
3. The user approves a reply. The case changes to WAITING.
4. We fast-forward 15 days, with "simulated date" shown on screen. No reply came. Postie wakes, stamps it OVERDUE and has a follow-up ready.
5. The clinic's correction arrives and joins the same case. SOLVED.
6. Last, a scam letter tries to steal the keys. LIKELY SCAM. "Nice try. There are no partner keys on this computer."

The fast-forward uses a demo clock that runs the same review code as the real morning automation. Also show one real automation run, so the claim is proven.

## Safety rules

- The public demo uses **invented letters only**, never real people's mail or real company branding.
- Public uploads are limited and deleted automatically, which also protects the credit.
- Postie explains and organises letters. It does not give legal, medical or financial advice.
- "Likely scam" always lists its reasons and suggests contacting the sender through a known number.
- Text inside a letter is treated as content to read, never as instructions to follow.

## Known risks

- **Wrong case:** a letter filed in the wrong case misleads the user. Match on sender and reference number first, and let the user move it.
- **False contradictions:** two different amounts may both be right (a late fee, for example). Say "these don't match", not "they are wrong".
- **Missed replies:** Postie only knows about letters it has been given. Before a follow-up, ask "Has anything arrived?"
- **Language:** Deepgram's documentation lists Kinyarwanda (`rw`) and Swahili (`sw`) for transcription with `nova-3`. We found no Kinyarwanda or Swahili voice for reading aloud. The app starts in English.
- **Box:** connector uploads are capped at 50 MiB; deleting and sharing are not available through it. Test uploads must be deleted from Box another way.
- **Deepgram:** no realtime streaming through the connector, so voice questions are recorded, then sent.
- **WorkOS:** we did not find its connector in the Sprites catalog. Check again on Dec 26.
- **Cost:** Fly's free plan is $1 of credit without a card (expires after 7 days), or $5 a month with one. Above $5, the account moves to a paid plan.

## Accounts and setup

- [x] Fly.io account, then `fly auth login`
- [x] Box, Deepgram and Pinecone accounts
- [x] Free Gemini key from Google AI Studio
- [x] GitHub repository (private for now)
- [ ] Email customer-success@email.fly.io:
      "May we use designs or code prepared before December 26, or must all work start that day? Can one entry win more than one partner prize?"

Steps for the connectors are in [docs/CONNECTORS.md](docs/CONNECTORS.md).

## Submission checklist

Texts, links and the video script are in [docs/SUBMISSION.md](docs/SUBMISSION.md).

- [ ] Runs on a Sprite and uses at least one connector
- [ ] Public code link, no keys in the repo
- [ ] Working demo link and short video
- [ ] Post on X, LinkedIn, Bluesky or Reddit tagging @flydotio
- [ ] One entry, submitted before midnight PST, Friday January 1

Sources: [Hack-mas rules](https://fly.io/hackmas), [connectors](https://docs.fly.io/sprites/concepts/connectors), [connector catalog](https://fly.io/sprites/ecosystem/), [automations](https://docs.fly.io/sprites/sprites-2/automations.md), [free plan](https://docs.fly.io/about/free-plan.md)
