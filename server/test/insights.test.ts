import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Accounts } from "../src/accounts.ts";
import { createApp } from "../src/app.ts";
import { config } from "../src/config.ts";
import { Db } from "../src/db.ts";
import { clashes, writtenBy } from "../src/insights.ts";
import { verify } from "../src/logic.ts";
import { PostOffice } from "../src/postoffice.ts";
import { emailSamples } from "../src/samples.ts";
import { Telegram } from "../src/telegram.ts";

let office: PostOffice, app: ReturnType<typeof createApp>;
beforeEach(() => { office = new PostOffice(new Db(":memory:")); app = createApp(office); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); (config as { publicUrl: unknown }).publicUrl = before; });
const before = config.publicUrl;
const go = (method: string, path: string, cookie = "", body?: unknown) => app.request(path, { method, headers: { "content-type": "application/json", cookie }, ...(body !== undefined && { body: JSON.stringify(body) }) });
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]!).join("; ");
async function demo() {
  const cookie = cookieOf(await go("GET", "/api/state"));
  expect((await go("POST", "/api/samples/emails", cookie)).status).toBe(200);
  return { cookie, read: async (path: string) => (await go("GET", path, cookie)).json() };
}

it("uses sample emails whose amounts and dates can be found in their own words", () => {
  for (const [id, make] of Object.entries(emailSamples)) { const s = make("2026-12-29"); expect(verify(s).unverified, id).toEqual([]); expect(s.events!.every((e) => e.date > "2026-12-29"), id).toBe(true); }
});

it("fills every board from letters, and opening the samples twice changes nothing", async () => {
  const { cookie, read } = await demo(), one = await read("/api/insights");
  expect(Object.fromEntries(one.jobs.map((j: { company: string; stage: string }) => [j.company, j.stage]))).toEqual({ "Cedar Studio": "applied", "Oak Systems": "rejected", "Hillside Software": "interview", "Birch Labs": "offer" });
  expect(one.services.map((s: { name: string; ok: boolean }) => [s.name, s.ok])).toEqual([["shop.example.com", false], ["website checks", true]]);
  expect(one.money.totals.paid).toEqual([{ currency: "USD", value: 45 }]);
  expect(one.money.renewals).toMatchObject([{ what: "Hosting plan", value: 24 }]);
  expect(one.clashes).toHaveLength(1);
  expect(one.clashes[0].text).toMatch(/14:00 and .*14:30 may overlap/);
  expect(one.notices.map((n: { kind: string }) => n.kind)).toEqual(expect.arrayContaining(["clash", "down", "job", "renewal"]));
  expect(new Set(one.notices.map((n: { id: string }) => n.id)).size).toBe(one.notices.length);
  expect(one.sweater).toMatchObject({ bills: 3, meetings: 1, trips: 1, jobs: 4 });
  await go("POST", "/api/samples/emails", cookie);
  expect((await read("/api/insights")).sweater).toEqual(one.sweater);
});

