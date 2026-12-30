import { expect, it } from "vitest";
import { WebPushError } from "web-push";
import { Alerts } from "../src/alerts.ts";
import { createApp } from "../src/app.ts";
import { config } from "../src/config.ts";
import { checkContract } from "../src/contract.ts";
import { addDays, realToday } from "../src/dates.ts";
import { Db } from "../src/db.ts";
import { verify } from "../src/logic.ts";
import { consequencesOf, instalments, neededIn } from "../src/needs.ts";
import { PostOffice } from "../src/postoffice.ts";
import { samples } from "../src/samples.ts";
import type { Extraction } from "../src/types.ts";
import { CONTRACT } from "../../web/src/contract.ts";
import { rescue, WAYS } from "../../web/src/rescue.ts";

const visit = async () => {
  const office = new PostOffice(new Db(":memory:")), app = createApp(office);
  let cookie = "";
  const call = async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
    const r = await app.request(path, { method, headers: { "content-type": "application/json", ...(cookie && { cookie }) }, body: body ? JSON.stringify(body) : undefined });
    cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: r.status, data: (await r.json()) as any };
  };
  const state = (await call("/api/state")).data, find = (title: string) => state.cases.find((c: any) => c.title === title).id as string;
  return { office, call, find, box: office.db.get<{ id: string }>("SELECT id FROM mailboxes")!.id };
};
const letter = (transcript: string, more: Partial<Extraction> = {}): Extraction => ({ sender: "Elm Office", reference: "E-1", letter_date: null, title: "Card", explanation: "A card.", next_step: null, transcript, amounts: [], deadlines: [], scam: { likely: false, reasons: [] }, orders_to_ai: [], unreadable: [], ...more });
const facts = (transcript: string, more: Partial<Extraction> = {}) => verify(letter(transcript, more));

it("says what happens if a letter is ignored, with its sentence", async () => {
  const { call, find } = await visit(), id = find("Resident card renewal"), { ignore } = (await call(`/api/cases/${id}/help`)).data;
  expect(ignore.items).toHaveLength(1);
  const body = (await call(`/api/cases/${id}`)).data.letters[0].body;
  expect(body).toContain(ignore.items[0].quote);
  expect(ignore.items[0].date).toBe(ignore.by);
});

it("finds threats in letters read earlier, and makes none up", () => {
  const found = (t: string) => consequencesOf(facts(t), "2027-01-09").map((c) => c.what);
  expect(found("If you do not pay by 9 January, we may disconnect your supply.")).toEqual(["They may stop the service."]);
  expect(found("Failure to reply will result in court action.")[0]).toMatch(/court/);
  for (const calm of ["Please pay $40 by 9 January.", "If you did not request this, please ignore it and nothing will be charged.", "If you have no questions, we will see you on Monday.", "Thank you for your payment."]) expect(found(calm), calm).toEqual([]);
  expect(consequencesOf(facts("Hello.", { consequences: [{ what: "They sue you.", date: null, quote: "We will sue." }] }), null)).toEqual([]);
});

it("lists what to bring, remembers ticks, and speaks up the day before", async () => {
  const { office, call, find, box } = await visit(), id = find("Resident card renewal"), list = async () => (await call(`/api/cases/${id}/help`)).data.bring;
  const first = await list();
  expect(first.items.map((i: any) => i.done)).toEqual([false, false]);
  expect((await call(`/api/cases/${id}/tick`, { item: first.items[0].id, done: true })).status).toBe(200);
  expect((await call(`/api/cases/${id}/tick`, { item: "a horse", done: true })).status).toBe(400);
  expect((await list()).items.map((i: any) => i.done)).toEqual([true, false]);
  office.skip(box, 7);
  expect(office.toPack(box)).toEqual([]);
  office.skip(box, 1);
  expect(office.toPack(box)[0]!.text).toMatch(/Still to get ready: proof of your address/);
  expect(office.overview(box).briefing).toContain("Still to get ready");
  expect((await call("/api/insights")).data.notices.some((n: any) => n.id.startsWith("due:pack:"))).toBe(true);
  await call(`/api/cases/${id}/tick`, { item: first.items[1].id, done: true });
  expect(office.toPack(box)).toEqual([]);
  await call(`/api/cases/${id}/done`, {});
  expect(await list()).toBeNull();
});

