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
| Claude connector | Reads letters, drafts replies, answers questions | Must |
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
| Newsreader and Geist fonts | Headlines and letters; everything else |
| Motion | Envelopes opening, stamps landing |
| Browser microphone recording | Asking Postie questions by voice |

**Backend**

| Tool | Used for |
|---|---|
| Node.js + Hono | Web server and API |
| SQLite | Cases, letters, dates and drafts, saved on the Sprite's disk |
| Claude API, Sonnet 5.6 | Reading letter photos and PDFs, comparing letters, drafting replies |
| Zod | Checking the structure of the AI's answers before saving them |
| Plain TypeScript code | Deadlines and overdue checks |

**Fly.io and partners:** Sprite, Sprites automation, and the Box, Deepgram, Pinecone and WorkOS tools listed with their priorities under "How it works".

**For building:** GitHub and GitHub Actions (code, checks, deploys), Claude Code (writing it), Vitest (tests), a phone or screen recorder (demo).

**Test first on Dec 26:** Fly.io has an official Anthropic connector, so the Claude key can stay off the Sprite too. Confirm it works with our account.

**Claude API cost:** paid by usage, normally separate from a Claude subscription. Set a low spending limit, because the demo is public.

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
- [ ] Reads 10 varied real-format letters correctly with Claude (needs the connector)
- [ ] One real automatic morning round, recorded as proof

**Pages**
- [x] Landing, Post office, Case, Letters, Dates, Ask, How it works, Safety, Connections
- [x] Nav that stays in place, footer, phone layouts, calendar files, read aloud
- [ ] Add a letter by photo, PDF or drag and drop, checked with real files (needs Claude)
- [ ] Ask by voice, checked on a real phone (needs Deepgram)

**Connectors** (code is written; none has run against a live account)
- [ ] Claude
- [ ] Deepgram
- [ ] Box: inbox, archive, and the upload path, which is a guess until tested
- [ ] Pinecone

`npm run connectors:test` on the Sprite proves each one. The public demo keeps Box and Pinecone off so visitors' letters aren't copied, so film those two in personal mode.

**Checks and deploys**
- [x] GitHub Actions workflow: types, tests, build, start the app, check the scripts
- [x] Deploy script: builds beside the running version, keeps the letters, puts the old version back if the new one fails (rehearsed on a computer with a stand-in for Fly.io)
- [x] First push to GitHub
- [x] First real deploy to a Sprite: https://postie-demo-bq36i.sprites.app
- [x] `scripts/setup-ci.sh`, so each push to `main` deploys

**Submission**
- [ ] Answer from Fly.io about code written before Dec 26
- [ ] Repository made public
- [ ] Demo video, post and entry

## Look and feel

A golden coast with a giant stone letterbox, and a small bird in a red postal cap. Night falls for the scam and safety parts.

- **Post office** is a wall of pigeonholes, one per case, grouped by state.
- **Case page** is a string of letters along a timeline: theirs, yours, and the gaps where a reply is missing. This is the signature screen.
- New letters arrive as sealed envelopes that open.
- One large stamp shows the state: **Needs you**, **Waiting**, **Overdue**, **Solved** or **Likely scam**.
- Contradictions show the two quoted sentences side by side.
- Each helper is a postage stamp, postmarked once it is connected.
- Large serif headlines, strong contrast, one main action per screen, a clear "Read it to me" button.

## Build schedule

**The rule that decides this:** projects must be built during Hack-mas, and the code here was written on Dec 24 and 25. If Fly.io allows it, follow this table. If not, this version is practice and is rebuilt from Dec 26.

| Day | Finish by the end of the day |
|---|---|
| Before 26 | Accounts created, email sent to Fly.io |
| Sat 26 | First deploy, automatic deploys on, Claude and Deepgram passing the live test |
| Sun 27 | Box and Pinecone passing in personal mode; 10 varied test letters |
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
- [ ] Claude Console, Box, Deepgram and Pinecone accounts, with a low spending limit on Claude
- [x] GitHub repository (private for now)
- [ ] Email customer-success@email.fly.io:
      "May we use designs or code prepared before December 26, or must all work start that day? Can one entry win more than one partner prize?"

Steps for the connectors are in [docs/CONNECTORS.md](docs/CONNECTORS.md).

## Submission checklist

- [ ] Runs on a Sprite and uses at least one connector
- [ ] Public code link, no keys in the repo
- [ ] Working demo link and short video
- [ ] Post on X, LinkedIn, Bluesky or Reddit tagging @flydotio
- [ ] One entry, submitted before midnight PST, Friday January 1

Sources: [Hack-mas rules](https://fly.io/hackmas), [connectors](https://docs.fly.io/sprites/concepts/connectors), [connector catalog](https://fly.io/sprites/ecosystem/), [automations](https://docs.fly.io/sprites/sprites-2/automations.md), [free plan](https://docs.fly.io/about/free-plan.md)
