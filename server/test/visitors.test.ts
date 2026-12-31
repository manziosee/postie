import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { readLetter } from "../src/agent/letters.ts";
import { config } from "../src/config.ts";
import { smallPdf } from "../src/connectors/live-test.ts";
import { Db } from "../src/db.ts";
import { PostOffice } from "../src/postoffice.ts";

let app: ReturnType<typeof createApp>;
let sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
let reply: unknown;

describe("Groq, for visitors' letters", () => {
  const facts = { transcript: "The plumber will come.", sender: "Birch House", reference: null, letter_date: "2026-12-18", title: "Tap repair", explanation: "A note.", next_step: null, amounts: [], deadlines: [], scam: { likely: false, reasons: [] }, orders_to_ai: [], about: { name: "", state: "none" }, job: "none", renewal: { what: "", date: "" }, unreadable: [], consequences: [], bring: [], category: "other", events: [], matters: { yes: false, why: "" } };
  const jpg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], "a.jpg");
  const add = (files: File[], headers: Record<string, string> = {}, consent = true) => {
    const form = new FormData();
    files.forEach((f) => form.append("letter", f));
    if (consent) form.append("consent", "yes");
    return app.request("/api/letters", { method: "POST", body: form, headers });
  };
  const said = async (r: Response) => ((await r.json()) as { error: string }).error;
  const dataDir = config.dataDir;
  beforeEach(async () => {
    app = createApp(new PostOffice(new Db(":memory:"))); // fresh counters
    sent = [];
    config.dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "postie-test-"));
    vi.stubEnv("ANTHROPIC_GATEWAY_URL", "");
    vi.stubEnv("GEMINI_GATEWAY_URL", "http://gateway.test/gemini/c1");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
      return Response.json(reply);
    });
    vi.stubEnv("GROQ_GATEWAY_URL", "http://gateway.test/custom_api/c9");
    reply = { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(facts) } }] };
  });
  afterEach(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await fs.rm(config.dataDir, { recursive: true, force: true }); config.dataDir = dataDir; });

  it("reads a visitor's photo without a credential, and never through Gemini", async () => {
    expect((await add([jpg()])).status).toBe(200);
    expect(sent.map((r) => r.body.model)).toEqual([config.groqVision, config.groqText]);
    for (const r of sent) {
      expect(r.url).toBe("http://gateway.test/custom_api/c9/chat/completions");
      expect(r.headers.get("authorization")).toBeNull();
    }
    expect(JSON.stringify(sent[1]!.body.messages)).not.toContain("image_url");
  });

  it("keeps the first copy of the words, not the second model's version of them", async () => {
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const copying = JSON.parse(String(init.body)).model === config.groqVision;
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: copying ? "Words from the photo" : JSON.stringify({ ...facts, transcript: "Rewritten" }) } }] });
    });
    const response = await add([jpg()]), cookie = response.headers.getSetCookie()[0]!.split(";")[0]!, { caseId } = await response.json() as { caseId: string };
    const { letters } = await (await app.request(`/api/cases/${caseId}`, { headers: { cookie } })).json() as { letters: { body: string }[] };
    expect(letters[0]!.body).toBe("Words from the photo");
  });

  it("sends nothing before the visitor agrees", async () => {
    const response = await add([jpg()], {}, false);
    expect(response.status).toBe(400);
    expect(await said(response)).toMatch(/accept/);
    expect(sent).toEqual([]);
  });

  it("refuses PDFs and a fourth page, which this model can't read", async () => {
    expect((await add([new File(["%PDF-1.7"], "a.pdf")])).status).toBe(400);
    expect((await add([jpg(), jpg(), jpg(), jpg()])).status).toBe(400);
    expect(sent).toEqual([]);
  });

  it("deletes a visitor's letters on request, and still remembers how many were read", async () => {
    const first = await add([jpg()]), cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    const state = async () => (await app.request("/api/state", { headers: { cookie } })).json() as Promise<{ ownLetters: number }>;
    expect((await state()).ownLetters).toBe(1);
    expect(await fs.readdir(path.join(config.dataDir, "files"))).toHaveLength(1);
    await app.request("/api/reset", { method: "POST", headers: { cookie } });
    expect((await state()).ownLetters).toBe(0);
    expect(await fs.readdir(path.join(config.dataDir, "files"))).toHaveLength(0);
    for (let i = 1; i < config.uploadsPerMailbox; i++) expect((await add([jpg()], { cookie })).status).toBe(200);
    expect(await said(await add([jpg()], { cookie }))).toMatch(/up to 5/);
  });

  it("limits one internet address, whatever else the visitor claims", async () => {
    const from = (n: number) => add([jpg()], { "x-forwarded-for": `10.0.0.${n}, 203.0.113.7` });
    for (let i = 0; i < config.uploadsPerAddress; i++) expect((await from(i)).status).toBe(200);
    expect(await said(await from(99))).toMatch(/internet connection/);
    expect((await add([jpg()], { "x-forwarded-for": "203.0.113.8" })).status).toBe(200);
  });

  it("says when the free reading is used up", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}, { status: 429, headers: { "retry-after": "840" } }));
    const response = await add([jpg()]);
    expect(response.status).toBe(503);
    expect(await said(response)).toMatch(/14 minutes/);
  });
});

describe("a private mailbox locked to Groq", () => {
  const cfg = config as { mode: "demo" | "personal"; reader?: "claude" | "gemini" | "groq" };
  beforeEach(() => {
    sent = [];
    [cfg.mode, cfg.reader] = ["personal", "groq"];
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { sent.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) }); return Response.json(reply); });
  });
  afterEach(() => { [cfg.mode, cfg.reader] = ["demo", undefined]; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("turns a PDF into a photo before it is read", async () => {
    vi.stubEnv("GROQ_GATEWAY_URL", "http://gateway.test/custom_api/c9");
    reply = { choices: [{ finish_reason: "stop", message: { content: "{}" } }] };
    await readLetter([{ bytes: smallPdf(["Riverbend Clinic"]), mime: "application/pdf" }]).catch(() => {}); // the stand-in answer has no facts
    const copy = JSON.stringify(sent[0]!.body.messages);
    expect(copy).toContain("data:image/jpeg;base64,/9j/");
    expect(copy).not.toContain("application/pdf");
  });
});