it("reads a list out of an older letter, but only what is asked for", () => {
  const items = (t: string, more = {}) => neededIn(facts(t, more)).map((n) => n.item);
  expect(items("Please bring your passport, a passport photo and proof of address.")).toEqual(["A passport photo", "Proof of your address", "Your passport"]);
  expect(items("Send one proof of address such as a bank statement.")).toEqual(["Proof of your address"]);
  for (const calm of ["You do not need to bring your ID.", "We have received your passport.", "Never send your bank statement by email."]) expect(items(calm), calm).toEqual([]);
  expect(items("Bring your passport.", { bring: [] })).toEqual([]); // a reader that looked and found nothing is believed
});

it("counts instalments without losing a coin", () => {
  expect(instalments(140, 15, "USD")).toEqual({ full: 9, each: 15, last: 5, months: 10 });
  expect(instalments(0.3, 0.1, "USD")).toEqual({ full: 3, each: 0.1, last: 0, months: 3 });
  expect(instalments(100_000, 30_000, "RWF")).toEqual({ full: 3, each: 30_000, last: 10_000, months: 4 });
  for (const bad of [0, -5, NaN, Infinity, 0.001]) expect(instalments(140, bad, "USD")).toBeNull();
});

it("asks to pay in parts, waits for an answer and follows up", async () => {
  const { office, call, find, box } = await visit(), id = find("Clinic bill");
  expect((await call(`/api/cases/${id}/help`)).data.plan).toBeNull(); // the first letter asks for nothing yet
  await call("/api/samples/clinicSecond/open", {});
  const { plan } = (await call(`/api/cases/${id}/help`)).data;
  expect(plan).toMatchObject({ owed: 140, currency: "USD", clash: { earlier: "$80.00", later: "$140.00" } });
  for (const bad of [{ monthly: 0 }, { monthly: 140 }, { monthly: 1 }, { monthly: "15" }, { monthly: 15, first: "2020-01-01" }]) expect((await call(`/api/cases/${id}/plan`, bad)).status, JSON.stringify(bad)).toBe(400);
  expect((await call(`/api/cases/${id}/plan`, { monthly: 15 })).data).toEqual({ months: 10 });
  const { draft } = (await call(`/api/cases/${id}`)).data;
  expect(draft.body).toContain("9 payments of $15.00 and a last one of $5.00");
  expect(draft.body).toContain("I'm not agreeing to the higher amount");
  await call(`/api/drafts/${draft.id}/sent`, { body: draft.body });
  office.skip(box, 15);
  expect((await call(`/api/cases/${id}`)).data.draft.kind).toBe("follow_up");
});

it("offers none of this on a likely scam", async () => {
  const { call } = await visit(), { caseId } = (await call("/api/samples/scam/open", {})).data;
  expect((await call(`/api/cases/${caseId}/help`)).data).toEqual({ ignore: null, bring: null, plan: null, contract: false });
  expect((await call(`/api/cases/${caseId}/plan`, { monthly: 20 })).status).toBe(400);
});

