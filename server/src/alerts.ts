import { generateVAPIDKeys, sendNotification, WebPushError, type PushSubscription } from "web-push";
import { config } from "./config.ts";
import { daysBetween, realToday } from "./dates.ts";
import { Refused, type PostOffice } from "./postoffice.ts";

/**
 * Alerts on a phone or computer, through the browser's own push service. They say how many things wait, never which:
 * a locked screen is easy to read over someone's shoulder.
 */

interface Sub { endpoint: string; mailbox_id: string; p256dh: string; auth: string; sent_on: string | null }
export type Push = (to: PushSubscription, message: string, keys: { subject: string; publicKey: string; privateKey: string }) => Promise<unknown>;
const viaBrowserMaker: Push = (to, message, vapidDetails) => sendNotification(to, message, { vapidDetails, TTL: 12 * 3600, urgency: "normal", timeout: 10_000 });

/** The address comes from the visitor, so Postie only ever calls the push services that browsers use. */
const PUSH_SERVICES = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/;
const isPushService = (endpoint: string) => { try { const u = new URL(endpoint); return u.protocol === "https:" && !u.port && !u.username && PUSH_SERVICES.test(u.hostname); } catch { return false; } };

const DEVICES = 5;
const things = (n: number) => (n === 1 ? "One thing" : `${n} things`);

export class Alerts {
  constructor(private readonly office: PostOffice, private readonly push: Push = viaBrowserMaker) {}
  private get db() { return this.office.db; }

  /** Postie's own signing keys, made once and kept beside the letters. They open no partner service. */
  private keys() {
    const made = generateVAPIDKeys();
    this.db.run("INSERT OR IGNORE INTO kept (name, value) VALUES ('push-keys', ?)", JSON.stringify(made));
    const { publicKey, privateKey } = JSON.parse(this.db.get<{ value: string }>("SELECT value FROM kept WHERE name = 'push-keys'")!.value) as typeof made;
    return { publicKey, privateKey, subject: config.publicUrl?.startsWith("https://") ? config.publicUrl : "https://fly.io/sprites" };
  }

  status(mailboxId: string) {
    return { key: this.keys().publicKey, devices: this.db.get<{ n: number }>("SELECT count(*) AS n FROM push_subs WHERE mailbox_id = ?", mailboxId)!.n };
  }

  add(mailboxId: string, given: Record<string, unknown>) {
    const keys = (given.keys ?? {}) as Record<string, unknown>, { endpoint } = given, { p256dh, auth } = keys;
    if (typeof endpoint !== "string" || endpoint.length > 1000 || !isPushService(endpoint) || typeof p256dh !== "string" || typeof auth !== "string" || !/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{16,32}=*$/.test(auth))
      throw new Refused("This browser's alerts don't work with Postie.");
    this.db.tx(() => {
      this.db.run("INSERT INTO push_subs (endpoint, mailbox_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET mailbox_id = excluded.mailbox_id, p256dh = excluded.p256dh, auth = excluded.auth", endpoint, mailboxId, p256dh, auth, Date.now());
      this.db.run("DELETE FROM push_subs WHERE mailbox_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE mailbox_id = ? ORDER BY created_at DESC LIMIT ?)", mailboxId, mailboxId, DEVICES);
    });
  }

  /** Without an address, every device of this mailbox. */
  remove(mailboxId: string, endpoint: unknown) {
    if (typeof endpoint === "string") this.db.run("DELETE FROM push_subs WHERE mailbox_id = ? AND endpoint = ?", mailboxId, endpoint);
    else this.db.run("DELETE FROM push_subs WHERE mailbox_id = ?", mailboxId);
  }

  private async send(sub: Sub, title: string, body: string) {
    try {
      await this.push({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({ title, body }), this.keys());
      return true;
    } catch (error) {
      // The browser has taken its permission back.
      if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) this.db.run("DELETE FROM push_subs WHERE endpoint = ?", sub.endpoint);
      else console.error("An alert failed:", error instanceof WebPushError ? error.statusCode : error instanceof Error ? error.message.slice(0, 200) : error);
      return false;
    }
  }

  async test(mailboxId: string) {
    const subs = this.db.all<Sub>("SELECT * FROM push_subs WHERE mailbox_id = ?", mailboxId);
    if (!subs.length) throw new Refused("Turn alerts on first.");
    return (await Promise.all(subs.map((s) => this.send(s, "Postie can reach you", "You'll hear from me on mornings when something is due or late.")))).filter(Boolean).length;
  }

  /** What is new this morning: due today or tomorrow, late since yesterday, or in today's calendar. Not a daily nag. */
  words(mailboxId: string): { title: string; body: string } | null {
    const { today, cases, agenda } = this.office.overview(mailboxId), open = cases.filter((c) => c.state === "needs_you" || c.state === "overdue");
    const left = (c: (typeof cases)[number]) => (c.respondBy ? daysBetween(today, c.respondBy) : null);
    const now = open.filter((c) => left(c) === 0).length, tomorrow = open.filter((c) => left(c) === 1).length, missed = open.filter((c) => left(c) === -1).length;
    const late = cases.filter((c) => c.state === "overdue" && c.replyExpectedBy && daysBetween(c.replyExpectedBy, today) === 1).length;
    const events = agenda.filter((e) => e.date === today).length, pack = this.office.toPack(mailboxId).length;
    const lines = [
      now && `${things(now)} to do by today.`, tomorrow && `${things(tomorrow)} to do by tomorrow.`, missed && `${things(missed)} was due yesterday.`.replace(/^(\d+ things) was/, "$1 were"),
      late && `${late === 1 ? "One answer is" : `${late} answers are`} late. A follow-up is ready to check.`, events && `${events === 1 ? "One appointment" : `${events} appointments`} today.`, pack && "Something to get ready for tomorrow.",
    ].filter((l): l is string => Boolean(l));
    return lines.length ? { title: now || missed ? "Postie: today matters" : "Good morning from Postie", body: lines.slice(0, 3).join(" ") } : null;
  }

  async morning() {
    const today = realToday();
    let sent = 0;
    for (const sub of this.db.all<Sub>("SELECT * FROM push_subs WHERE sent_on IS NULL OR sent_on <> ?", today)) {
      const say = this.words(sub.mailbox_id);
      if (!say) continue;
      this.db.run("UPDATE push_subs SET sent_on = ? WHERE endpoint = ?", today, sub.endpoint);
      if (await this.send(sub, say.title, say.body)) sent++;
    }
    return sent;
  }
}
