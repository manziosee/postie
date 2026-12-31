import { AVATARS } from "./avatars.ts";
import { config } from "./config.ts";
import { ROLES } from "./types.ts";

/** Describes the HTTP API. A test checks that every route in app.ts is listed here. */
type Schema = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Schema) => ({ content: { "application/json": { schema } } });
const string = { type: "string" }, integer = { type: "integer" }, boolean = { type: "boolean" };
const object = (properties: Record<string, Schema>, required = Object.keys(properties)) => ({ type: "object", properties, required });
const list = (items: Schema) => ({ type: "array", items });

const ERRORS: Record<number, string> = { 400: "Refused, with a reason a person can read", 404: "Not found in this mailbox", 413: "File over 10 MB", 503: "The service this needs is not available" };

function route(tag: string, summary: string, ok: Schema | string, extra: { body?: Schema; bodyType?: string; id?: string; errors?: number[]; description?: string } = {}) {
  const body = extra.bodyType ? { required: true, content: { [extra.bodyType]: { schema: extra.body } } } : extra.body && { required: true, ...json(extra.body) };
  return {
    tags: [tag], summary, ...(extra.description && { description: extra.description }),
    ...(extra.id && { parameters: [{ name: extra.id.startsWith("The token") ? "token" : "id", in: "path", required: true, description: extra.id, schema: string }] }),
    ...(body && { requestBody: body }),
    responses: {
      200: { description: "Done", ...(typeof ok === "string" ? { content: { [ok]: { schema: { type: "string", format: "binary" } } } } : json(ok)) },
      ...Object.fromEntries((extra.errors ?? []).map((code) => [code, { description: ERRORS[code], ...json(ref("Error")) }])),
    },
  };
}

const CASE = "Case id, from /api/state", DRAFT = "Draft id, from /api/cases/{id}", LETTER = "Letter id, from /api/letters";
const ok = ref("Ok"), ROLE = { enum: [...ROLES] }, MODE = { enum: ["demo", "account", "personal"] };

