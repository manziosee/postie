import { takeInText } from "../src/agent/tasks.ts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import type { Message } from "../src/connectors/agentmail.ts";
import { Db } from "../src/db.ts";
import { Mail } from "../src/mail.ts";
import { PostOffice } from "../src/postoffice.ts";

let office: PostOffice, app: ReturnType<typeof createApp>;
const ada = { name: "Ada", email: "Ada@Example.com", password: "correct horse", role: "developer" };
const facts = (over: object = {}) => ({
  transcript: "x", sender: "Lake Hotel", reference: "R1", letter_date: "2026-12-29", title: "Hotel booking", explanation: "You booked a room.", next_step: null, amounts: [], deadlines: [], consequences: [], bring: [],
  scam: { likely: false, reasons: [] }, orders_to_ai: [], about: { name: "", state: "none" }, job: "none", renewal: { what: "", date: "" }, unreadable: [], category: "reservation", events: [{ what: "Check in", date: "2027-01-08", time: "14:00", place: "Lake Hotel", repeats: "once" }], matters: { yes: true, why: "You asked about trips" }, ...over,
});
let reply: unknown = facts();

beforeEach(() => {
  office = new PostOffice(new Db(":memory:"));
  app = createApp(office);
  reply = facts();
  vi.stubEnv("ANTHROPIC_GATEWAY_URL", "");
  vi.stubEnv("GROQ_GATEWAY_URL", "http://gateway.test/groq");
  vi.stubGlobal("fetch", async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const go = (method: string, path: string, body?: unknown, cookie = "") => app.request(path, { method, headers: { "content-type": "application/json", cookie }, ...(body !== undefined && { body: JSON.stringify(body) }) });
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]!).join("; ");
const join = async (who = ada) => { const r = await go("POST", "/api/account", who); expect(r.status).toBe(200); return cookieOf(r); };
const state = async (cookie: string) => (await go("GET", "/api/state", undefined, cookie)).json() as Promise<{ mode: string; account: { email: string } | null; cases: { id: string; title: string; state?: string }[]; tray: unknown[]; agenda: { what: string; time: string | null }[]; briefing: string }>;

it("gives each person an empty post office of their own, with real dates", async () => {
  const cookie = await join(), view = await state(cookie);
  expect(view).toMatchObject({ mode: "account", account: { email: "ada@example.com" }, cases: [], tray: [] });
  expect((await go("POST", "/api/skip", { days: 15 }, cookie)).status).toBe(400);
  expect((await state("")).mode).toBe("demo");
});

it("never stores a password or a session token as it is", async () => {
  const cookie = await join();
  const dump = JSON.stringify([office.db.all("SELECT * FROM users"), office.db.all("SELECT * FROM sessions")]);
  expect(dump).not.toContain(ada.password);
  expect(dump).not.toContain(cookie.split("postie-session=")[1]);
});

it("logs in with the right password only, and says the same for an unknown email", async () => {
  await join();
  const wrong = await go("POST", "/api/session", { email: ada.email, password: "wrong wrong" }), unknown = await go("POST", "/api/session", { email: "no@example.com", password: "wrong wrong" });
  expect([wrong.status, unknown.status]).toEqual([400, 400]);
  expect(await wrong.json()).toEqual(await unknown.json());
  const cookie = cookieOf(await go("POST", "/api/session", { email: "ada@example.com", password: ada.password }));
  expect((await state(cookie)).mode).toBe("account");
  await go("DELETE", "/api/session", undefined, cookie);
  expect((await state(cookie)).mode).toBe("demo");
});

it("keeps one person's letters away from another, and from a guessed mailbox cookie", async () => {
  const a = await join(), b = await join({ ...ada, email: "bo@example.com" });
  const { caseId } = (await (await go("POST", "/api/letters/text", { text: "Your room is booked.", consent: "yes" }, a)).json()) as { caseId: string };
  expect((await go("GET", `/api/cases/${caseId}`, undefined, a)).status).toBe(200);
  expect((await go("GET", `/api/cases/${caseId}`, undefined, b)).status).toBe(404);
  const box = office.db.get<{ mailbox_id: string }>("SELECT mailbox_id FROM users WHERE email = 'ada@example.com'")!.mailbox_id;
  expect((await state(`postie=${box}`)).mode).toBe("demo");
});

it("is not cleared away with the demo mailboxes, and goes when its owner says so", async () => {
  const cookie = await join();
  const box = office.db.get<{ id: string }>("SELECT mailbox_id AS id FROM users")!.id;
  expect(office.expiredMailboxes(-1)).not.toContain(box);
  expect((await go("DELETE", "/api/account", { password: "not this one" }, cookie)).status).toBe(400);
  expect((await go("DELETE", "/api/account", { password: ada.password }, cookie)).status).toBe(200);
  for (const table of ["users", "sessions"]) expect(office.db.all(`SELECT 1 FROM ${table}`), table).toEqual([]);
  expect(office.mailbox(box)).toBeUndefined();
});

it("shares one case through its link, until it is taken back", async () => {
  const cookie = await join(), { caseId } = (await (await go("POST", "/api/letters/text", { text: "Your room is booked.", consent: "yes" }, cookie)).json()) as { caseId: string };
  const { path } = (await (await go("POST", `/api/cases/${caseId}/share`, {}, cookie)).json()) as { path: string }, token = path.split("/").at(-1);
  const seen = await go("GET", `/api/shared/${token}`);
  expect(await seen.json()).toMatchObject({ case: { title: "Hotel booking" } });
  expect(seen.headers.get("set-cookie")).toBeNull();
  await go("DELETE", `/api/cases/${caseId}/share`, undefined, cookie);
  expect((await go("GET", `/api/shared/${token}`)).status).toBe(404);
});

it("puts bookings in the plan and shows what matters to this person", async () => {
  const cookie = await join();
  await go("POST", "/api/letters/text", { text: "Your room is booked.", consent: "yes" }, cookie);
  expect(await (await go("GET", "/api/dashboard", undefined, cookie)).json()).toMatchObject({
    categories: [{ category: "reservation", count: 1 }], plan: [{ date: "2027-01-08", time: "14:00", kind: "event" }], matters: [{ why: "You asked about trips" }],
  });
});

it("shows a demo round that finds a late reply and writes the letter", async () => {
  const cookie = cookieOf(await go("GET", "/api/state"));
  const round = (await (await go("POST", "/api/round", {}, cookie)).json()) as { simulated: boolean; steps: { kind: string; tone?: string }[] };
  expect(round.simulated).toBe(true);
  expect(round.steps.map((s) => s.kind)).toEqual(expect.arrayContaining(["wake", "mail", "case", "letter", "sleep"]));
  expect(round.steps.some((s) => s.tone === "late")).toBe(true);
});

const message = (over: Partial<Message>): Message => ({ message_id: Math.random().toString(36), from: "Ada <ada@example.com>", to: ["postie@agentmail.to"], subject: "Fwd: Hotel", text: "Your room is booked.", timestamp: "2026-12-29T10:00:00Z", labels: ["received"], ...over });

it("reads mail only for an address whose owner has proved it", async () => {
  const cookie = await join(), mail = new Mail(office), box = office.db.get<{ id: string }>("SELECT mailbox_id AS id FROM users")!.id;
  mail.start(box, "ada@example.com");
  const { code } = mail.link(box)!;
  mail.sort(message({}));
  mail.sort(message({ from: "eve@example.com", subject: code })); // someone else's address
  mail.sort(message({ subject: code, labels: ["unauthenticated"] })); // a forged sender
  expect(mail.link(box)!.verified_at).toBeNull();
  expect(office.mailCounts(box)).toEqual({ read: 0, setAside: 0, waiting: 0 });
  mail.sort(message({ subject: `Re: ${code}` }));
  expect(mail.link(box)!.verified_at).toBeTruthy();

  mail.sort(message({})); // forwarded by hand
  mail.sort(message({ from: "hotel@example.org", to: ["ada@example.com"], subject: "Booking" })); // forwarded automatically
  mail.sort(message({ from: "shop@example.org", to: ["ada@example.com"], subject: "Big sale", headers: { "List-Unsubscribe": "<x>" } }));
  mail.sort(message({ from: "forwarding-noreply@google.com", subject: "(#123456789) Gmail Forwarding Confirmation - Receive Mail from ada@example.com" }));
  expect(office.mailCounts(box)).toEqual({ read: 0, setAside: 1, waiting: 2 });
  expect(mail.link(box)!.gmail_code).toBe("123456789");
  const gmail = { from: "Gmail Team <forwarding-noreply@google.com>", subject: "(Gmail Forwarding Confirmation - Receive Mail from ada@example.com" };
  mail.sort(message({ ...gmail, text: "please click the link below to confirm the request:\n\nhttps://mail-settings.google.com/mail/vf-%5BAbc%5D-x_1\n\nTo cancel:\nhttps://mail-settings.google.com/mail/uf-%5BAbc%5D-x_1" }));
  expect(mail.link(box)!.gmail_code).toBe("https://mail-settings.google.com/mail/vf-%5BAbc%5D-x_1"); // the link to confirm, never the one to cancel
  mail.sort(message({ ...gmail, text: "https://example.org/mail/vf-1" }));
  expect(mail.link(box)!.gmail_code).toContain("google.com");
  expect(await mail.readQueue()).toBe(2);
  expect((await state(cookie)).cases).toHaveLength(1); // same sender and reference
  expect(office.db.get("SELECT 1 FROM mail WHERE body IS NOT NULL")).toBeUndefined();
});

it("sets newsletters aside and waits when the reader is busy", async () => {
  await join();
  const mail = new Mail(office), box = office.db.get<{ id: string }>("SELECT mailbox_id AS id FROM users")!.id;
  mail.start(box, "ada@example.com");
  mail.sort(message({ subject: mail.link(box)!.code }));
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 429 }));
  mail.sort(message({}));
  expect(await mail.readQueue()).toBe(0);
  expect(office.mailCounts(box).waiting).toBe(1);
  reply = facts({ category: "news" });
  vi.stubGlobal("fetch", async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] }));
  await mail.readQueue();
  expect(office.mailCounts(box)).toEqual({ read: 0, setAside: 1, waiting: 0 });
  expect(office.db.all("SELECT 1 FROM letters WHERE mailbox_id = ?", box)).toEqual([]);
});