it("reads the news in about a minute, and greets by the reader's clock", async () => {
  const { read } = await demo(), show = await read("/api/radio?hour=8"), words = show.parts.map((p: { text: string }) => p.text).join(" ");
  expect(words).toMatch(/^Good morning! You're listening to Postie Radio/);
  expect(words).toContain("Birch Labs made you an offer");
  expect(words).toContain("shop.example.com is having trouble");
  expect(show.seconds).toBeGreaterThan(20);
  expect(show.seconds).toBeLessThan(90);
  expect(words.length).toBeLessThan(2500);
  expect((await read("/api/radio?hour=20")).parts[0].text).toMatch(/^Good evening/);
});

it("writes a weekly letter", async () => {
  const { read } = await demo(), letter = await read("/api/weekly");
  expect(letter.greeting).toBe("Dear friend,");
  expect(letter.text.join(" ")).toMatch(/opened 11 letters.*Still on your desk/);
});

it("writes a reply that confirms the interview, and sends nothing", async () => {
  const { cookie, read } = await demo(), { jobs } = await read("/api/insights"), id = jobs.find((j: { stage: string }) => j.stage === "interview").caseId;
  const replies = await read(`/api/cases/${id}/replies`);
  expect(replies).toMatchObject({ to: "talent@hillside.example", subject: "Re: Interview invitation" });
  expect(replies.options[0]).toMatchObject({ id: "yes", answerWanted: false });
  expect(replies.options[0].body).toMatch(/Yes, I confirm: Interview with Hillside Software, on \w+ \d+ \w+ \d{4} at 14:00\./);
  expect((await go("POST", `/api/cases/${id}/replied`, cookie, { option: "nope", body: "x" })).status).toBe(400);
  expect((await go("POST", `/api/cases/${id}/replied`, cookie, { option: "yes", body: replies.options[0].body })).status).toBe(200);
  const now = await read(`/api/cases/${id}`);
  expect(now.case).toMatchObject({ respondBy: null, action: null, replyExpectedBy: null });
  expect((await read(`/api/cases/${id}/replies`)).options).toEqual([]);
  expect(now.letters.at(-1)).toMatchObject({ direction: "out", title: "Your reply" });
  expect((await go("GET", `/api/cases/${id}/replies`)).status).toBe(404); // someone else's mailbox
});

it("waits for an answer when the reply asks for one, and closes the case when it ends the matter", async () => {
  const { cookie, read } = await demo(), { jobs } = await read("/api/insights"), id = (stage: string) => jobs.find((j: { stage: string }) => j.stage === stage).caseId;
  await go("POST", `/api/cases/${id("interview")}/replied`, cookie, { option: "move", body: "Another time?" });
  expect((await read(`/api/cases/${id("interview")}`)).case.state).toBe("waiting");
  await go("POST", `/api/cases/${id("offer")}/replied`, cookie, { option: "decline", body: "No, thank you." });
  expect((await read(`/api/cases/${id("offer")}`)).case.state).toBe("solved");
});

it("keeps a meeting in the dates after its case is solved, unless the reader said no", async () => {
  const { cookie, read } = await demo(), { jobs } = await read("/api/insights"), id = jobs.find((j: { stage: string }) => j.stage === "interview").caseId;
  const listed = async () => (await read("/api/state")).agenda.some((e: { caseId: string }) => e.caseId === id);
  await go("POST", `/api/cases/${id}/solve`, cookie);
  expect((await read(`/api/cases/${id}`)).case.state).toBe("solved");
  expect(await listed()).toBe(true);
  expect((await read("/api/insights")).clashes).toHaveLength(1);
  await go("POST", `/api/cases/${id}/reopen`, cookie);
  await go("POST", `/api/cases/${id}/replied`, cookie, { option: "no", body: "Sorry, I can't come." });
  expect(await listed()).toBe(false);
});

it("offers no reply to robots, scams and paper letters", async () => {
  const { read } = await demo(), { services } = await read("/api/insights");
  expect((await read(`/api/cases/${services[0].caseId}/replies`)).options).toEqual([]);
  const forwarded = "From: Ada <ada@example.com>\nSubject: Fwd: Hi\n\n---------- Forwarded message ---------\nFrom: Bo <bo@work.example>\nDate: today\nSubject: Fwd: RE: Lunch\n\nHi";
  expect(writtenBy(forwarded, ["ada@example.com"])).toEqual({ to: "bo@work.example", subject: "Lunch" });
  expect(writtenBy("Dear sir, please pay.", [])).toBeNull();
});

it("asks about a clash only when two things are less than an hour apart on one day", () => {
  const at = (what: string, date: string, time: string | null) => ({ what, date, time, place: null, sender: "x", caseId: what, repeats: null });
  expect(clashes([at("a", "2027-01-07", "14:00"), at("b", "2027-01-07", "14:59")])).toHaveLength(1);
  expect(clashes([at("a", "2027-01-07", "14:00"), at("b", "2027-01-07", "15:00"), at("c", "2027-01-07", null), at("d", "2027-01-08", "15:00")])).toHaveLength(0);
});

const ada = { name: "Ada Lake", email: "ada@example.com", password: "correct horse", role: "everyday" };
it("sets a new password with a link that works once, and never says who has an account", async () => {
  (config as { publicUrl: unknown }).publicUrl = "https://postie.test";
  vi.stubEnv("AGENTMAIL_GATEWAY_URL", "http://gateway.test/agentmail");
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => { if (String(url).endsWith("/send")) sent.push(String(init?.body)); return Response.json({ inboxes: [{ inbox_id: "postie@mail.test", client_id: "postie" }], inbox_id: "postie@mail.test", message_id: "1" }); });
  const old = cookieOf(await go("POST", "/api/account", "", ada));
  const known = await go("POST", "/api/password/forgot", "", { email: "ADA@example.com" }), unknown = await go("POST", "/api/password/forgot", "", { email: "no@example.com" });
  expect([known.status, await known.json()]).toEqual([unknown.status, await unknown.json()]);
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  const token = /https:\/\/postie\.test\/#\/reset\/([\w-]+)/.exec(sent[0]!)![1]!;
  expect(JSON.stringify(office.db.all("SELECT * FROM resets"))).not.toContain(token);
  expect((await go("POST", "/api/password/reset", "", { token, password: "short" })).status).toBe(400);
  const done = await go("POST", "/api/password/reset", "", { token, password: "a brand new one" });
  expect(done.status).toBe(200);
  expect((await (await go("GET", "/api/state", cookieOf(done))).json()).account.email).toBe("ada@example.com");
  expect((await (await go("GET", "/api/state", old)).json()).mode).toBe("demo");
  expect((await go("POST", "/api/password/reset", "", { token, password: "and once again" })).status).toBe(400);
  expect((await go("POST", "/api/session", "", { email: ada.email, password: "a brand new one" })).status).toBe(200);
});
it("refuses a reset link after an hour", async () => {
  await go("POST", "/api/account", "", ada);
  const { token } = new Accounts(office).startReset(ada.email)!;
  office.db.run("UPDATE resets SET expires_at = ?", Date.now() - 1);
  expect((await go("POST", "/api/password/reset", "", { token, password: "a brand new one" })).status).toBe(400);
});

