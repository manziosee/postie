import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { generate, NotConnected, plainSchema } from "../src/agent/model.ts";
import { createApp } from "../src/app.ts";
import { config } from "../src/config.ts";
import { Db } from "../src/db.ts";
import { openapi } from "../src/openapi.ts";
import { PostOffice } from "../src/postoffice.ts";

const app = createApp(new PostOffice(new Db(":memory:")));
const request = { system: "Read.", prompt: "Go", file: { mime: "application/pdf", data: "QQ==" }, effort: "low", maxTokens: 50 } as const;
const schema = z.object({ sender: z.string(), reference: z.string().nullable() });
let sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
let reply: unknown;

beforeEach(() => {
  sent = [];
  vi.stubEnv("ANTHROPIC_GATEWAY_URL", "");
  vi.stubEnv("GEMINI_GATEWAY_URL", "http://gateway.test/gemini/c1");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    return Response.json(reply);
  });
});
afterEach(() => { config.visitorAi = false; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("documents every API route, and nothing else", () => {
  const routes = new Set(app.routes.filter((r) => r.method !== "ALL" && r.path.startsWith("/api/") && !r.path.startsWith("/api/docs"))
    .map((r) => `${r.method} ${r.path.replace(/:(\w+)/g, "{$1}")}`));
  const documented = Object.entries(openapi.paths).flatMap(([path, methods]) => Object.keys(methods).map((m) => `${m.toUpperCase()} ${path}`));
  expect(documented.sort()).toEqual([...routes].sort());
});

it("serves the API docs without creating a mailbox", async () => {
  for (const path of ["/api/docs", "/api/docs/start.js", "/api/docs/swagger-ui.css", "/api/docs/swagger-ui-bundle.js", "/api/openapi.json", "/api/health"]) {
    const response = await app.request(path);
    expect(response.status, path).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
  }
});

it("never sends a public visitor's letter to Gemini", async () => {
  await expect(generate(request)).rejects.toThrow(NotConnected);
  const form = new FormData();
  form.append("letter", new File(["%PDF-1.7"], "a.pdf"));
  expect((await app.request("/api/letters", { method: "POST", body: form })).status).toBe(503);
  expect(sent).toEqual([]);
});

it("asks Gemini for facts, without a credential", async () => {
  config.visitorAi = true;
  reply = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Thinking", thought: true }, { text: '{"sender":"Clinic","reference":null}' }] } }] };
  expect(await generate({ ...request, schema })).toEqual({ sender: "Clinic", reference: null });
  const [{ url, headers, body }] = sent as [(typeof sent)[number]];
  expect(url).toBe("http://gateway.test/gemini/c1/v1beta/models/gemini-3.5-flash-lite:generateContent");
  expect(headers.get("x-goog-api-key")).toBeNull();
  expect(headers.get("authorization")).toBeNull();
  expect(body.contents).toEqual([{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data: "QQ==" } }, { text: "Go" }] }]);
});

it("tries again after a short outage, but not after a refusal", async () => {
  config.visitorAi = true;
  const codes = [502, 200, 400];
  let calls = 0;
  vi.stubGlobal("fetch", async () => {
    const status = codes[calls++]!;
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Dear clinic" }] } }] }, { status });
  });
  expect(await generate(request)).toBe("Dear clinic");
  expect(calls).toBe(2);
  await expect(generate(request)).rejects.toThrow("400");
  expect(calls).toBe(3);
});

it("says it is busy when the model is over its limit or too slow", async () => {
  config.visitorAi = true;
  const ask = () => app.request("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: "What do I owe?" }) });
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 429 }));
  expect((await ask()).status).toBe(503);
  vi.stubGlobal("fetch", async () => { throw new DOMException("Too slow", "TimeoutError"); });
  const response = await ask();
  expect(response.status).toBe(503);
  expect(((await response.json()) as { error: string }).error).toMatch(/busy/);
});

it("refuses a cut-off Gemini answer", async () => {
  config.visitorAi = true;
  reply = { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"sender":' }] } }] };
  await expect(generate({ ...request, schema })).rejects.toThrow("MAX_TOKENS");
});

it("writes nullable fields the way Gemini reads them", () => {
  expect(plainSchema(z.toJSONSchema(schema))).toEqual({
    type: "object", required: ["sender", "reference"], properties: { sender: { type: "string" }, reference: { type: ["string", "null"] } },
  });
});
