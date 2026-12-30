import { randomUUID } from "node:crypto";
import { config } from "./config.ts";
import { addDays, clockTime, dayAndMonth, daysBetween, inWords, longDate, realToday } from "./dates.ts";
import type { Db } from "./db.ts";
import { agenda, HORIZON } from "./calendar.ts";
import { neededIn } from "./needs.ts";
import { packing } from "./help.ts";
import { briefing, caseState, draftDispute, draftFollowUp, findMismatch, isAutomatic, matchCase, sameService, type Match, money, verify } from "./logic.ts";
import { depositRequest, emailSamples, samples, trayLabels, type SampleId } from "./samples.ts";
import type { CaseRow, ConflictRow, DraftRow, Extraction, Facts, LetterRow, Mode, Role, RoundKind, RoundRow } from "./types.ts";

export class NotFound extends Error {}
export class Refused extends Error {}

interface Mailbox {
  id: string;
  created_at: number;
  day_offset: number;
  uploads: number;
  last_review: string | null;
}

interface Incoming {
  source: LetterRow["source"];
  fileName?: string;
  mime?: string;
  externalId?: string;
}

const REPLY_DAYS = { dispute: 14, reply: 14, follow_up: 7 } as const;

const sameName = (a: string, b: string) => matchCase({ sender: a, reference: null }, [{ id: "x", sender: b, is_scam: 0, solved_at: null } as CaseRow]).type === "ask";

/** Everything that happens to a mailbox. One instance, one database. */
const SAID_NO = "You said no";

/** The schedule set by scripts/deploy-sprite.sh. */
const WAKES_AT = "07:00";