it("lets a Telegram chat in with its own code only, once, and reads nothing from strangers", async () => {
  (config as { publicUrl: unknown }).publicUrl = "https://postie.test";
  vi.stubEnv("TELEGRAM_GATEWAY_URL", "http://gateway.test/telegram");
  const said: string[] = [];
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => { if (String(url).endsWith("/sendMessage")) said.push((JSON.parse(String(init?.body)) as { text: string }).text); return Response.json({ ok: true, result: { username: "PostieTestBot" } }); });
  const cookie = cookieOf(await go("POST", "/api/account", "", ada)), made = await (await go("POST", "/api/telegram", cookie)).json();
  expect(made.link).toMatch(/^https:\/\/t\.me\/PostieTestBot\?start=[0-9a-f]{32}$/);
  const bot = new Telegram(office), says = (text: string, id: number, n: number) => bot.handle({ update_id: n, message: { chat: { id, type: "private" }, text } });
  await says("Your bill is $40", 7, 1);
  expect(said.at(-1)).toMatch(/don't know this chat/);
  await says(`/start ${made.link.split("=")[1]}`, 7, 2);
  expect(said.at(-1)).toMatch(/You're connected/);
  await says(`/start ${made.link.split("=")[1]}`, 8, 3);
  expect(said.at(-1)).toMatch(/used already/);
  await says("Your verification code is 482913", 7, 4);
  expect(said.at(-1)).toMatch(/login code/);
  expect(office.db.all("SELECT * FROM letters WHERE source != 'sample'")).toHaveLength(0);
  expect((await (await go("GET", "/api/telegram", cookie)).json()).linked).toBe(true);
  expect((await app.request("/webhook/telegram", { method: "POST", body: "{}" })).status).not.toBe(200);
});
