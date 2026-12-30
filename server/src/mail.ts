import { randomBytes } from "node:crypto";
import { NotConnected } from "./agent/model.ts";
import { weekly } from "./insights.ts";
import { readNotice } from "./notices.ts";
import { sniff, takeIn, takeInText } from "./agent/tasks.ts";
import { cleanEmail } from "./accounts.ts";
import { config } from "./config.ts";
import * as agentmail from "./connectors/agentmail.ts";
import { ConnectorError, isConnected } from "./connectors/gateway.ts";
import { realToday } from "./dates.ts";
import { inviteText, readInvite } from "./calendar.ts";
import { Refused, type PostOffice } from "./postoffice.ts";
import type { Role } from "./types.ts";

interface Link { mailbox_id: string; email: string; code: string; verified_at: number | null; reminders: number; reminded_on: string | null; gmail_code: string | null }
interface Queued { id: string; mailbox_id: string; body: string; tries: number; subject: string }

const DAY = 86_400_000, LONGEST = 9_000, MOST_ADDRESSES = 5;
const bare = (from: string) => (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
const plain = (html: string) => html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();

/** Words that make a bulk message worth reading anyway. Everything else sent in bulk is set aside without an AI call. */
const WORTH_READING = /invoice|receipt|\bbill|payment|refund|statement|renew|expir|booking|booked|reservation|itinerary|ticket|flight|check-?in|appointment|\bdue\b|overdue|deadline|reminder|meeting|stand-?up|\bsync\b|\bcall\b|interview|calendar|invit|resched|cancel|zoom|\bmeet\b|deliver|contract|application|applied|candidate|recruit|hiring|job offer|offer letter|opportunit|collaborat|freelance|weekly (summary|report)|monthly (summary|report)|your .*\b(week|month)\b|visitors|usage|allowance|quota|limit|\bis (down|up)\b|outage|incident|fail/i;
/** Codes and links that open an account. Postie never keeps or reads these, whoever forwards them. */
const OPENS_ACCOUNT = /\b(verification|security|log-?in|sign-?in|authentication|one-time|2fa) (pass)?code\b.{0,12}\d{4,8}\b|\b\d{4,8} is your\b.{0,40}\bcode\b|\b(verification|security|log-?in|sign-?in|authentication|one-time) (pass)?(code|word)\b|\botp\b|\b(reset|forgot|change) your password\b|\bpassword reset\b|\b(magic|sign-?in|log-?in) link\b/i;
const CODE_INSIDE = /\b(code|otp|passcode)\b[^\n]{0,60}\b(expires?|valid)\b[^\n]{0,20}\b(minutes?|mins?|hour)\b/i;
export const opensAccount = (subject: string, text: string) => OPENS_ACCOUNT.test(subject) || OPENS_ACCOUNT.test(text.slice(0, 300)) || CODE_INSIDE.test(text);
/** Lists of adverts for jobs, not an answer about one. */
const JOB_ADVERTS = /\bjob alerts?\b|\bnew jobs?\b|\bjobs? (for you|you may|match)/i;
/** Each role adds its own words. They never take any away. */
const ALSO: Record<Role, RegExp> = {
  everyday: /school|clinic|council|insurance|\btax/i,
  developer: /fail|broken|\bbuild|deploy|pull request|review|incident|outage|alert|security|vulnerab|\bapi key|domain|release|sprint|retro/i,
  manager: /approv|blocked|decision|milestone|sprint|retro|roadmap|client|feedback|action (needed|required)|status/i,
  founder: /approv|sign(ed|ature)?\b|invest|board|term sheet|legal|\btax|payroll|customer|proposal|partner|offer/i,
};

export class Mail {
  private running: Promise<number> | null = null;
  private last = 0;
  /** True when reading stopped because the reader was busy, so whoever asked can ask again. */
  private busy = false;
  constructor(private readonly office: PostOffice) {}
  private get db() { return this.office.db; }

  /** Someone's addresses, the proven ones first. */
  links(mailboxId: string) {
    return this.db.all<Link>("SELECT * FROM mail_links WHERE mailbox_id = ? ORDER BY verified_at IS NULL, verified_at, rowid", mailboxId);
  }
  link(mailboxId: string): Link | undefined { return this.links(mailboxId)[0]; }

  async status(mailboxId: string) {
    const available = await isConnected("agentmail"), links = this.links(mailboxId);
    const address = available ? await agentmail.inbox().catch(() => null) : null;
    return {
      available: Boolean(address), address, instant: Boolean(config.publicUrl),
      links: links.map((l) => ({ email: l.email, code: l.code, verified: Boolean(l.verified_at), gmailCode: l.verified_at ? l.gmail_code : null })), most: MOST_ADDRESSES,
      reminders: links.find((l) => l.reminders)?.email ?? null,
      ...this.office.mailCounts(mailboxId),
      items: this.db.all<Record<string, string | null>>("SELECT on_date AS date, sender, subject, status, reason, case_id AS caseId FROM mail WHERE mailbox_id = ? ORDER BY seen_at DESC LIMIT 12", mailboxId),
    };
  }

  /** Nothing is accepted for an address until its owner has written from it with this code. */
  start(mailboxId: string, email: unknown) {
    const address = cleanEmail(email), code = `POSTIE-${randomBytes(4).toString("hex").toUpperCase()}`;
    const proven = this.links(mailboxId).filter((l) => l.verified_at);
    if (proven.some((l) => l.email === address)) throw new Refused("This address is connected already.");
    if (proven.length >= MOST_ADDRESSES) throw new Refused(`Postie can follow ${MOST_ADDRESSES} addresses. Remove one first.`);
    this.db.run("DELETE FROM mail_links WHERE mailbox_id = ? AND verified_at IS NULL", mailboxId); // one at a time waits for its proof
    this.db.run("INSERT INTO mail_links (mailbox_id, email, code) VALUES (?, ?, ?)", mailboxId, address, code);
  }

  /** Removes one address, or all of them. Mail that hasn't been read yet goes with the last one. */
  stop(mailboxId: string, email?: string) {
    const had = this.links(mailboxId).some((l) => l.reminders && (!email || l.email === email));
    this.db.run("DELETE FROM mail_links WHERE mailbox_id = ? AND (? IS NULL OR email = ?)", mailboxId, email ?? null, email ?? null);
    const left = this.links(mailboxId).filter((l) => l.verified_at);
    if (!left.length) this.db.run("DELETE FROM mail WHERE mailbox_id = ? AND status = 'queued'", mailboxId);
    else if (had) this.setReminders(mailboxId, true);
  }

  setReminders(mailboxId: string, on: boolean) {
    const first = this.link(mailboxId);
    if (!first?.verified_at) throw new Refused("Connect your email first.");
    // One reminder in the morning is enough, so only the first address gets it.
    this.db.run("UPDATE mail_links SET reminders = (? AND email = ?) WHERE mailbox_id = ?", on ? 1 : 0, first.email, mailboxId);
  }

  /** Looks in the inbox, at most once in `gap` milliseconds. Returns how many letters were read. */
  check(gap = 60_000): Promise<number> {
    if (this.running) return this.running;
    if (Date.now() - this.last < gap || !this.db.get("SELECT 1 FROM mail_links")) return Promise.resolve(0);
    this.last = Date.now();
    this.running = this.collect().then(() => this.readQueue()).finally(() => { this.running = null; });
    return this.running;
  }

  /** An email has just arrived. Answers false when it should be tried again later. */
  async arrived(): Promise<boolean> {
    await this.running?.catch(() => 0); // that look may have begun before this email
    await this.check(0);
    return !this.busy;
  }

  private async collect() {
    if (!(await isConnected("agentmail"))) return;
    this.db.run("DELETE FROM mail WHERE mailbox_id IS NULL AND seen_at < ?", Date.now() - 30 * DAY);
    const found = await agentmail.recent(new Date(Date.now() - 3 * DAY));
    for (const { message_id: id } of found.reverse()) {
      if (this.db.get("SELECT 1 FROM mail WHERE id = ?", id)) continue;
      this.sort(await agentmail.read(id));
    }
  }

  /** Decides whose message this is. Mail for nobody known is remembered by its id only. */
  sort(m: agentmail.Message) {
    const put = (mailbox: string | null, status: string, extra: { body?: string; reason?: string } = {}) =>
      this.db.run("INSERT OR IGNORE INTO mail (id, mailbox_id, status, seen_at, on_date, sender, subject, body, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        m.message_id, mailbox, status, Date.now(), mailbox && m.timestamp.slice(0, 10), mailbox && m.from.slice(0, 200), mailbox && (m.subject ?? "").slice(0, 200), extra.body ?? null, extra.reason ?? null);
    if (m.labels?.some((l) => l === "unauthenticated" || l === "spam" || l === "blocked")) return put(null, "ignored");
    const from = bare(m.from), subject = m.subject ?? "";
    const code = /POSTIE-[0-9A-F]{8}/.exec(subject)?.[0];
    if (code) {
      const link = this.db.get<Link>("SELECT * FROM mail_links WHERE code = ? AND email = ? AND verified_at IS NULL", code, from);
      if (link) {
        this.db.run("DELETE FROM mail_links WHERE email = ? AND mailbox_id <> ?", from, link.mailbox_id);
        this.db.run("UPDATE mail_links SET verified_at = ? WHERE mailbox_id = ? AND email = ?", Date.now(), link.mailbox_id, from);
      }
      return put(null, "ignored");
    }
    if (from === "forwarding-noreply@google.com") {
      const owner = /from\s+(\S+@\S+)/i.exec(subject)?.[1]?.toLowerCase(), number = /#(\d{6,12})/.exec(subject)?.[1];
      // Gmail sends a link to press, or in older messages a number to type. Only the owner may press it, so Postie just shows it.
      const proof = /https:\/\/mail(?:-settings)?\.google\.com\/mail\/vf-[^\s<>"']+/.exec(m.text?.trim() || plain(m.html ?? ""))?.[0] ?? number;
      if (owner && proof) this.db.run("UPDATE mail_links SET gmail_code = ? WHERE email = ? AND verified_at IS NOT NULL", proof, owner);
      return put(null, "ignored");
    }
    const header = (name: string) => Object.entries(m.headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1] ?? "";
    const people = [from, ...header("x-forwarded-for").split(/[\s,]+/), ...(m.to ?? []), ...(m.cc ?? [])].map(bare).filter((a) => a.includes("@"));
    const link = people.map((a) => this.db.get<Link>("SELECT * FROM mail_links WHERE email = ? AND verified_at IS NOT NULL", a)).find(Boolean);
    if (!link) return put(null, "ignored");
    const byOwner = this.links(link.mailbox_id).some((l) => l.verified_at && l.email === from);
    const text = (m.text?.trim() || plain(m.html ?? "")).slice(0, LONGEST), date = m.timestamp.slice(0, 10), whole = `From: ${m.from}\nSubject: ${subject}\nDate: ${date}\n\n${text}`;
    // Kept by its id only: not even the subject, because the code is often in it.
    if (OPENS_ACCOUNT.test(subject) || CODE_INSIDE.test(text)) return put(null, "ignored");
    const notice = readNotice(from, subject, whole, date);
    if (notice) {
      // Only the program that writes the line first may open the case.
      if (!put(link.mailbox_id, "read").changes) return;
      const { caseId } = this.office.receive(link.mailbox_id, notice, { source: "claude", externalId: `mail:${m.message_id}` });
      return this.db.run("UPDATE mail SET case_id = ? WHERE id = ?", caseId, m.message_id);
    }
    if (!byOwner && JOB_ADVERTS.test(subject)) return put(link.mailbox_id, "set_aside", { reason: "A list of job adverts" });
    const invite = (m.attachments ?? []).find((a) => a.size <= 500_000 && (/calendar/i.test(a.content_type ?? "") || /\.ics$/i.test(a.filename ?? "")));
    if (!byOwner && (header("list-unsubscribe") || /bulk|list/i.test(header("precedence"))) && !WORTH_READING.test(subject) && !ALSO[this.office.role(link.mailbox_id)].test(subject) && !invite) return put(link.mailbox_id, "set_aside", { reason: "Sent to many people" });
    const files = (m.attachments ?? []).filter((a) => a.content_disposition !== "inline" && a.size <= config.maxUploadBytes && /pdf|jpe?g|png|webp/i.test(a.content_type ?? ""));
    put(link.mailbox_id, "queued", { body: JSON.stringify({ text: whole, from, file: files[0] && { id: files[0].attachment_id, name: files[0].filename ?? "attachment" }, invite: invite?.attachment_id }) });
  }

  private readToday(mailboxId?: string) {
    const since = Date.parse(`${realToday()}T00:00:00`);
    return this.db.get<{ n: number }>(`SELECT count(*) AS n FROM mail WHERE tries > 0 AND seen_at >= ? ${mailboxId ? "AND mailbox_id = ?" : ""}`, ...(mailboxId ? [since, mailboxId] : [since]))!.n;
  }

  /** Reads what is waiting, within a daily limit for each person and for everyone. The rest waits for tomorrow. */
  async readQueue(): Promise<number> {
    let count = 0;
    this.busy = false;
    // The website and the morning round are two programs, so each message is claimed before it is read.
    this.db.run("UPDATE mail SET status = 'queued' WHERE status = 'reading' AND seen_at < ?", Date.now() - 600_000);
    for (const m of this.db.all<Queued>("SELECT id, mailbox_id, body, tries, subject FROM mail WHERE status = 'queued' ORDER BY seen_at LIMIT 100")) {
      if (this.readToday() >= config.emailsPerDay) break;
      if (this.readToday(m.mailbox_id) >= config.emailsPerPerson) continue;
      if (!this.db.run("UPDATE mail SET status = 'reading', seen_at = ? WHERE id = ? AND status = 'queued'", Date.now(), m.id).changes) continue;
      try {
        const { text, from, file, invite: ics } = JSON.parse(m.body) as { text: string; from?: string; file?: { id: string; name: string }; invite?: string }, externalId = `mail:${m.id}`;
        const done = (status: string, caseId: string | null, reason: string | null) =>
          this.db.run("UPDATE mail SET status = ?, case_id = ?, reason = ?, body = NULL, tries = tries + 1, seen_at = ? WHERE id = ?", status, caseId, reason, Date.now(), m.id);
        const bytes = file && (await agentmail.attachment(m.id, file.id, config.maxUploadBytes).catch(() => null)), mime = bytes && sniff(bytes);
        if (bytes && mime) {
          const { caseId } = await takeIn(this.office, m.mailbox_id, [{ bytes, mime }], file.name, externalId);
          done("read", caseId, null);
        } else {
          const invite = ics ? readInvite((await agentmail.attachment(m.id, ics, 500_000)).toString("utf8")) : [];
          const result = await takeInText(this.office, m.mailbox_id, invite.length ? `${text}\n\n${inviteText(invite)}` : text, { externalId, skipNews: true, invite, from });
          if (result.setAside) { done("set_aside", null, "A newsletter or notice"); continue; }
          done("read", result.caseId, null);
        }
        count++;
      } catch (error) {
        console.error("An email could not be read:", error instanceof Error ? error.message.slice(0, 200) : error);
        if (error instanceof NotConnected || (error instanceof ConnectorError && error.status === 429)) {
          this.db.run("UPDATE mail SET status = 'queued' WHERE id = ?", m.id); // nothing wrong with the email
          this.busy = true;
          break;
        }
        this.db.run("UPDATE mail SET tries = tries + 1, seen_at = ?, status = CASE WHEN tries >= 2 THEN 'failed' ELSE 'queued' END, body = CASE WHEN tries >= 2 THEN NULL ELSE body END, reason = CASE WHEN tries >= 2 THEN 'Postie could not read this one' END WHERE id = ?", Date.now(), m.id);
      }
    }
    return count;
  }

  /** One short email in the morning, only to a proven address, only when something needs its owner. */
  async remind() {
    if (!(await isConnected("agentmail"))) return 0;
    let sent = 0;
    for (const link of this.db.all<Link>("SELECT * FROM mail_links WHERE reminders = 1 AND verified_at IS NOT NULL")) {
      const today = realToday(), view = this.office.overview(link.mailbox_id);
      const n = view.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length;
      const on = view.agenda.filter((e) => e.date === today).length;
      const letter = weekly(this.office, link.mailbox_id, this.db.get<{ name: string }>("SELECT name FROM users WHERE mailbox_id = ?", link.mailbox_id)?.name.split(" ")[0] ?? null);
      if (!(n || on || letter.sunday) || link.reminded_on === today) continue;
      this.db.run("UPDATE mail_links SET reminded_on = ? WHERE mailbox_id = ?", today, link.mailbox_id);
      const sunday = `${letter.greeting}\n\n${letter.text.join("\n\n")}\n\n${letter.closing}\n\nPostie`;
      await (letter.sunday ? agentmail.sendMail(link.email, "Your Sunday letter from Postie", sunday) : agentmail.sendMail(link.email, `Postie: ${!n ? "your day" : n === 1 ? "one thing needs" : `${n} things need`} you`, `Good morning.\n\n${view.briefing}\n\nOpen Postie to see each one. You can turn these reminders off under Connect.\n\nPostie`))
        .then(() => sent++, (error: unknown) => console.error("A reminder failed:", error instanceof Error ? error.message.slice(0, 200) : error));
    }
    return sent;
  }
}
