import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { withoutRepeat } from "../src/logic.ts";

const reply = (body: unknown, status = 200) => Response.json(body as object, { status });
let calls: { url: string; body: string }[] = [], tree: { id: string; parent: string; type: string; name: string; text?: string }[] = [], speakFails = 0, most = 0, now = 0;

/** A stand-in for Box, Pinecone and Deepgram behind the gateway. */
async function services(input: string | URL, init: RequestInit = {}) {
  const url = String(input), at = new URL(url).pathname;
  let body = typeof init.body === "string" ? init.body : "";
  if (init.body instanceof FormData) { const file = init.body.get("file") as File; body = `${init.body.get("attributes")}`; const { name, parent } = JSON.parse(body); tree.push({ id: `f${tree.length}`, parent: parent.id, type: "file", name, text: await file.text() }); }
  calls.push({ url, body });
  if (at.endsWith("/items")) { const entries = tree.filter((x) => x.parent === at.split("/").at(-2)); return reply({ entries, total_count: entries.length }); }
  if (at.endsWith("/folders")) { const { name, parent } = JSON.parse(body), made = { id: `d${tree.length}`, parent: parent.id, type: "folder", name }; tree.push(made); return reply(made); }
  if (at.endsWith("/content")) return at.includes("/upload/") ? reply({}) : new Response(tree.find((x) => x.id === at.split("/").at(-2))!.text);
  if (at.endsWith("/embed")) return reply({ data: (JSON.parse(body).inputs as unknown[]).map(() => ({ values: [0.1] })) });
  if (at.endsWith("/query")) return reply({ matches: [{ id: "permit", score: 0.8 }, { id: "deposit", score: 0.7 }] });
  if (at.endsWith("/v1/speak")) { now++; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 5)); now--; return speakFails-- > 0 ? reply({ err_code: "Too Many Requests" }, 429) : new Response("sound"); }
  return reply({ status: { ready: true } });
}

let app: { request: (path: string, init?: RequestInit) => Response | Promise<Response> };
const start = async (mode: string) => {
  vi.resetModules();
  vi.stubEnv("POSTIE_MODE", mode);
  for (const p of ["BOX", "PINECONE", "DEEPGRAM", "GROQ"]) vi.stubEnv(`${p}_GATEWAY_URL`, `http://gateway.test/${p.toLowerCase()}`);
  vi.stubGlobal("fetch", services);
  const { createApp } = await import("../src/app.ts"), { Db } = await import("../src/db.ts"), { PostOffice } = await import("../src/postoffice.ts");
  app = createApp(new PostOffice(new Db(":memory:")));
};
beforeEach(async () => { calls = []; tree = []; speakFails = 0; most = 0; await start("demo"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("shows Pinecone at work with fixed questions and invented letters only", async () => {
  const found = await (await app.request("/api/showcase/pinecone?question=live")).json() as { question: string; matches: { title: string }[] };
  expect(found.question).toBe("How do I prove where I live?");
  expect(found.matches.map((m) => m.title)).toEqual(["Resident card renewal", "Rental deposit"]);
  const before = calls.length;
  await app.request("/api/showcase/pinecone?question=live");
  expect(calls.length).toBe(before); // the same question isn't paid for twice
  for (const bad of ["my+own+secret", "toString", ""]) expect((await app.request(`/api/showcase/pinecone?question=${bad}`)).status).toBe(400);
  expect(calls.length).toBe(before);
});

it("files the invented letters in Box once, and opens nothing outside that folder", async () => {
  tree.push({ id: "private", parent: "0", type: "file", name: "tax.pdf", text: "secret" });
  const shelf = await (await app.request("/api/showcase/box")).json() as { folder: string; cases: { name: string; files: { id: string; name: string }[] }[] };
  expect(shelf.cases.map((k) => [k.name, k.files.length])).toEqual([["Riverbend Clinic - Clinic bill", 3], ["Maple Court Lettings - Rental deposit", 1], ["City Residents Office - Resident card renewal", 1], ["Northside Water - Water overcharge", 1]]);
  expect(JSON.stringify(shelf)).not.toContain("tax.pdf");
  const { text } = await (await app.request(`/api/showcase/box/${shelf.cases[0]!.files[0]!.id}`)).json() as { text: string };
  expect(text).toContain("Riverbend Clinic");
  expect((await app.request("/api/showcase/box/private")).status).toBe(404);
  const size = tree.length;
  await start("demo"); // after a restart it finds the letters that are already there
  expect((await app.request("/api/showcase/box")).status).toBe(200);
  expect(tree.length).toBe(size);
});

it("never uses a private Postie's Box or Pinecone for the showcase", async () => {
  await start("personal");
  expect((await app.request("/api/showcase/box")).status).toBe(400);
  expect((await app.request("/api/showcase/pinecone?question=live")).status).toBe(400);
  expect(calls).toEqual([]);
});

it("waits when Deepgram is busy, and says the same sample only once", async () => {
  speakFails = 2;
  const speak = (text: string) => app.request("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  const long = "This is one calm sentence about a letter, and it goes on for a little while. ".repeat(25);
  const all = await Promise.all(["One. ", "Two. ", "Three. "].map((n) => speak(n + long)));
  expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
  expect(most).toBeLessThanOrEqual(10);
  const before = calls.length;
  expect((await speak("One. " + long)).status).toBe(200);
  expect(calls.length).toBe(before);
}, 15_000);

it("removes a second, broken copy of a letter and nothing else", () => {
  const letter = "Harbour Electric\n12 Quay Street\n\n28 December 2026\nReference: HE-55210\n\nDear customer,\n\nYour electricity bill for November is $64.20. Please pay by 18 January 2027.\nIf we do not receive payment by this date,\na late fee of $7.50 will be added.\n\nHarbour Electric, Customer Accounts";
  const broken = "Harbour Electric\n12 Quay Street\n\n28 December 2026\nReference: HE-55210\n\nDear customer,\n\nYour electricity bill for Novemb\ner is $64.20.\nPlease pay by 18 January 2027\nIf we do not receive payment b\na late fee of $7.50 will be adde\n\nHarbour Electric, Customer Aco\ny this date,\nd.\ncounts";
  expect(withoutRepeat(`${letter}\n\n${broken}`)).toBe(letter);
  const cut = broken.replace("Harbour Electric\n12 Quay Street", "Harbour Electric 12 Quay Street").replace("18 January 2027\n", "18 January 202\n").replace("\nd.\n", "\n7.\nd.\n");
  expect(withoutRepeat(`${letter}\n\n${cut}`)).toBe(letter);
  const less = letter.replace("is $64.20.", "is $4.20 now.");
  expect(withoutRepeat(`${letter}\n\n${less}`)).toBe(`${letter}\n\n${less}`);
  expect(withoutRepeat(letter)).toBe(letter);
  const second = letter.replace("$64.20", "$91.00");
  expect(withoutRepeat(`${letter}\n\n${second}`)).toBe(`${letter}\n\n${second}`);
  const other = "Harbour Electric\n12 Quay Street\n\nYou can also pay at any post office. Bring this page with you, and ask for a receipt when you have paid.";
  expect(withoutRepeat(`${letter}\n\n${other}`)).toBe(`${letter}\n\n${other}`);
  expect(withoutRepeat("")).toBe("");
});
