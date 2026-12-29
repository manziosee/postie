import { config } from "./config.ts";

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
    ...(extra.id && { parameters: [{ name: "id", in: "path", required: true, description: extra.id, schema: string }] }),
    ...(body && { requestBody: body }),
    responses: {
      200: { description: "Done", ...(typeof ok === "string" ? { content: { [ok]: { schema: { type: "string", format: "binary" } } } } : json(ok)) },
      ...Object.fromEntries((extra.errors ?? []).map((code) => [code, { description: ERRORS[code], ...json(ref("Error")) }])),
    },
  };
}

const CASE = "Case id, from /api/state", DRAFT = "Draft id, from /api/cases/{id}", LETTER = "Letter id, from /api/letters";
const ok = ref("Ok");

export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Postie API",
    version: config.version,
    description: "Follows a letter until the problem is solved. In the demo, a cookie gives each visitor a private sample mailbox for 24 hours. Postie never sends a letter or pays a bill.",
  },
  servers: [{ url: "/" }],
  tags: [{ name: "Health" }, { name: "Mailbox" }, { name: "Cases" }, { name: "Drafts" }, { name: "Letters" }, { name: "Ask and listen" }, { name: "Demo" }],
  paths: {
    "/api/health": { get: route("Health", "Is Postie running, and which version?", object({ ok: boolean, version: string })) },
    "/api/status": { get: route("Health", "Which services are connected?", ref("Status")) },
    "/api/openapi.json": { get: route("Health", "This description, for tools", { type: "object" }) },
    "/api/state": { get: route("Mailbox", "Everything the post office shows", ref("State")) },
    "/api/diary": { get: route("Mailbox", "What Postie did, day by day", ref("Diary")) },
    "/api/samples/{id}/open": { post: route("Mailbox", "Open a sample envelope", ref("Received"), { id: "Sample id, from /api/state", errors: [400, 404] }) },
    "/api/cases/{id}": { get: route("Cases", "One case with its letters, draft and mismatches", { type: "object" }, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/done": { post: route("Cases", "You have done what the letter asked", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/solve": { post: route("Cases", "Mark the case solved", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/reopen": { post: route("Cases", "Open a solved case again", ok, { id: CASE, errors: [404] }) },
    "/api/cases/{id}/reply": { post: route("Cases", "Ask for a new draft letter", ok, { id: CASE, body: object({ purpose: { type: "string", maxLength: 500 } }), errors: [400, 404, 503] }) },
    "/api/drafts/{id}": { put: route("Drafts", "Save your changes to a draft", ok, { id: DRAFT, body: object({ body: { type: "string", maxLength: 6000 } }), errors: [400, 404] }) },
    "/api/drafts/{id}/sent": { post: route("Drafts", "Record that you sent the letter", ok, { id: DRAFT, body: object({ body: { type: "string", maxLength: 6000 } }), errors: [400, 404], description: "Postie sends nothing. This starts the wait for a reply." }) },
    "/api/drafts/{id}/dismiss": { post: route("Drafts", "Discard a draft", ok, { id: DRAFT, errors: [404] }) },
    "/api/letters": {
      get: route("Letters", "Every letter, newest first", list(ref("Letter"))),
      post: route("Letters", "Add a letter", ref("Received"), { bodyType: "multipart/form-data", body: object({ letter: { type: "array", maxItems: 6, items: { type: "string", format: "binary" }, description: "One PDF, or photos (JPEG, PNG, WebP) of one letter in page order. /api/status gives the most `pages`, and whether a `pdf` is accepted. 10 MB in all." }, consent: { const: "yes", description: "Needed in the demo: the visitor accepted how the letter is handled." } }), errors: [400, 413, 503] }),
    },
    "/api/letters/{id}/file": { get: route("Letters", "The original photo or PDF", "application/octet-stream", { id: LETTER, description: "For a letter with several photos, add ?page=2 and so on.", errors: [404] }) },
    "/api/letters/{id}/translate": { post: route("Letters", "The explanation in another language", object({ explanation: string, nextStep: { type: ["string", "null"] } }), { id: LETTER, body: object({ language: { enum: ["fr", "sw", "rw"] } }), errors: [400, 404, 503] }) },
    "/api/letters/{id}/belongs": { post: route("Letters", "Answer: does this letter belong to the suggested case?", object({ caseId: string }), { id: LETTER, body: object({ yes: boolean }), errors: [400, 404] }) },
    "/api/ask": { post: route("Ask and listen", "Ask about your letters", ref("Answer"), { body: object({ question: { type: "string", maxLength: 500 } }), errors: [400, 503] }) },
    "/api/speak": { post: route("Ask and listen", "Read text aloud", "audio/mpeg", { body: object({ text: { type: "string", maxLength: 2500 }, language: { enum: ["en", "fr"], default: "en" } }, ["text"]), errors: [400, 503] }) },
    "/api/transcribe": { post: route("Ask and listen", "Turn a recorded question into text", object({ text: string }), { bodyType: "audio/webm", body: { type: "string", format: "binary" }, errors: [400, 503] }) },
    "/api/skip": { post: route("Demo", "Move the demo clock forward", ref("State"), { body: object({ days: { type: "integer", minimum: 1, maximum: 60, default: 15 } }), errors: [400] }) },
    "/api/reset": { post: route("Demo", "Start the demo again", ref("State"), { errors: [400] }) },
  },
  components: {
    schemas: {
      Ok: object({ ok: boolean }),
      Error: object({ error: string }),
      Received: object({ caseId: string, letterId: string }),
      Status: object({
        connectors: list(object({ provider: string, status: { enum: ["connected", "restricted", "available", "none", "not_on_sprite"] } })),
        brain: { enum: ["claude", "gemini", "groq", null] }, canRead: boolean, pages: integer, pdf: boolean, canSpeak: boolean, keysHere: integer,
      }),
      State: object({ today: { type: "string", format: "date" }, mode: { enum: ["demo", "personal"] }, briefing: string, skipped: integer, cases: list({ type: "object" }) }),
      Diary: object({
        today: { type: "string", format: "date" }, mode: { enum: ["demo", "personal"] },
        days: list(object({ date: { type: "string", format: "date" }, rounds: list(ref("Round")), events: list(object({ caseId: { type: ["string", "null"] }, text: string })) })),
        wakings: { ...list(ref("Round")), description: "The last mornings on which the Sprite woke by itself" },
      }),
      Round: object({ kind: { enum: ["automation", "manual", "simulated"] }, time: { type: ["string", "null"] }, checked: integer, collected: integer, followUps: integer, note: { type: ["string", "null"] } }),
      Letter: object({
        id: string, caseId: string, caseTitle: string, sender: string, direction: { enum: ["in", "out"] }, date: { type: "string", format: "date" },
        title: string, summary: string, body: string, state: { enum: ["needs_you", "overdue", "waiting", "solved", "scam"] },
      }),
      Answer: object({ mode: { enum: ["answer", "search"] }, answer: string, sources: list(object({ caseId: string, title: string, date: string, quote: string })) }),
    },
  },
};

export const docsPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Postie API</title>
<link rel="icon" href="/postie.svg"><link rel="stylesheet" href="/api/docs/swagger-ui.css"></head>
<body style="margin:0"><div id="docs"></div><script src="/api/docs/swagger-ui-bundle.js"></script><script src="/api/docs/start.js"></script></body></html>`;

export const docsScript = `SwaggerUIBundle({ url: "/api/openapi.json", dom_id: "#docs", deepLinking: true, defaultModelsExpandDepth: 0 });`;
