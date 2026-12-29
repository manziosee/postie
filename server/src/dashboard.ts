import { addDays, daysBetween } from "./dates.ts";
import { categoryOf, findMismatch } from "./logic.ts";
import type { PostOffice } from "./postoffice.ts";
import type { Category, ConflictRow, Facts, LetterRow } from "./types.ts";

interface Planned { date: string; time: string | null; what: string; sender: string; caseId: string; kind: "due" | "reply" | "event" }

/** Everything the dashboard shows, counted from the letters themselves. */
export function dashboard(office: PostOffice, mailboxId: string) {
  const { db } = office, view = office.overview(mailboxId), today = view.today;
  const letters = db.all<LetterRow>("SELECT * FROM letters WHERE mailbox_id = ? ORDER BY received_on, seq", mailboxId);
  const facts = new Map(letters.filter((l) => l.facts).map((l) => [l.id, JSON.parse(l.facts!) as Facts]));
  const cards = new Map(view.cases.map((c) => [c.id, c]));

  const start = addDays(today, -7 * 8 + 1);
  const weeks = Array.from({ length: 8 }, (_, i) => ({ from: addDays(start, i * 7), received: 0, sent: 0 }));
  for (const l of letters) {
    const week = weeks[Math.floor(daysBetween(start, l.received_on) / 7)];
    if (week) week[l.direction === "in" ? "received" : "sent"]++;
  }

  const kinds = new Map<Category, number>();
  for (const f of facts.values()) { const k = f.scam.likely ? "scam" : categoryOf(f); kinds.set(k, (kinds.get(k) ?? 0) + 1); }

  const plan: Planned[] = [];
  for (const c of view.cases) {
    if (c.state === "solved" || c.state === "scam") continue;
    if (c.respondBy) plan.push({ date: c.respondBy, time: null, what: c.action ?? c.title, sender: c.sender, caseId: c.id, kind: "due" });
    if (c.replyExpectedBy) plan.push({ date: c.replyExpectedBy, time: null, what: `${c.sender} should answer`, sender: c.sender, caseId: c.id, kind: "reply" });
  }
  for (const l of letters) {
    const c = cards.get(l.case_id);
    if (c && c.state !== "solved" && c.state !== "scam") for (const e of facts.get(l.id)?.events ?? []) plan.push({ date: e.date, time: e.time, what: e.what, sender: c.sender, caseId: c.id, kind: "event" });
  }

  const matters = letters.flatMap((l) => {
    const f = facts.get(l.id), c = cards.get(l.case_id);
    return f?.matters?.yes && c && c.state !== "solved" && c.state !== "scam" ? [{ caseId: c.id, title: l.title, sender: c.sender, why: f.matters.why, category: categoryOf(f) }] : [];
  }).reverse().slice(0, 5);

  return {
    today, weeks, matters, saved: saved(office, mailboxId, facts),
    categories: [...kinds].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    plan: plan.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
    mail: office.mailCounts(mailboxId),
  };
}

function saved(office: PostOffice, mailboxId: string, facts: Map<string, Facts>) {
  const money = new Map<string, number>();
  for (const c of office.db.all<ConflictRow>("SELECT x.* FROM conflicts x JOIN cases k ON k.id = x.case_id WHERE k.mailbox_id = ?", mailboxId)) {
    const earlier = facts.get(c.earlier_letter), later = facts.get(c.later_letter), m = earlier && later && findMismatch(earlier, later);
    if (m) money.set(m.later.currency, (money.get(m.later.currency) ?? 0) + Math.abs(m.later.value - m.earlier.value));
  }
  const n = (sql: string) => office.db.get<{ n: number }>(sql, mailboxId)!.n;
  return {
    questioned: [...money].map(([currency, value]) => ({ currency, value })),
    lateReplies: n("SELECT count(DISTINCT d.case_id || d.created_on) AS n FROM drafts d JOIN cases k ON k.id = d.case_id WHERE k.mailbox_id = ? AND d.kind = 'follow_up'"),
    scams: n("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND is_scam = 1"),
    explained: n("SELECT count(*) AS n FROM letters WHERE mailbox_id = ? AND direction = 'in'"),
    solved: n("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND solved_at IS NOT NULL"),
  };
}