it("keeps a changed invite in its first case, and doesn't call a meeting a problem", async () => {
  const cookie = await join(), box = office.db.get<{ id: string }>("SELECT mailbox_id AS id FROM users")!.id;
  reply = facts({ category: "meeting", reference: null, deadlines: [], amounts: [], next_step: "Attend the review" });
  vi.stubGlobal("fetch", async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] }));
  const day = office.today(box), invite = (time: string, cancelled = false) => [{ what: "Review", date: day, time, place: null, uid: "u1", ...(cancelled && { cancelled }) }];
  await takeInText(office, box, "Review", { invite: invite("10:00") });
  await takeInText(office, box, "Review moved", { invite: invite("15:00") });
  let now = await state(cookie);
  expect(now.cases).toHaveLength(1);
  expect(now.cases[0]!.state).toBe("noted");
  expect(now.agenda).toMatchObject([{ what: "Review", time: "15:00" }]);
  expect(now.briefing).toContain("Today you have Review at 15:00.");
  await takeInText(office, box, "Review cancelled", { invite: invite("15:00", true) });
  now = await state(cookie);
  expect(now.agenda).toEqual([]);
});

it("files outages at once, and keeps a report that looks like a newsletter", async () => {
  await join();
  const mail = new Mail(office), box = office.db.get<{ id: string }>("SELECT mailbox_id AS id FROM users")!.id;
  mail.start(box, "ada@example.com");
  mail.sort(message({ subject: mail.link(box)!.code }));
  const sent = { to: ["shop@noreply.github.com"], headers: { "X-Forwarded-For": "ada@example.com postie@agentmail.to", "List-Unsubscribe": "<x>" } };
  const down = message({ ...sent, from: "UptimeRobot <alert@uptimerobot.com>", subject: "Monitor is DOWN: api.example.com" });
  mail.sort(down); mail.sort(down); // the website and the morning round may both see it
  mail.sort(message({ ...sent, from: "GitHub <notifications@github.com>", subject: "[ada/shop] Run failed: CI - main (1a2b3c4)" }));
  expect(office.mailCounts(box)).toEqual({ read: 2, setAside: 0, waiting: 0 });
  expect(office.overview(box).cases.map((c) => c.state)).toEqual(["needs_you", "needs_you"]);
  for (const [subject, text] of [["Your Vercel security code: 358582", "x"], ["358582 is your Example code", "x"], ["Reset your password", "x"], ["Action needed", "Use this code: 358582. This code expires in 5 minutes."]]) {
    const secret = message({ ...sent, from: "Example <hi@example.net>", subject, text });
    mail.sort(secret);
    expect(office.db.get("SELECT mailbox_id, status, subject, body FROM mail WHERE id = ?", secret.message_id)).toEqual({ mailbox_id: null, status: "ignored", subject: null, body: null });
  }
  const hotel = message({ ...sent, from: "Hotel <hi@example.net>", subject: "Your booking confirmation code: 482913" });
  mail.sort(hotel); // a booking's code opens nothing
  expect(office.db.get<{ status: string }>("SELECT status FROM mail WHERE id = ?", hotel.message_id)!.status).toBe("queued");
  office.db.run("DELETE FROM mail WHERE id = ?", hotel.message_id);
  mail.sort(message({ ...sent, from: "Jobs <hi@example.net>", subject: "30 new jobs for you this week" }));
  expect(office.mailCounts(box).setAside).toBe(1);
  mail.sort(message({ ...sent, from: "Afterhours <hi@example.org>", subject: "📊 Your Afterhours week: 17 visitors" }));
  reply = facts({ category: "news", about: { name: "Afterhours", state: "report" } });
  vi.stubGlobal("fetch", async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] }));
  await mail.readQueue();
  expect(office.mailCounts(box)).toEqual({ read: 3, setAside: 1, waiting: 0 });
  reply = facts({ category: "work", next_step: null, deadlines: [], amounts: [], reference: null, about: { name: "Birch-System", state: "problem" } });
  await takeInText(office, box, "You've used 80%", { from: "alerts@example.org" });
  expect(office.overview(box).cases.find((c) => c.action === "Check Birch-System")!.state).toBe("needs_you");
});

