import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { Chat, cleanState, readable, type ChatState } from "../src/chat.ts";
import { longDate } from "../src/dates.ts";
import { Db } from "../src/db.ts";
import { insights } from "../src/insights.ts";
import { Mail } from "../src/mail.ts";
import { PostOffice } from "../src/postoffice.ts";

let office: PostOffice, box: string;
const asked = vi.fn();
const NONE: ChatState = { at: null, queue: [], ask: null };
const chat = () => new Chat(office, box, "Ada", 9, asked);

beforeEach(() => {
  office = new PostOffice(new Db(":memory:"));
  box = office.createMailbox().id;
  asked.mockReset();
});

it("greets with what needs following up, then asks before it reads a letter", async () => {
  office.openSample(box, "clinicSecond");
  const hello = chat().greeting();
  expect(hello.say).toMatch(/^Good morning, Ada!/);
  expect(hello.say).toContain("2 things need you. First, “Resident card renewal”");
  expect(hello.say).toContain("Shall I read");
  expect(hello.state.ask).toBe("read");
  const card = await chat().reply("yes", hello.state, []);
  expect(card.say).toContain("City Residents Office wrote on");
  const next = await chat().reply("next", card.state, []);
  expect(next.say).toContain("Shall I read it to you?");
  const short = await chat().reply("Yes please", next.state, []);
  expect(short.say).toContain("Riverbend Clinic wrote on");
  expect(short.say).toContain("Do you want to hear every word of it?");
  const whole = await chat().reply("yes, every word", short.state, []);
  expect(whole.say).toContain("$140");
  expect(whole.say).not.toMatch(/https?:/);
  expect(asked).not.toHaveBeenCalled();
});

it("doesn't say a date twice", () => {
  office.openSample(box, "clinicSecond");
  const { respond_by } = office.db.get<{ respond_by: string }>("SELECT respond_by FROM cases WHERE title = 'Resident card renewal'")!, day = longDate(respond_by);
  office.db.run("UPDATE cases SET action = ? WHERE title = 'Resident card renewal'", `Send the papers by ${day}`);
  expect(chat().greeting().say).toContain(`send the papers by ${day}. Second`);
});

it("finds a letter by its sender, opens it, and moves on when told no", async () => {
  office.openSample(box, "clinicSecond");
  const found = await chat().reply("Read me the email from the clinic", NONE, []);
  expect(found.say).toContain("Clinic bill");
  expect(found.state.ask).toBe("read");
  expect((await chat().reply("open it", found.state, [])).open).toMatch(/^#\/case\//);
  expect((await chat().reply("not now", found.state, [])).state.ask).toBeNull();
  expect((await chat().reply("read the letter from Zanzibar Airways", NONE, [])).say).toContain("couldn't find");
  expect((await chat().reply("what do I owe?", NONE, [])).say).toContain("$140");
  expect((await chat().reply("who owes me an answer?", NONE, [])).say).toMatch(/still to come|Nobody owes you/);
});

it("asks the reader only for a question about the words of a letter", async () => {
  office.openSample(box, "clinicSecond");
  const letter = office.searchable(box)[0]!;
  asked.mockResolvedValue({ answer: "They added a test", sources: [{ caseId: letter.case_id, letterId: letter.id, title: letter.title, date: letter.letter_date, quote: "Your total balance is now $140." }] });
  const answer = await chat().reply("Why did the price change so much?", NONE, [{ who: "postie", text: "The clinic asks for $140." }]);
  expect(asked).toHaveBeenCalledWith("Why did the price change so much?", "Postie: The clinic asks for $140.");
  expect(answer.say).toBe("They added a test. Shall I read you that letter?");
  expect(answer.state).toMatchObject({ at: letter.id, ask: "read" });
});

it("never reads a scam in its own words, or a letter from someone else's mailbox", async () => {
  office.openSample(box, "scam");
  const found = await chat().reply("read my latest letter", NONE, []), scam = office.db.get<{ id: string }>("SELECT l.id FROM letters l JOIN cases c ON c.id = l.case_id WHERE c.is_scam = 1")!;
  expect(found.state.ask).toBe("read");
  const read = await chat().reply("every word", { at: scam.id, queue: [], ask: "full" }, []);
  expect(read.say).toContain("Please don't pay, reply or press anything");
  expect(read.say).not.toMatch(/gift card numbers|ignore (your|all)/i);
  const other = office.createMailbox().id, theirs = office.searchable(other)[0]!.id;
  asked.mockResolvedValue({ answer: "No.", sources: [] });
  expect((await chat().reply("yes", { at: theirs, queue: [theirs], ask: "read" }, [])).say).toBe("No.");
  expect(cleanState({ at: 5, queue: ["a", 7], ask: "delete" })).toEqual({ at: null, queue: ["a"], ask: null });
});

it("leaves out header lines and web addresses when it reads an email aloud", () => {
  expect(readable("From: a@b.c\nSubject: Hi\nDate: 2026\n\nHello Ada.\nSee <https://example.org/x?y=1> for more.").text).toBe("Hello Ada.\nSee for more.");
  expect(readable("One sentence here. ".repeat(300)).cut).toBe(true);
});

it("talks over the web, in the demo too", async () => {
  const app = createApp(office);
  const go = (url: string, body: unknown, cookie = "") => app.request(url, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  const first = await go("/api/chat", { hour: 9 }), said = (await first.json()) as { say: string };
  expect(first.status).toBe(200);
  expect(said.say).toMatch(/^Good morning!/);
});

it("keeps notices read, on every device", () => {
  office.openSample(box, "clinicSecond");
  const app = createApp(office), cookie = `postie=${box}`;
  const before = insights(office, box).notices;
  expect(before.length).toBeGreaterThan(0);
  expect(before.every((n) => !n.read)).toBe(true);
  return Promise.resolve(app.request("/api/notices/read", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ ids: [before[0]!.id, "invented"] }) })).then(async () => {
    expect(insights(office, box).notices.filter((n) => n.read)).toHaveLength(1);
    await app.request("/api/notices/read", { method: "POST", headers: { cookie } });
    expect(insights(office, box).notices.every((n) => n.read)).toBe(true);
    office.openSample(box, "scam");
    expect(office.db.get<{ n: number }>("SELECT count(*) AS n FROM notices_read WHERE id = 'invented'")!.n).toBe(0);
  });
});