it("points at the costly sentences in a contract, and leaves kind ones alone", async () => {
  const { clues } = checkContract(CONTRACT), ids = clues.map((c) => c.id);
  expect(ids).toEqual(expect.arrayContaining(["renews", "exit", "locked", "notice", "price"]));
  for (const c of clues) expect(CONTRACT).toContain(c.quote);
  const kind = checkContract("This agreement will not renew automatically. You can cancel at any time with no cancellation fee. We will never share your personal details with third parties. We may not increase the price.");
  expect(kind.clues).toEqual([]);
  expect(kind.missing).toContain("What you pay in total");
  const { call } = await visit(), before = (await call("/api/letters")).data.length;
  expect((await call("/api/contract", { text: CONTRACT })).data.by).toBe("rules");
  expect((await call("/api/contract", { text: "x".repeat(20_001) })).status).toBe(400);
  expect((await call("/api/contract", { text: CONTRACT, closer: true })).status).toBeGreaterThanOrEqual(400);
  expect((await call("/api/letters")).data).toHaveLength(before);
});

it("says whom to call first for every way of paying, and writes the message", () => {
  for (const way of WAYS) {
    const plan = rescue({ way: way.id, amount: "$299", when: "today", to: "National Parcel Authority", name: "" });
    expect(plan.first.length, way.id).toBeGreaterThan(20);
    expect(plan.steps.length).toBeGreaterThanOrEqual(4);
    expect(plan.message).toContain("scam");
    expect(plan.message).not.toMatch(/undefined|null| {2}/);
  }
});

const sub = (endpoint = "https://fcm.googleapis.com/fcm/send/abc") => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
const own = async () => {
  const v = await visit();
  await v.call("/api/account", { name: "Ada", email: "ada@example.com", password: "a long password", role: "everyday" });
  return { ...v, mailbox: v.office.db.get<{ mailbox_id: string }>("SELECT mailbox_id FROM users")!.mailbox_id };
};

it("takes alerts only for an account, and only through real push services", async () => {
  expect((await (await visit()).call("/api/alerts", sub())).status).toBe(400);
  const { call } = await own();
  for (const bad of ["https://169.254.169.254/latest", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com:8443/x", "https://me@fcm.googleapis.com/x", "nonsense"]) expect((await call("/api/alerts", sub(bad))).status, bad).toBe(400);
  for (const good of ["https://fcm.googleapis.com/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x", "https://db5p.notify.windows.com/x"]) expect((await call("/api/alerts", sub(good))).status, good).toBe(200);
  expect((await call("/api/alerts")).data.devices).toBe(4);
  expect((await call("/api/alerts", { endpoint: "https://web.push.apple.com/x" }, "DELETE")).data.devices).toBe(3);
  expect((await call("/api/alerts", {}, "DELETE")).data.devices).toBe(0);
  expect((await call("/api/alerts/test", {})).status).toBe(400);
});

it("sends one alert on a morning that matters, without names, and forgets a browser that left", async () => {
  const { office, mailbox } = await own(), sent: string[] = [];
  let gone = false;
  const alerts = new Alerts(office, async (_to, message) => { if (gone) throw new WebPushError("Gone", 410, {}, "", ""); sent.push(message); });
  alerts.add(mailbox, sub());
  expect(await alerts.morning()).toBe(0); // nothing is due
  const by = addDays(realToday(), 1);
  office.receive(mailbox, letter("Bring your ID by then.", { next_step: "Send your ID", bring: [{ item: "Your ID", quote: "Bring your ID by then." }], deadlines: [{ who: "user", what: "Send it", date: by, quote: "Bring your ID by then." }] }), { source: "claude" });
  expect(await alerts.morning()).toBe(1);
  expect(await alerts.morning()).toBe(0);
  expect(JSON.parse(sent[0]!).body).toBe("One thing to do by tomorrow. Something to get ready for tomorrow.");
  expect(sent[0]).not.toMatch(/Elm|Card|ID/);
  gone = true;
  expect(await alerts.test(mailbox)).toBe(0);
  expect(alerts.status(mailbox).devices).toBe(0);
  expect(alerts.status(mailbox).key).toBe(new Alerts(office).status(mailbox).key);
  expect(config.mode).toBe("demo");
});

it("keeps every invented sentence honest: each quote is in its letter", () => {
  for (const [name, make] of Object.entries(samples)) expect(verify(make("2026-12-30")).unverified, name).toEqual([]);
});
