import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { readLetter } from "../src/agent/letters.ts";
import { sayAmounts, transcribe } from "../src/connectors/deepgram.ts";
import { readFindResult } from "../src/connectors/gateway.ts";
import { recall } from "../src/connectors/pinecone.ts";
import { samples } from "../src/samples.ts";

/** A stand-in for the Sprites gateway. It records what leaves the app. */
const seen: { url: string; headers: http.IncomingHttpHeaders }[] = [];
const { sender, reference, letter_date, title, explanation, next_step, transcript, amounts, deadlines, scam, orders_to_ai, unreadable } = samples.clinicSecond("2026-12-28");
const letter = { transcript, sender, reference, letter_date, title, explanation, next_step, amounts, deadlines, scam, orders_to_ai, unreadable, consequences: [], bring: [], category: "bill", events: [], matters: { yes: false, why: "" }, about: { name: "", state: "none" }, job: "none", renewal: { what: "", date: "" } };

const server = http.createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    const url = req.url ?? "";
    seen.push({ url, headers: req.headers });
    res.setHeader("content-type", "application/json");
    if (url.includes("/v1/messages"))
      res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify(letter) }] }));
    else if (url.includes("/v1/listen")) res.end(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "hello there" }] }] } }));
    else if (url.endsWith("/embed")) res.end(JSON.stringify({ data: [{ values: [0.1, 0.2] }] }));
    else if (url.endsWith("/query")) res.end(JSON.stringify({ matches: [{ id: "letter-1" }] }));
    else if (url.endsWith("/indexes")) { res.statusCode = 409; res.end("{}"); }
    else { res.statusCode = 404; res.end("{}"); }
  });
});

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/gateway`;
  process.env.ANTHROPIC_GATEWAY_URL = `${base}/anthropic/conn_1`;
  process.env.DEEPGRAM_GATEWAY_URL = `${base}/deepgram/conn_2/`;
  process.env.PINECONE_GATEWAY_URL = `${base}/pinecone/conn_3`;
});
afterAll(() => new Promise((done) => server.close(done)));

it("calls every service through the gateway without a credential", async () => {
  expect((await readLetter([{ bytes: Buffer.from("%PDF-1.7"), mime: "application/pdf" }])).reference).toBe("RB-20418");
  expect(await transcribe(new ArrayBuffer(4), "audio/webm")).toBe("hello there");
  expect(await recall("me", "clinic")).toEqual(["letter-1"]);

  expect(seen.map((s) => s.url.split("?")[0])).toEqual([
    "/v1/gateway/anthropic/conn_1/v1/messages",
    "/v1/gateway/deepgram/conn_2/v1/listen",
    "/v1/gateway/pinecone/conn_3/indexes",
    "/v1/gateway/pinecone/conn_3/embed",
    "/v1/gateway/pinecone/conn_3/indexes/postie-letters/query",
  ]);
  for (const { headers } of seen) {
    expect(headers.authorization).toBeUndefined();
    expect(headers["x-api-key"]).toBeUndefined();
    expect(headers["api-key"]).toBeUndefined();
  }
});

it("reads the answers sprite-env gives", () => {
  expect(readFindResult("box", { match: "connected", connector: { gateway_base_url: "http://sprite.internal/v1/gateway/box/c1/" } }))
    .toMatchObject({ status: "connected", baseUrl: "http://sprite.internal/v1/gateway/box/c1" });
  expect(readFindResult("box", { match: "restricted", next_step: "Ask an admin" })).toMatchObject({ status: "restricted", baseUrl: null });
});

it("uses a local Deepgram key only when there is no Sprite, and never sends it elsewhere", async () => {
  vi.resetModules();
  vi.stubEnv("PATH", "/nonexistent");
  vi.stubEnv("DEEPGRAM_API_KEY", "local-key");
  vi.stubEnv("DEEPGRAM_GATEWAY_URL", "");
  vi.stubEnv("PINECONE_GATEWAY_URL", "http://gateway.test/pinecone");
  const sent: [string, string | null][] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push([url, new Headers(init.headers).get("authorization")]);
    return new Response("{}");
  });
  const { call } = await import("../src/connectors/gateway.ts");
  await call("deepgram", "/v1/speak");
  await call("pinecone", "/indexes");
  expect(sent).toEqual([["https://api.deepgram.com/v1/speak", "Token local-key"], ["http://gateway.test/pinecone/indexes", null]]);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("never lets the voice turn a bill into a billion", () => {
  expect(sayAmounts("Pay the $85.00 bill by 15 January.")).toBe("Pay the 85 dollar bill by 15 January.");
  expect(sayAmounts("A $1,250 bill and a €62.40 Bill")).toBe("A 1,250 dollar bill and a 62 euro 40 cent Bill");
  expect(sayAmounts("They made $5 billion. You owe $140.")).toBe("They made $5 billion. You owe $140.");
});
