import { improveDraft } from "./agent/tasks.ts";
import { dayAndMonth, daysBetween } from "./dates.ts";
import type { Mail } from "./mail.ts";
import type { PostOffice } from "./postoffice.ts";
import type { DraftRow } from "./types.ts";

export interface Step { kind: "wake" | "mail" | "case" | "letter" | "sleep"; text: string; caseId: string | null; tone?: "good" | "late" }

/** The morning round, done now and told step by step. Every line describes something that really happened. */
export async function morningRound(office: PostOffice, mail: Mail, mailboxId: string) {
  const demo = office.mode(mailboxId) === "demo", steps: Step[] = [];
  const say = (kind: Step["kind"], text: string, caseId: string | null = null, tone?: Step["tone"]) => steps.push({ kind, text, caseId, ...(tone && { tone }) });
  const letters = demo ? 0 : await mail.check(0).catch(() => 0);
  const had = new Set(office.db.all<{ id: string }>("SELECT d.id FROM drafts d JOIN cases c ON c.id = d.case_id WHERE c.mailbox_id = ?", mailboxId).map((d) => d.id));
  if (demo) office.skip(mailboxId, office.daysUntilWork(mailboxId)); else office.review(mailboxId, { kind: "manual", collected: letters });

  const { today, cases, tray } = office.overview(mailboxId);
  const drafts = office.db.all<DraftRow>("SELECT d.* FROM drafts d JOIN cases c ON c.id = d.case_id WHERE c.mailbox_id = ? AND d.kind = 'follow_up' AND d.status = 'pending'", mailboxId).filter((d) => !had.has(d.id));
  say("wake", `It's the morning of ${dayAndMonth(today)}. Postie gets up.`);
  say("mail", letters ? `Opened the mailbag and read ${letters} new ${letters === 1 ? "email" : "emails"}.` : tray.length ? `Looked in the mailbag. ${tray.length} sealed ${tray.length === 1 ? "envelope is" : "envelopes are"} still waiting for you.` : "Looked in the mailbag. Nothing new.");
  const open = cases.filter((c) => c.state !== "solved" && c.state !== "scam");
  for (const c of open) {
    const late = c.replyExpectedBy ? daysBetween(c.replyExpectedBy, today) : 0, left = c.respondBy ? daysBetween(today, c.respondBy) : null;
    const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
    if (late > 0) say("case", `${c.sender} should have answered. They are ${days(late)} late.`, c.id, "late");
    else if (c.replyExpectedBy) say("case", `${c.sender} has until ${dayAndMonth(c.replyExpectedBy)} to answer.`, c.id, "good");
    else if (left !== null && left < 0) say("case", `${c.title}: the date passed ${days(-left)} ago.`, c.id, "late");
    else if (left !== null) say("case", `${c.title}: you have ${days(left)} left.`, c.id, left <= 3 ? "late" : "good");
    else say("case", `${c.title}: nothing has changed.`, c.id, "good");
  }
  for (const d of drafts) {
    if (!demo) await improveDraft(office, d);
    say("letter", `Wrote a follow-up to ${cases.find((c) => c.id === d.case_id)!.sender}. It waits for you to check.`, d.case_id);
  }
  say("sleep", drafts.length ? "Went back to sleep. Nothing was sent without you." : "Went back to sleep.");
  return { date: today, simulated: demo, steps };
}