it("keeps the picture someone chose, on every device, until the account is deleted", async () => {
  const cookie = await join(), picture = async (c: string) => ((await (await go("GET", "/api/state", undefined, c)).json()) as { avatar: string | null }).avatar;
  expect(await picture(cookie)).toBeNull();
  expect((await go("PUT", "/api/avatar", { avatar: "fox" }, cookie)).status).toBe(200);
  expect((await go("PUT", "/api/avatar", { avatar: "owl" }, cookie)).status).toBe(200);
  const phone = cookieOf(await go("POST", "/api/session", ada));
  expect(await picture(phone)).toBe("owl");
  for (const avatar of ["<svg>", 3, undefined, "toString"]) expect((await go("PUT", "/api/avatar", { avatar }, cookie)).status).toBe(400);
  expect(await picture(cookie)).toBe("owl");
  expect(await picture(await join({ ...ada, email: "bea@example.com" }))).toBeNull();
  expect((await go("PUT", "/api/avatar", { avatar: null }, cookie)).status).toBe(200);
  expect(await picture(phone)).toBeNull();
  await go("PUT", "/api/avatar", { avatar: "pig" }, cookie);
  expect((await go("DELETE", "/api/account", { password: ada.password }, cookie)).status).toBe(200);
  expect(office.db.all("SELECT * FROM avatars")).toEqual([]);
});

it("keeps no picture for the open demo", async () => {
  expect((await go("PUT", "/api/avatar", { avatar: "fox" })).status).toBe(400);
});