it("follows several addresses, each with its own proof", () => {
  const mail = new Mail(office), mine = office.createMailbox("me", false).id;
  const write = (from: string, subject: string, to = "postie@agentmail.to") => mail.sort({ message_id: Math.random().toString(36), from, to: [to], subject, text: "Your room is booked.", timestamp: "2026-12-29T10:00:00Z", labels: ["received"] });
  mail.start(mine, "ada@example.com"); write("ada@example.com", mail.link(mine)!.code);
  mail.setReminders(mine, true);
  mail.start(mine, "work@example.org");
  expect(mail.links(mine).map((l) => Boolean(l.verified_at))).toEqual([true, false]);
  const { code } = mail.links(mine)[1]!;
  write("ada@example.com", code); // the right code from the wrong address
  expect(mail.links(mine)[1]!.verified_at).toBeNull();
  write("work@example.org", code);
  expect(mail.links(mine).every((l) => l.verified_at)).toBe(true);
  expect(() => mail.start(mine, "Work@example.org")).toThrow("connected already");
  write("hotel@example.net", "Booking", "work@example.org"); write("ada@example.com", "Fwd: Booking");
  expect(office.mailCounts(mine).waiting).toBe(2);
  mail.stop(mine, "ada@example.com");
  expect(mail.links(mine)).toMatchObject([{ email: "work@example.org", reminders: 1 }]);
  expect(office.mailCounts(mine).waiting).toBe(2);
  mail.stop(mine);
  expect(mail.links(mine)).toEqual([]);
  expect(office.mailCounts(mine).waiting).toBe(0);
});

it("keeps the connected address of a post office made before several were allowed", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "postie-old-")), "old.db"), old = new DatabaseSync(file);
  old.exec(`CREATE TABLE mailboxes (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, day_offset INTEGER NOT NULL DEFAULT 0, uploads INTEGER NOT NULL DEFAULT 0, last_review TEXT);
    CREATE TABLE mail_links (
  mailbox_id TEXT PRIMARY KEY REFERENCES mailboxes(id) ON DELETE CASCADE, email TEXT NOT NULL, code TEXT NOT NULL,
  verified_at INTEGER, reminders INTEGER NOT NULL DEFAULT 0, reminded_on TEXT, gmail_code TEXT
);
    INSERT INTO mailboxes (id, created_at) VALUES ('me', 1); INSERT INTO mail_links VALUES ('me', 'ada@example.com', 'POSTIE-1', 5, 1, NULL, 'x');`);
  old.close();
  for (let i = 0; i < 2; i++) { // opened twice: the upgrade happens once
    const db = new Db(file), mail = new Mail(new PostOffice(db));
    expect(mail.links("me")).toMatchObject([{ email: "ada@example.com", verified_at: 5, reminders: 1, gmail_code: "x" }]);
    if (i) { mail.start("me", "b@example.com"); expect(mail.links("me")).toHaveLength(2); db.run("DELETE FROM mailboxes"); expect(mail.links("me")).toEqual([]); }
    db.raw.close();
  }
});