export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Postie API",
    version: config.version,
    description: "Follows a letter until the problem is solved. Without an account, a cookie gives each visitor a private sample mailbox for 24 hours. With one, a session cookie opens your own. Postie never sends a letter or pays a bill.",
  },
  servers: [{ url: "/" }],
  tags: [{ name: "Health" }, { name: "Account" }, { name: "Email" }, { name: "Mailbox" }, { name: "Boards" }, { name: "Showcase" }, { name: "Cases" }, { name: "Drafts" }, { name: "Letters" }, { name: "Ask and listen" }, { name: "Demo" }],
  paths: {
    "/api/health": { get: route("Health", "Is Postie running, and which version?", object({ ok: boolean, version: string })) },
    "/api/status": { get: route("Health", "Which services are connected?", ref("Status")) },
    "/api/openapi.json": { get: route("Health", "This description, for tools", { type: "object" }) },
    "/api/awake": { get: route("Health", "When did Postie last wake up by itself?", ref("Awake"), { description: "Open to everyone. Holds only times and counts." }) },
    "/api/state": { get: route("Mailbox", "Everything the post office shows", ref("State")) },
    "/api/diary": { get: route("Mailbox", "What Postie did, day by day", ref("Diary")) },
    "/api/account": {
      post: route("Account", "Make an account and log in", ok, { body: object({ name: string, email: string, password: { type: "string", minLength: 10 }, role: ROLE }), errors: [400] }),
      put: route("Account", "Change your name or what Postie looks out for", ok, { body: object({ name: string, role: ROLE }), errors: [400] }),
      delete: route("Account", "Delete the account and every letter in it", ok, { body: object({ password: string }), errors: [400] }),
    },
    "/api/avatar": { put: route("Account", "Choose your picture", ok, { body: object({ avatar: { type: ["string", "null"], enum: [...AVATARS, null] } }), errors: [400], description: "Send null to go back to the first letter of your name." }) },
    "/api/session": {
      post: route("Account", "Log in", ok, { body: object({ email: string, password: string }), errors: [400] }),
      delete: route("Account", "Log out", ok),
    },
    "/api/password/forgot": { post: route("Account", "Send a link that sets a new password", ok, { body: object({ email: string }), errors: [400], description: "The answer is the same whether or not the address has an account." }) },
    "/api/password/reset": { post: route("Account", "Set a new password with the link's token, and log in", ok, { body: object({ token: string, password: { type: "string", minLength: 10 } }), errors: [400], description: "The token works once, for one hour. Every other session is closed." }) },
    "/api/showcase/pinecone": { get: route("Showcase", "Pinecone finds an invented letter by meaning", object({ question: string, ms: integer, matches: list(object({ title: string, sender: string, explanation: string, score: { type: "number" } })) }), { errors: [400, 503], description: "Public demo only. Add ?question= with live, trip, shop, hired or mistake. Holds sample letters only." }) },
    "/api/showcase/box": { get: route("Showcase", "The Box folder with the invented letters", object({ folder: string, cases: list(object({ name: string, files: list(object({ id: string, name: string, size: integer, added: string })) })) }), { errors: [400, 503], description: "Public demo only. Visitors' letters are never filed here." }) },
    "/api/showcase/box/{id}": { get: route("Showcase", "Open one of those files from Box", object({ text: string }), { id: "The number of a file in that folder", errors: [400, 404, 503] }) },
    "/api/insights": { get: route("Boards", "Jobs, services, money, clashes, notifications and the sweater", ref("Insights"), { description: "Counted by code from letters that were already read. No AI is asked." }) },
    "/api/radio": { get: route("Boards", "The words of Postie Radio, about a minute long", ref("Radio"), { description: "Add ?hour=0 to 23 for the right greeting. Send the text to /api/speak to hear it." }) },
    "/api/weekly": { get: route("Boards", "The Sunday letter: the last seven days and the next seven", object({ from: string, to: string, greeting: string, text: list(string), closing: string, sunday: boolean })) },
    "/api/carol": { get: route("Boards", "Postie's terrible carol, about your own mail", object({ title: string, verses: list(list(string)) }), { description: "Rhymes written by hand and filled in by code. No AI is asked." }) },
    "/api/notices/read": { post: route("Boards", "Mark notices as read, on every device", ok, { body: object({ ids: { type: "array", items: string, description: "Leave it out to mark all of them" } }, []) }) },
    "/api/telegram": {
      get: route("Email", "Is Telegram switched on, and is your chat connected?", ref("Telegram")),
      post: route("Email", "Make a link that connects your Telegram chat", ref("Telegram"), { errors: [400] }),
      delete: route("Email", "Disconnect Telegram", ok),
    },
    "/api/mail": {
      get: route("Email", "Postie's address, your addresses and the latest emails", ref("Mail")),
      post: route("Email", "Start connecting an address", ref("Mail"), { body: object({ email: string }), errors: [400], description: "The answer holds a code. Email it to Postie from that address to prove it is yours." }),
      put: route("Email", "Turn morning reminders on or off", ref("Mail"), { body: object({ reminders: boolean }), errors: [400] }),
      delete: route("Email", "Disconnect one address, or all", ref("Mail"), { body: object({ email: string }, []) }),
    },
    "/api/mail/check": { post: route("Email", "Look for new email now", ref("Mail"), { errors: [400, 503] }) },
    "/api/alerts": {
      get: route("Email", "The key a browser needs for alerts, and how many devices get them", ref("Alerts")),
      post: route("Email", "Send alerts to this browser", ref("Alerts"), { body: object({ endpoint: string, keys: object({ p256dh: string, auth: string }) }), errors: [400], description: "Takes the browser's push subscription. Alerts say how many things wait, never which." }),
      delete: route("Email", "Stop alerts on one browser, or on all", ref("Alerts"), { body: object({ endpoint: string }, []) }),
    },
    "/api/alerts/test": { post: route("Email", "Send a test alert to your devices", object({ sent: integer }), { errors: [400] }) },
    "/api/dashboard": { get: route("Mailbox", "Counts, weeks, subjects and the plan ahead", ref("Dashboard")) },
    "/api/round": { post: route("Mailbox", "Do the morning round now, and say each step", ref("RoundSteps"), { description: "In the demo, the clock first moves to the next morning with work to do." }) },
    "/api/samples/emails": { post: route("Demo", "Open ten invented emails that fill the boards", ref("State"), { errors: [400] }) },
    "/api/samples/{id}/open": { post: route("Mailbox", "Open a sample envelope", ref("Received"), { id: "Sample id, from /api/state", errors: [400, 404] }) },
    "/api/cases/{id}": { get: route("Cases", "One case with its letters, draft and mismatches", { type: "object" }, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/done": { post: route("Cases", "You have done what the letter asked", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/solve": { post: route("Cases", "Mark the case solved", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/reopen": { post: route("Cases", "Open a solved case again", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/memory": { get: route("Cases", "Has Postie seen something like this before?", list(object({ caseId: string, title: string, sender: string, date: string, note: string, warning: boolean })), { id: CASE, errors: [404] }) },
    "/api/cases/{id}/share": {
      post: route("Cases", "Make a link that lets someone read this case for 14 days", object({ path: string, expires: string }), { id: CASE, errors: [404] }),
      delete: route("Cases", "Stop sharing this case", ok, { id: CASE, errors: [404] }),
    },
    "/api/shared/{token}": { get: route("Cases", "Read a shared case", object({ today: string, case: { type: "object" }, letters: list({ type: "object" }), draft: { type: ["string", "null"] } }), { id: "The token from the link", errors: [404] }) },
    "/api/cases/{id}/replies": { get: route("Cases", "Short replies that are ready to send yourself", ref("Replies"), { id: CASE, errors: [404], description: "Only for emails. Postie writes them; it never sends them." }) },
    "/api/cases/{id}/replied": { post: route("Cases", "Record that you sent one of those replies", ok, { id: CASE, body: object({ option: string, body: { type: "string", maxLength: 6000 } }), errors: [400, 404] }) },
    "/api/cases/{id}/help": { get: route("Cases", "What if I ignore it, what if I can't pay, and what do I need?", ref("Help"), { id: CASE, errors: [404], description: "Each part is null when the letter doesn't call for it. Every answer carries its sentence from the letter." }) },
    "/api/cases/{id}/tick": { post: route("Cases", "Tick something on the list of things to bring", ok, { id: CASE, body: object({ item: { type: "string", maxLength: 80, description: "Its id, from /api/cases/{id}/help" }, done: boolean }), errors: [400, 404] }) },
    "/api/cases/{id}/plan": { post: route("Cases", "Write a request to pay in monthly parts", object({ months: integer }), { id: CASE, body: object({ monthly: { type: "number" }, first: { type: "string", format: "date", description: "The first payment. Without it, the start of a month" } }, ["monthly"]), errors: [400, 404], description: "The letter waits as a draft. Postie never sends it." }) },
    "/api/cases/{id}/call": { post: route("Cases", "Practise a phone call about this case", ref("Call"), { id: CASE, body: object({ said: { type: "array", maxItems: 8, items: { type: "string", maxLength: 500 }, description: "Everything you have said so far, in order. Empty to hear the greeting" } }), errors: [400, 404], description: "Postie plays the person who answers. Rules choose the lines, nobody is called, and nothing is kept." }) },
    "/api/cases/{id}/reply": { post: route("Cases", "Ask for a new draft letter", ok, { id: CASE, body: object({ purpose: { type: "string", maxLength: 500 } }), errors: [400, 404, 503] }) },
    "/api/drafts/{id}": { put: route("Drafts", "Save your changes to a draft", ok, { id: DRAFT, body: object({ body: { type: "string", maxLength: 6000 } }), errors: [400, 404] }) },
    "/api/drafts/{id}/sent": { post: route("Drafts", "Record that you sent the letter", ok, { id: DRAFT, body: object({ body: { type: "string", maxLength: 6000 } }), errors: [400, 404], description: "Postie sends nothing. This starts the wait for a reply." }) },
    "/api/drafts/{id}/dismiss": { post: route("Drafts", "Discard a draft", ok, { id: DRAFT, errors: [404] }) },
    "/api/letters": {
      get: route("Letters", "Every letter, newest first", list(ref("Letter"))),
      post: route("Letters", "Add a letter", ref("Received"), { bodyType: "multipart/form-data", body: object({ letter: { type: "array", maxItems: 6, items: { type: "string", format: "binary" }, description: "One PDF, or photos (JPEG, PNG, WebP) of one letter in page order. /api/status gives the most `pages`, and whether a `pdf` is accepted. 10 MB in all." }, consent: { const: "yes", description: "Needed in the demo: the visitor accepted how the letter is handled." } }), errors: [400, 413, 503] }),
    },
    "/api/check": { post: route("Letters", "Does this message look like a scam?", ref("Check"), { body: object({ text: { type: "string", maxLength: 5000 }, closer: { type: "boolean", default: false, description: "true asks the AI for a closer look" }, consent: { const: "yes", description: "Needed for a closer look in the demo" } }, ["text"]), errors: [400, 503], description: "Rules on this machine look first. The message is never kept. No answer means \"safe\"." }) },
    "/api/contract": { post: route("Letters", "What should I know before I sign this?", ref("Contract"), { body: object({ text: { type: "string", maxLength: 20000 }, closer: { type: "boolean", default: false, description: "true asks the AI for a closer look" }, consent: { const: "yes", description: "Needed for a closer look in the demo" } }, ["text"]), errors: [400, 503], description: "Fixed rules, on Postie's own computer. The text is not kept, and the answer never says that a contract is safe." }) },
    "/api/letters/text": { post: route("Letters", "Add an email or a message as text", ref("Received"), { body: object({ text: { type: "string", maxLength: 9000 }, consent: { const: "yes" } }), errors: [400, 503] }) },
    "/api/letters/{id}/file": { get: route("Letters", "The original photo or PDF", "application/octet-stream", { id: LETTER, description: "For a letter with several photos, add ?page=2 and so on.", errors: [404] }) },
    "/api/letters/{id}/translate": { post: route("Letters", "The explanation in another language", object({ explanation: string, nextStep: { type: ["string", "null"] } }), { id: LETTER, body: object({ language: { enum: ["fr", "es", "pt", "id", "sw", "rw"] } }), errors: [400, 404, 503] }) },
    "/api/letters/{id}/belongs": { post: route("Letters", "Answer: does this letter belong to the suggested case?", object({ caseId: string }), { id: LETTER, body: object({ yes: boolean }), errors: [400, 404] }) },
    "/api/ask": { post: route("Ask and listen", "Ask about your letters", ref("Answer"), { body: object({ question: { type: "string", maxLength: 500 } }), errors: [400, 503] }) },
    "/api/chat": { post: route("Ask and listen", "Have a conversation about your mail", ref("Said"), { body: object({ said: { type: "string", maxLength: 500, description: "Empty for Postie's greeting: what to follow up, what came in and what's ahead" }, state: { type: "object", description: "The state from the last answer. It lets you say yes, next or no" }, before: { type: "array", maxItems: 6, items: object({ who: { enum: ["you", "postie"] }, text: string }) }, hour: { type: "integer", minimum: 0, maximum: 23 } }, []), errors: [400, 503], description: "Postie asks before it reads a letter aloud. Follow-ups, dates and money are answered without an AI." }) },
    "/api/speak": { post: route("Ask and listen", "Read text aloud", "audio/mpeg", { body: object({ text: { type: "string", maxLength: 2500 }, language: { enum: ["en", "fr", "es"], default: "en" }, voice: { enum: ["clerk"], description: "The other voice, used when you practise a call" } }, ["text"]), errors: [400, 503] }) },
    "/api/transcribe": { post: route("Ask and listen", "Turn a recorded question into text", object({ text: string }), { bodyType: "audio/webm", body: { type: "string", format: "binary" }, errors: [400, 503] }) },
    "/api/skip": { post: route("Demo", "Move the demo clock forward", ref("State"), { body: object({ days: { type: "integer", minimum: 1, maximum: 60, default: 15 } }), errors: [400] }) },
    "/api/reset": { post: route("Demo", "Start the demo again", ref("State"), { errors: [400] }) },
  },
  components: {
    schemas: {
      Ok: object({ ok: boolean }),
      Said: object({ say: string, cards: list(object({ title: string, text: string, href: string })), state: { type: "object" }, chips: list(string), open: string }, ["say", "cards", "state", "chips"]),
      Error: object({ error: string }),
      Alerts: object({ key: string, devices: integer }),
      Help: object({
        ignore: { type: ["object", "null"], properties: { items: list(object({ what: string, date: { type: ["string", "null"] }, quote: string })), by: { type: ["string", "null"] } } },
        bring: { type: ["object", "null"], properties: { date: { type: ["string", "null"] }, going: boolean, items: list(object({ id: string, item: string, quote: string, done: boolean })) } },
        plan: { type: ["object", "null"], properties: { owed: { type: "number" }, currency: string, quote: string, first: string, clash: { type: ["object", "null"] } } },
        contract: boolean,
      }),
      Contract: object({ by: { enum: ["rules", "ai"] }, clues: list(object({ id: string, title: string, means: string, ask: string, quote: string })), missing: list(string) }),
      Received: object({ caseId: string, letterId: string }),
      Status: object({
        connectors: list(object({ provider: string, status: { enum: ["connected", "restricted", "available", "none", "not_on_sprite"] } })),
        brain: { enum: ["claude", "gemini", "groq", null] }, canRead: boolean, pages: integer, pdf: boolean, canSpeak: boolean, keysHere: integer, open: boolean,
      }),
      State: object({ today: { type: "string", format: "date" }, mode: MODE, briefing: string, skipped: integer, cases: list({ type: "object" }), account: { type: ["object", "null"] } }),
      Mail: object({ available: boolean, address: { type: ["string", "null"] }, links: list(object({ email: string, code: string, verified: boolean, gmailCode: { type: ["string", "null"] } })), most: integer, reminders: { type: ["string", "null"], description: "The address that gets the morning reminder" }, read: integer, setAside: integer, waiting: integer, items: list({ type: "object" }) }),
      Dashboard: object({ today: string, weeks: list(object({ from: string, received: integer, sent: integer })), categories: list(object({ category: string, count: integer })), plan: list({ type: "object" }), matters: list({ type: "object" }), saved: { type: "object" }, mail: { type: "object" } }),
      Insights: object({
        today: string,
        jobs: list(object({ caseId: string, company: string, title: string, stage: { enum: ["applied", "interview", "offer", "rejected"] }, date: string, next: { type: ["string", "null"] }, by: { type: ["string", "null"] } })),
        services: list(object({ name: string, ok: boolean, since: string, caseId: string, source: string, note: string })),
        money: object({ owe: list({ type: "object" }), back: list({ type: "object" }), paid: list({ type: "object" }), renewals: list({ type: "object" }), totals: { type: "object" } }),
        clashes: list(object({ date: string, text: string, cases: list(string) })),
        notices: list(object({ id: string, kind: { enum: ["late", "due", "clash", "down", "up", "job", "today", "renewal", "letter"] }, title: string, text: string, href: string, date: string })),
        sweater: object({ letters: integer, bills: integer, meetings: integer, trips: integer, jobs: integer, solved: integer, scams: integer }),
      }),
      Awake: object({ today: string, time: string, zone: string, last: { type: ["object", "null"] }, mornings: list(object({ date: string, time: string, checked: integer, followUps: integer })), next: object({ date: string, time: string }) }),
      Call: object({ with: string, lines: list(object({ who: { enum: ["clerk", "you"] }, text: string })), over: boolean, goals: list(object({ id: string, label: string, done: boolean })), tips: list(string), say: string }),
      Check: object({ verdict: { enum: ["scam", "careful", "unknown"] }, clues: list(object({ reason: string, quote: string })), by: { enum: ["rules", "ai"] } }),
      Radio: object({ date: string, parts: list(object({ kind: string, text: string })), seconds: integer }),
      Telegram: object({ available: boolean, linked: boolean, link: { type: ["string", "null"] }, chat: { type: ["string", "null"] } }),
      Replies: object({ to: { type: ["string", "null"] }, subject: string, why: { type: ["string", "null"] }, options: list(object({ id: string, label: string, body: string, answerWanted: boolean, ends: boolean })) }),
      RoundSteps: object({ date: string, simulated: boolean, steps: list(object({ kind: { enum: ["wake", "mail", "case", "letter", "sleep"] }, text: string, caseId: { type: ["string", "null"] } })) }),
      Diary: object({
        today: { type: "string", format: "date" }, mode: MODE,
        days: list(object({ date: { type: "string", format: "date" }, rounds: list(ref("Round")), events: list(object({ caseId: { type: ["string", "null"] }, text: string })) })),
        wakings: { ...list(ref("Round")), description: "The last mornings on which the Sprite woke by itself" },
      }),
      Round: object({ kind: { enum: ["automation", "manual", "simulated"] }, time: { type: ["string", "null"] }, checked: integer, collected: integer, followUps: integer, note: { type: ["string", "null"] } }),
      Letter: object({
        id: string, caseId: string, caseTitle: string, sender: string, direction: { enum: ["in", "out"] }, date: { type: "string", format: "date" },
        title: string, summary: string, body: string, state: { enum: ["needs_you", "overdue", "waiting", "noted", "solved", "scam"] },
      }),
      Answer: object({ mode: { enum: ["answer", "search"] }, answer: string, sources: list(object({ caseId: string, title: string, date: string, quote: string })) }),
    },
  },
};