export class PostOffice {
  constructor(readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  // Mailboxes

  mailbox(id: string | undefined): Mailbox | undefined {
    return id ? this.db.get<Mailbox>("SELECT * FROM mailboxes WHERE id = ?", id) : undefined;
  }

  createMailbox(id: string = randomUUID(), withSamples = true): Mailbox {
    this.db.tx(() => {
      this.db.run("INSERT INTO mailboxes (id, created_at) VALUES (?, ?)", id, this.now().getTime());
      if (withSamples) this.seed(id);
    });
    return this.mailbox(id)!;
  }

  deleteMailbox(id: string) {
    this.db.run("DELETE FROM mailboxes WHERE id = ?", id);
  }

  expiredMailboxes(maxAgeHours: number) {
    return this.db
      .all<{ id: string }>("SELECT id FROM mailboxes WHERE created_at < ? AND id NOT IN (SELECT mailbox_id FROM users)", this.now().getTime() - maxAgeHours * 3_600_000)
      .map((m) => m.id);
  }

  role(mailboxId: string): Role {
    return this.db.get<{ role: Role }>("SELECT role FROM users WHERE mailbox_id = ?", mailboxId)?.role ?? "everyday";
  }

  mode(mailboxId: string): Mode {
    return config.mode === "personal" ? "personal" : this.db.get("SELECT 1 FROM users WHERE mailbox_id = ?", mailboxId) ? "account" : "demo";
  }

  today(mailboxId: string) {
    return addDays(realToday(this.now()), this.mailbox(mailboxId)?.day_offset ?? 0);
  }

  /** Moves the demo clock one morning at a time, so Postie notices things on the day they happen. */
  skip(mailboxId: string, days: number) {
    for (let i = 0; i < days && this.mailbox(mailboxId)!.day_offset < 365; i++) {
      this.db.run("UPDATE mailboxes SET day_offset = day_offset + 1 WHERE id = ?", mailboxId);
      this.review(mailboxId, { kind: "simulated" });
    }
  }

  /** The next morning on which there is something to do, so a demo round has work to show. */
  daysUntilWork(mailboxId: string) {
    const today = this.today(mailboxId);
    const days = this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND solved_at IS NULL AND is_scam = 0", mailboxId)
      .filter((c) => c.reply_expected_by && !this.pendingDraft(c.id))
      .map((c) => Math.max(1, daysBetween(today, c.reply_expected_by!) + 1));
    return Math.min(45, ...(days.length ? days : [1]));
  }

  countUpload(mailboxId: string) {
    this.db.run("UPDATE mailboxes SET uploads = uploads + 1 WHERE id = ?", mailboxId);
  }

  /** Forgets everything and starts again, but remembers how many letters this visitor has had read. */
  resetMailbox(mailboxId: string) {
    const used = this.mailbox(mailboxId)?.uploads ?? 0;
    this.deleteMailbox(mailboxId);
    this.createMailbox(mailboxId);
    this.db.run("UPDATE mailboxes SET uploads = ? WHERE id = ?", used, mailboxId);
  }

  private seed(mailboxId: string) {
    const today = this.today(mailboxId);
    this.insertIncoming(mailboxId, samples.water(today), { source: "sample" }, addDays(today, -28));
    this.db.run("UPDATE cases SET solved_at = ? WHERE mailbox_id = ?", addDays(today, -28), mailboxId);
    this.insertIncoming(mailboxId, samples.clinicFirst(today), { source: "sample" }, addDays(today, -60));
    const { caseId } = this.insertIncoming(mailboxId, samples.deposit(today), { source: "sample" }, addDays(today, -7));
    this.insertOutgoing(mailboxId, caseId, "Your request", depositRequest, addDays(today, -14), "sample");
    this.insertIncoming(mailboxId, samples.permit(today), { source: "sample" }, addDays(today, -2));
  }

  // Letters

  receive(mailboxId: string, extraction: Extraction, meta: Incoming) {
    return this.db.tx(() => this.insertIncoming(mailboxId, extraction, meta, this.today(mailboxId)));
  }

  private insertIncoming(mailboxId: string, extraction: Extraction, meta: Incoming, receivedOn: string) {
    const facts = verify({ ...extraction, title: inWords(extraction.title), explanation: inWords(extraction.explanation), next_step: extraction.next_step && inWords(extraction.next_step) });
    const cases = this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ?", mailboxId);
    const invited = facts.scam.likely ? undefined : this.caseOfInvite(mailboxId, facts);
    const automatic = isAutomatic(facts), service = automatic && !facts.scam.likely ? this.caseOfService(mailboxId, facts) : undefined;
    const match: Match = service ? { type: "same", id: service } : automatic && !invited ? { type: "new" } : facts.scam.likely ? ({ type: "new" } as const) : invited ? ({ type: "same", id: invited } as const) : matchCase(facts, cases);
    const caseId = match.type === "same" ? match.id : randomUUID();
    if (match.type !== "same") {
      this.db.run(
        "INSERT INTO cases (id, mailbox_id, title, sender, reference, is_scam, created_on) VALUES (?, ?, ?, ?, ?, ?, ?)",
        caseId, mailboxId, facts.title, facts.sender, facts.reference, facts.scam.likely ? 1 : 0, receivedOn,
      );
    }
    const letterId = randomUUID();
    this.db.run(
      `INSERT INTO letters (id, mailbox_id, case_id, direction, letter_date, received_on, title, explanation, body, facts, source, file_name, mime, suggested_case_id, external_id)
       VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      letterId, mailboxId, caseId, facts.letter_date ?? receivedOn, receivedOn, facts.title, facts.explanation, facts.transcript,
      JSON.stringify(facts), meta.source, meta.fileName ?? null, meta.mime ?? null, match.type === "ask" ? match.id : null, meta.externalId ?? null,
    );
    this.log(mailboxId, caseId, receivedOn, `A letter from ${facts.sender} arrived.`);
    this.absorb(caseId, letterId, facts, receivedOn);
    return { caseId, letterId };
  }

  /** A changed or cancelled invite carries the id of the first one, so it joins the same case. */
  private caseOfInvite(mailboxId: string, facts: Facts) {
    const ids = new Set((facts.events ?? []).flatMap((e) => e.uid ?? []));
    if (!ids.size) return undefined;
    return this.db.all<{ facts: string; case_id: string }>("SELECT facts, case_id FROM letters WHERE mailbox_id = ? AND facts LIKE '%\"uid\"%' ORDER BY seq DESC", mailboxId)
      .find((l) => (JSON.parse(l.facts) as Facts).events?.some((e) => e.uid && ids.has(e.uid)))?.case_id;
  }

  /** "It's up again" belongs with "it's down", and each weekly report with the last one. */
  private caseOfService(mailboxId: string, facts: Facts) {
    return this.db.all<{ facts: string; case_id: string }>("SELECT l.facts, l.case_id FROM letters l JOIN cases k ON k.id = l.case_id WHERE l.mailbox_id = ? AND k.is_scam = 0 AND l.facts LIKE '%\"about\"%' ORDER BY l.seq DESC LIMIT 500", mailboxId)
      .find((l) => sameService(JSON.parse(l.facts) as Facts, facts))?.case_id;
  }

  /** Updates the case from a letter that has just joined it. */
  private absorb(caseId: string, letterId: string, facts: Facts, today: string) {
    if (facts.scam.likely) return;
    const earliest = (who: "user" | "sender") => facts.deadlines.filter((d) => d.who === who).map((d) => d.date).sort()[0] ?? null;
    this.db.run(
      "UPDATE cases SET respond_by = ?, action = ?, reply_expected_by = ?, solved_at = NULL WHERE id = ?",
      earliest("user"), facts.next_step, earliest("sender"), caseId,
    );
    this.db.run("UPDATE drafts SET status = 'dismissed' WHERE case_id = ? AND status = 'pending'", caseId);

    const current = this.caseRow(caseId);
    const previous = this.db
      .all<LetterRow>("SELECT * FROM letters WHERE case_id = ? AND direction = 'in' AND id <> ? ORDER BY letter_date DESC, seq DESC", caseId, letterId)
      .find((l) => l.facts);
    if (!previous?.facts) return;
    if (isAutomatic(facts)) {
      if (facts.about?.state === "ok") {
        this.db.run("UPDATE cases SET solved_at = ? WHERE id = ?", today, caseId);
        this.log(current.mailbox_id, caseId, today, `${facts.about.name} is working again.`);
      }
      return; // new figures each time are normal here, not a disagreement
    }
    const mismatch = findMismatch(JSON.parse(previous.facts) as Facts, facts);
    if (!mismatch) return;

    // A letter that returns to the first amount settles the question instead of raising a new one.
    const open = this.db.get<ConflictRow>("SELECT * FROM conflicts WHERE case_id = ? AND settled_by IS NULL", caseId);
    if (open && open.earlier_value === money(mismatch.later)) {
      this.db.run("UPDATE conflicts SET settled_by = ? WHERE id = ?", letterId, open.id);
      this.log(current.mailbox_id, caseId, today, `${current.sender} now agrees with the first amount, ${open.earlier_value}.`);
      return;
    }
    this.db.run(
      `INSERT INTO conflicts (id, case_id, label, earlier_letter, earlier_quote, earlier_value, later_letter, later_quote, later_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(), caseId, mismatch.label, previous.id, mismatch.earlier.quote, money(mismatch.earlier), letterId, mismatch.later.quote, money(mismatch.later),
    );
    const laterDate = facts.letter_date ?? today;
    this.addDraft(
      caseId, "dispute",
      draftDispute(current.sender, current.reference, mismatch, [previous.letter_date, laterDate]),
      `One letter says ${money(mismatch.earlier)} and another says ${money(mismatch.later)}. This asks them to explain.`,
      today,
    );
    this.log(current.mailbox_id, caseId, today, `Two letters from ${current.sender} don't match.`);
  }

  /** The user answers "does this letter belong with that case?" */
  answerSuggestion(mailboxId: string, letterId: string, yes: boolean) {
    return this.db.tx(() => {
      const letter = this.db.get<LetterRow>("SELECT * FROM letters WHERE id = ? AND mailbox_id = ?", letterId, mailboxId);
      if (!letter) throw new NotFound();
      const target = letter.suggested_case_id;
      this.db.run("UPDATE letters SET suggested_case_id = NULL WHERE id = ?", letterId);
      if (!yes || !target) return letter.case_id;
      this.ownCase(mailboxId, target);
      this.db.run("UPDATE letters SET case_id = ? WHERE id = ?", target, letterId);
      this.db.run("DELETE FROM cases WHERE id = ? AND NOT EXISTS (SELECT 1 FROM letters WHERE case_id = cases.id)", letter.case_id);
      if (letter.facts) this.absorb(target, letterId, JSON.parse(letter.facts) as Facts, this.today(mailboxId));
      return target;
    });
  }

  private insertOutgoing(mailboxId: string, caseId: string, title: string, body: string, date: string, source: LetterRow["source"]) {
    this.db.run(
      `INSERT INTO letters (id, mailbox_id, case_id, direction, letter_date, received_on, title, explanation, body, source)
       VALUES (?, ?, ?, 'out', ?, ?, ?, '', ?, ?)`,
      randomUUID(), mailboxId, caseId, date, date, title, body, source,
    );
  }

  // Drafts. Postie writes them; only the user sends them.

  addDraft(caseId: string, kind: DraftRow["kind"], body: string, reason: string, today: string) {
    this.db.run("UPDATE drafts SET status = 'dismissed' WHERE case_id = ? AND status = 'pending'", caseId);
    const id = randomUUID();
    this.db.run("INSERT INTO drafts VALUES (?, ?, ?, ?, ?, 'pending', ?)", id, caseId, kind, body, reason, today);
    return id;
  }

  pendingDraft(caseId: string) {
    return this.db.get<DraftRow>("SELECT * FROM drafts WHERE case_id = ? AND status = 'pending'", caseId);
  }

  updateDraft(mailboxId: string, draftId: string, body: string) {
    this.ownDraft(mailboxId, draftId);
    this.db.run("UPDATE drafts SET body = ? WHERE id = ?", body, draftId);
  }

  dismissDraft(mailboxId: string, draftId: string) {
    this.ownDraft(mailboxId, draftId);
    this.db.run("UPDATE drafts SET status = 'dismissed' WHERE id = ?", draftId);
  }

  markSent(mailboxId: string, draftId: string, body: string) {
    this.db.tx(() => {
      const draft = this.ownDraft(mailboxId, draftId);
      const today = this.today(mailboxId);
      const expected = addDays(today, REPLY_DAYS[draft.kind]);
      this.db.run("UPDATE drafts SET status = 'sent', body = ? WHERE id = ?", body, draftId);
      this.insertOutgoing(mailboxId, draft.case_id, draft.kind === "follow_up" ? "Your follow-up" : "Your letter", body, today, "user");
      this.db.run("UPDATE cases SET reply_expected_by = ?, respond_by = NULL, action = NULL WHERE id = ?", expected, draft.case_id);
      this.log(mailboxId, draft.case_id, today, `You sent a letter. Postie will look for an answer by ${longDate(expected)}.`);
    });
  }

  /** The reader answered by email. Postie keeps a copy, and waits only when an answer was asked for. */
  recordReply(mailboxId: string, caseId: string, body: string, how: { answerWanted: boolean; ends: boolean }) {
    this.db.tx(() => {
      if (this.ownCase(mailboxId, caseId).is_scam) throw new Refused("Postie does not write to likely scams.");
      const today = this.today(mailboxId), expected = how.answerWanted ? addDays(today, REPLY_DAYS.reply) : null;
      this.insertOutgoing(mailboxId, caseId, how.ends ? SAID_NO : "Your reply", body, today, "user");
      this.db.run("UPDATE cases SET reply_expected_by = ?, respond_by = NULL, action = NULL, solved_at = ? WHERE id = ?", expected, how.ends ? today : null, caseId);
      this.db.run("UPDATE drafts SET status = 'dismissed' WHERE case_id = ? AND status = 'pending'", caseId);
      this.log(mailboxId, caseId, today, `You replied.${expected ? ` Postie will look for an answer by ${longDate(expected)}.` : ""}`);
    });
  }

  // Cases

  markDone(mailboxId: string, caseId: string) {
    this.ownCase(mailboxId, caseId);
    const today = this.today(mailboxId);
    this.db.run("UPDATE cases SET action = NULL, respond_by = NULL, reply_expected_by = ? WHERE id = ?", addDays(today, REPLY_DAYS.reply), caseId);
    this.log(mailboxId, caseId, today, "You did what the letter asked. Postie is watching for an answer.");
  }

  setSolved(mailboxId: string, caseId: string, solved: boolean) {
    this.ownCase(mailboxId, caseId);
    const today = this.today(mailboxId);
    this.db.tx(() => {
      this.db.run("UPDATE cases SET solved_at = ? WHERE id = ?", solved ? today : null, caseId);
      if (solved) this.db.run("UPDATE drafts SET status = 'dismissed' WHERE case_id = ? AND status = 'pending'", caseId);
      this.log(mailboxId, caseId, today, solved ? "You marked this as solved." : "You opened this case again.");
    });
  }

  /** The morning round. Safe to run any number of times. Returns the ids of new drafts. */
  review(mailboxId: string, round: { kind: RoundKind; collected?: number; note?: string | null } = { kind: "manual" }): string[] {
    const today = this.today(mailboxId);
    return this.db.tx(() => {
      const drafts: string[] = [];
      const open = this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND solved_at IS NULL AND is_scam = 0", mailboxId);
      for (const c of open) {
        if (c.reply_expected_by && daysBetween(c.reply_expected_by, today) > 0 && !this.pendingDraft(c.id)) {
          const lastSent = this.db.get<{ letter_date: string }>(
            "SELECT letter_date FROM letters WHERE case_id = ? AND direction = 'out' ORDER BY letter_date DESC, seq DESC LIMIT 1", c.id);
          drafts.push(this.addDraft(
            c.id, "follow_up", draftFollowUp(c.sender, c.reference, lastSent?.letter_date ?? null, c.reply_expected_by, today),
            `${c.sender} should have answered by ${longDate(c.reply_expected_by)}. Nothing has arrived here.`, today));
          this.log(mailboxId, c.id, today, `No answer from ${c.sender}. Postie wrote a follow-up for you to check.`);
        }
        const left = c.respond_by ? daysBetween(today, c.respond_by) : null;
        const pack = this.missingFor(c, today);
        if (pack) this.logOnce(mailboxId, c.id, today, pack);
        if (left !== null && left <= 3) this.logOnce(mailboxId, c.id, today, left < 0 ? `The date for ${c.title}, ${dayAndMonth(c.respond_by!)}, has passed.` : `${c.title} is due by ${dayAndMonth(c.respond_by!)}.`);
      }
      this.db.run("UPDATE mailboxes SET last_review = ? WHERE id = ?", today, mailboxId);
      this.recordRound({ mailbox_id: mailboxId, kind: round.kind, on_date: today, checked: open.length, collected: round.collected ?? 0, follow_ups: drafts.length, note: round.note ?? null });
      return drafts;
    });
  }

  recordRound(r: Omit<RoundRow, "at_time">) {
    this.db.run(
      "INSERT INTO rounds (mailbox_id, kind, on_date, at_time, checked, collected, follow_ups, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      r.mailbox_id, r.kind, r.on_date, r.kind === "simulated" ? null : clockTime(this.now()), r.checked, r.collected, r.follow_ups, r.note);
  }

  /** Mornings on which Fly.io's schedule woke this machine. Only times and counts, so anyone may see them. */
  awake() {
    const real = this.db.all<RoundRow>("SELECT * FROM rounds WHERE kind = 'automation' AND mailbox_id IS ? ORDER BY seq DESC LIMIT 7", config.mode === "demo" ? null : "me");
    const mornings = real.map((r) => ({ date: r.on_date, time: r.at_time, checked: r.checked, followUps: r.follow_ups }));
    const next = clockTime(this.now()) < WAKES_AT ? realToday(this.now()) : addDays(realToday(this.now()), 1);
    return { today: realToday(this.now()), time: clockTime(this.now()), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, last: mornings[0] ?? null, mornings, next: { date: next, time: WAKES_AT } };
  }

  /** What Postie did, day by day, and the last mornings on which the Sprite really woke by itself. */
  diary(mailboxId: string) {
    const rounds = this.db.all<RoundRow>("SELECT * FROM rounds WHERE mailbox_id = ? ORDER BY seq DESC LIMIT 400", mailboxId);
    const events = this.db.all<{ case_id: string | null; on_date: string; text: string }>(
      "SELECT case_id, on_date, text FROM events WHERE mailbox_id = ? ORDER BY on_date DESC, seq LIMIT 400", mailboxId);
    const show = (r: RoundRow) => ({ kind: r.kind, time: r.at_time, checked: r.checked, collected: r.collected, followUps: r.follow_ups, note: r.note });
    const dates = [...new Set([...rounds, ...events].map((x) => x.on_date))].sort().reverse();
    const real = this.db.all<RoundRow>(
      "SELECT * FROM rounds WHERE kind = 'automation' AND mailbox_id IS ? ORDER BY seq DESC LIMIT 7", config.mode === "demo" ? null : mailboxId);
    return {
      today: this.today(mailboxId),
      mode: this.mode(mailboxId),
      days: dates.map((date) => ({
        date,
        rounds: rounds.filter((r) => r.on_date === date).map(show),
        events: events.filter((e) => e.on_date === date).map((e) => ({ caseId: e.case_id, text: e.text })),
      })),
      wakings: real.map((r) => ({ date: r.on_date, ...show(r) })),
    };
  }

  // Sample envelopes waiting on the counter

  tray(mailboxId: string): SampleId[] {
    if (this.mode(mailboxId) !== "demo") return [];
    const has = (id: SampleId) => Boolean(this.db.get("SELECT 1 FROM letters WHERE mailbox_id = ? AND external_id = ?", mailboxId, `sample:${id}`));
    const tray: SampleId[] = [];
    if (!has("clinicSecond")) tray.push("clinicSecond");
    if (!has("scam")) tray.push("scam");
    const followedUp = this.db.get(
      `SELECT 1 FROM drafts d JOIN cases c ON c.id = d.case_id WHERE c.mailbox_id = ? AND c.reference = 'RB-20418' AND d.kind = 'follow_up' AND d.status = 'sent'`, mailboxId);
    if (followedUp && !has("clinicCorrection")) tray.push("clinicCorrection");
    return tray;
  }

  openSample(mailboxId: string, id: string) {
    const known = this.tray(mailboxId).find((t) => t === id);
    if (!known) throw new NotFound();
    return this.receive(mailboxId, samples[known](this.today(mailboxId)), { source: "sample", externalId: `sample:${known}` });
  }

  /** Invented emails for the demo: an interview, an offer, an outage and more. They fill the boards. Opened once. */
  openEmails(mailboxId: string) {
    if (this.mode(mailboxId) !== "demo") throw new Refused("Sample emails are only for the demo.");
    for (const [id, make] of Object.entries(emailSamples)) {
      const externalId = `sample:${id}`;
      if (!this.hasExternal(mailboxId, externalId)) this.receive(mailboxId, make(this.today(mailboxId)), { source: "sample", externalId });
    }
  }

  // Things to bring or send, and which of them the reader has found

  needed(mailboxId: string, caseId: string) {
    const c = this.ownCase(mailboxId, caseId), today = this.today(mailboxId);
    if (c.is_scam || c.solved_at) return null;
    const lists = this.lettersOf(caseId).flatMap((l) => (l.direction === "in" && l.facts ? [JSON.parse(l.facts) as Facts] : []));
    const facts = lists.findLast((f) => neededIn(f).length);
    if (!facts) return null;
    const event = (facts.events ?? []).filter((e) => !e.cancelled).map((e) => e.date).sort().at(0), date = event ?? c.respond_by;
    // Once the day is over, or the papers have been sent, the list has done its work.
    if (event ? event < today : !c.respond_by) return null;
    const ticked = new Set(this.db.all<{ item: string }>("SELECT item FROM ticks WHERE case_id = ?", caseId).map((t) => t.item));
    return { date, going: Boolean(event), items: neededIn(facts).map((n) => ({ ...n, done: ticked.has(n.id) })) };
  }

  tick(mailboxId: string, caseId: string, item: string, done: boolean) {
    if (!this.needed(mailboxId, caseId)?.items.some((i) => i.id === item)) throw new Refused("That isn't on this list.");
    this.db.run(done ? "INSERT OR IGNORE INTO ticks (case_id, item) VALUES (?, ?)" : "DELETE FROM ticks WHERE case_id = ? AND item = ?", caseId, item);
  }

  /** The day before, a sentence about what is still missing. */
  private missingFor(c: CaseRow, today: string) {
    const list = this.needed(c.mailbox_id, c.id), missing = list?.items.filter((i) => !i.done) ?? [];
    return list?.date && missing.length && daysBetween(today, list.date) === 1 ? packing(c.title, list.date, missing.map((m) => m.item)) : null;
  }

  toPack(mailboxId: string, today = this.today(mailboxId)) {
    return this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND solved_at IS NULL AND is_scam = 0", mailboxId)
      .flatMap((c) => { const text = this.missingFor(c, today); return text ? [{ caseId: c.id, title: c.title, text }] : []; });
  }

  // Sharing one case with someone you trust. They can read it; they can't change it.

  share(mailboxId: string, caseId: string, token: string, days: number) {
    this.ownCase(mailboxId, caseId);
    const expires = this.now().getTime() + days * 86_400_000;
    this.db.run("INSERT OR REPLACE INTO shares VALUES (?, ?, ?)", token, caseId, expires);
    return expires;
  }

  unshare(mailboxId: string, caseId: string) {
    this.ownCase(mailboxId, caseId);
    this.db.run("DELETE FROM shares WHERE case_id = ?", caseId);
  }

  shared(token: string) {
    const row = this.db.get<CaseRow>("SELECT c.* FROM cases c JOIN shares s ON s.case_id = c.id WHERE s.token = ? AND s.expires_at > ?", token, this.now().getTime());
    if (!row) throw new NotFound();
    const { today, case: card, letters, draft } = this.caseDetail(row.mailbox_id, row.id);
    return {
      today, case: card, draft: draft?.body ?? null,
      letters: letters.map((l) => ({ direction: l.direction, date: l.date, title: l.title, text: l.direction === "in" ? l.explanation : l.body })),
    };
  }

  /** What Postie already knows about this sender from other cases. */
  knownSender(mailboxId: string, caseId: string) {
    const c = this.ownCase(mailboxId, caseId), today = this.today(mailboxId);
    if (c.is_scam) return [];
    return this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND id <> ? AND is_scam = 0 ORDER BY created_on DESC", mailboxId, caseId)
      .filter((o) => sameName(o.sender, c.sender)).slice(0, 3).map((o) => this.memory(o, today));
  }

  memory(c: CaseRow, today: string) {
    const conflict = this.db.get<ConflictRow>("SELECT * FROM conflicts WHERE case_id = ? LIMIT 1", c.id);
    const chased = this.db.get("SELECT 1 FROM drafts WHERE case_id = ? AND kind = 'follow_up'", c.id);
    const note = conflict ? `They wrote ${conflict.earlier_value}, then ${conflict.later_value}.` : chased ? "They were late to answer." : c.solved_at ? `Solved on ${dayAndMonth(c.solved_at)}.` : "Still open.";
    return { caseId: c.id, title: c.title, sender: c.sender, date: c.created_on, state: this.present(c, today).state, note, warning: Boolean(conflict || chased) };
  }

  mailCounts(mailboxId: string) {
    const rows = this.db.all<{ status: string; n: number }>("SELECT status, count(*) AS n FROM mail WHERE mailbox_id = ? GROUP BY status", mailboxId);
    const of = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
    return { read: of("read"), setAside: of("set_aside"), waiting: of("queued") };
  }

  // Views

  /** Meetings stay here after a case is solved, because the reader still has to go. Saying no takes them away. */
  agenda(mailboxId: string, today = this.today(mailboxId)) {
    const rows = this.db.all<{ facts: string; sender: string; case_id: string }>(
      "SELECT l.facts, c.sender, l.case_id FROM letters l JOIN cases c ON c.id = l.case_id WHERE l.mailbox_id = ? AND l.facts IS NOT NULL AND c.is_scam = 0 AND (c.solved_at IS NULL OR NOT EXISTS (SELECT 1 FROM letters o WHERE o.case_id = c.id AND o.direction = 'out' AND o.title = ?)) ORDER BY l.received_on, l.seq", mailboxId, SAID_NO);
    return agenda(rows.map((r) => ({ facts: JSON.parse(r.facts) as Facts, sender: r.sender, caseId: r.case_id })), today, addDays(today, HORIZON));
  }

  overview(mailboxId: string) {
    const today = this.today(mailboxId);
    const box = this.mailbox(mailboxId)!;
    const cases = this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ?", mailboxId).map((c) => this.present(c, today));
    const tray = this.tray(mailboxId), coming = this.agenda(mailboxId, today);
    return {
      today,
      agenda: coming.slice(0, 40),
      mode: this.mode(mailboxId),
      briefing: briefing(cases, tray.length, today, coming.filter((e) => e.date === today), this.toPack(mailboxId, today).map((p) => p.text)),
      skipped: box.day_offset,
      ownLetters: this.db.get<{ n: number }>("SELECT count(*) AS n FROM letters WHERE mailbox_id = ? AND direction = 'in' AND source <> 'sample'", mailboxId)!.n,
      lastReview: box.last_review,
      cases,
      tray: tray.map((id) => ({ id, ...trayLabels[id]! })),
      events: this.db.all<{ case_id: string | null; on_date: string; text: string }>(
        "SELECT case_id, on_date, text FROM events WHERE mailbox_id = ? ORDER BY on_date DESC, seq DESC LIMIT 6", mailboxId),
    };
  }

  private present(c: CaseRow, today: string) {
    const draft = this.pendingDraft(c.id);
    const { n } = this.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM letters WHERE case_id = ?", c.id)!;
    const conflict = this.db.get("SELECT 1 FROM conflicts WHERE case_id = ? AND settled_by IS NULL", c.id);
    return {
      id: c.id,
      title: c.title,
      sender: c.sender,
      reference: c.reference,
      state: caseState(c, today, Boolean(draft)),
      respondBy: c.respond_by,
      action: c.action,
      replyExpectedBy: c.reply_expected_by,
      solvedOn: c.solved_at,
      letters: n,
      hasDraft: Boolean(draft),
      mismatch: Boolean(conflict) && !c.solved_at,
    };
  }

  caseDetail(mailboxId: string, caseId: string) {
    const row = this.ownCase(mailboxId, caseId);
    const today = this.today(mailboxId);
    return {
      today,
      case: this.present(row, today),
      letters: this.lettersOf(caseId).map((l) => ({
        id: l.id,
        direction: l.direction,
        date: l.letter_date,
        title: l.title,
        explanation: l.explanation,
        body: l.body,
        facts: l.facts ? (JSON.parse(l.facts) as Facts) : null,
        source: l.source,
        pages: l.mime ? 1 + this.extraPages(l.id).length : 0,
        suggestedCase: l.suggested_case_id
          ? (this.db.get<{ id: string; title: string }>("SELECT id, title FROM cases WHERE id = ?", l.suggested_case_id) ?? null)
          : null,
      })),
      draft: this.pendingDraft(caseId) ?? null,
      conflicts: this.db.all<ConflictRow>("SELECT * FROM conflicts WHERE case_id = ?", caseId),
    };
  }

  allLetters(mailboxId: string) {
    const today = this.today(mailboxId);
    const cases = new Map(this.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ?", mailboxId).map((c) => [c.id, c]));
    return this.db.all<LetterRow>("SELECT * FROM letters WHERE mailbox_id = ? ORDER BY letter_date DESC, seq DESC", mailboxId).map((l) => {
      const c = cases.get(l.case_id)!;
      return {
        id: l.id, caseId: c.id, caseTitle: c.title, sender: c.sender, direction: l.direction, date: l.letter_date, title: l.title,
        summary: l.explanation || l.body.split("\n").filter((line) => line.length > 40)[0] || "", body: l.body,
        state: caseState(c, today, Boolean(this.pendingDraft(c.id))),
      };
    });
  }

  lettersOf(caseId: string) {
    return this.db.all<LetterRow>("SELECT * FROM letters WHERE case_id = ? ORDER BY letter_date, seq", caseId);
  }

  /** Letters that may be used to answer questions. Scam letters are left out. */
  searchable(mailboxId: string) {
    return this.db.all<LetterRow>(
      "SELECT l.* FROM letters l JOIN cases c ON c.id = l.case_id WHERE l.mailbox_id = ? AND c.is_scam = 0 ORDER BY l.letter_date DESC, l.seq DESC LIMIT 60", mailboxId);
  }

  letter(mailboxId: string, letterId: string) {
    const letter = this.db.get<LetterRow>("SELECT * FROM letters WHERE id = ? AND mailbox_id = ?", letterId, mailboxId);
    if (!letter) throw new NotFound();
    return letter;
  }

  // Pages after the first, for letters photographed page by page

  addPage(letterId: string, n: number, mime: string) {
    this.db.run("INSERT INTO letter_pages (letter_id, n, mime) VALUES (?, ?, ?)", letterId, n, mime);
  }

  extraPages(letterId: string) {
    return this.db.all<{ n: number; mime: string }>("SELECT n, mime FROM letter_pages WHERE letter_id = ? ORDER BY n", letterId);
  }

  translation(letterId: string, language: string) {
    return this.db.get<{ explanation: string; next_step: string | null }>("SELECT explanation, next_step FROM translations WHERE letter_id = ? AND language = ?", letterId, language);
  }

  saveTranslation(letterId: string, language: string, t: { explanation: string; next_step: string | null }) {
    this.db.run("INSERT OR REPLACE INTO translations VALUES (?, ?, ?, ?)", letterId, language, t.explanation, t.next_step);
  }

  hasExternal(mailboxId: string, externalId: string) {
    return Boolean(this.db.get("SELECT 1 FROM letters WHERE mailbox_id = ? AND external_id = ?", mailboxId, externalId));
  }

  caseRow(caseId: string) {
    return this.db.get<CaseRow>("SELECT * FROM cases WHERE id = ?", caseId)!;
  }

  ownCase(mailboxId: string, caseId: string) {
    const row = this.db.get<CaseRow>("SELECT * FROM cases WHERE id = ? AND mailbox_id = ?", caseId, mailboxId);
    if (!row) throw new NotFound();
    return row;
  }

  private ownDraft(mailboxId: string, draftId: string) {
    const draft = this.db.get<DraftRow>(
      "SELECT d.* FROM drafts d JOIN cases c ON c.id = d.case_id WHERE d.id = ? AND c.mailbox_id = ?", draftId, mailboxId);
    if (!draft) throw new NotFound();
    if (draft.status !== "pending") throw new Refused("This draft has already been dealt with.");
    return draft;
  }

  /** For reminders that stay true for days: said once, not every morning. */
  private logOnce(mailboxId: string, caseId: string, date: string, text: string) {
    if (!this.db.get("SELECT 1 FROM events WHERE case_id = ? AND text = ?", caseId, text)) this.log(mailboxId, caseId, date, text);
  }

  private log(mailboxId: string, caseId: string, date: string, text: string) {
    this.db.run(
      `INSERT INTO events (mailbox_id, case_id, on_date, text) SELECT ?, ?, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM events WHERE case_id = ? AND on_date = ? AND text = ?)`,
      mailboxId, caseId, date, text, caseId, date, text);
  }
}
