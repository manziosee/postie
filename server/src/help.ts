import { addDays, dayAndMonth, daysBetween, isDate, longDate } from "./dates.ts";
import { checkContract } from "./contract.ts";
import { money } from "./logic.ts";
import { consequencesOf, instalments, neededIn } from "./needs.ts";
import { Refused, type PostOffice } from "./postoffice.ts";
import type { Facts } from "./types.ts";

/** Three questions people ask about a letter: what if I ignore it, what if I can't pay, and what do I need? Answered by code. */

const MOST_MONTHS = 60;
const nextMonth = (today: string) => { const first = `${addDays(`${today.slice(0, 7)}-01`, 32).slice(0, 7)}-01`; return daysBetween(today, first) < 7 ? `${addDays(first, 32).slice(0, 7)}-01` : first; };

function read(office: PostOffice, mailboxId: string, caseId: string) {
  const detail = office.caseDetail(mailboxId, caseId), latest = detail.letters.findLast((l) => l.direction === "in" && l.facts);
  const facts = latest?.facts as Facts | undefined, c = detail.case, open = c.state !== "scam" && c.state !== "solved";
  // What they were asked to pay, in words that are really in the letter.
  const owed = facts?.amounts.filter((a) => a.kind === "amount_due" && a.value > 0 && !facts.unverified.includes(a.quote)).sort((a, b) => b.value - a.value)[0];
  const due = facts?.deadlines.filter((d) => d.who === "user").map((d) => d.date).sort()[0] ?? null;
  return { ...detail, c, latest, facts, open, owed, due };
}

export function help(office: PostOffice, mailboxId: string, caseId: string) {
  const { c, latest, facts, open, owed, due, today, conflicts } = read(office, mailboxId, caseId);
  if (!latest || !facts || !open) return { ignore: null, bring: null, plan: null, contract: false };
  const asked = Boolean(due || c.action || facts.next_step), waiting = c.state === "waiting";
  const items = consequencesOf(facts, due), clash = conflicts.find((x) => !x.settled_by);
  return {
    ignore: !waiting && (asked || items.length) ? { items, by: due } : null,
    bring: office.needed(mailboxId, caseId),
    plan: owed && asked && !waiting ? { owed: owed.value, currency: owed.currency, quote: owed.quote, first: nextMonth(today), clash: clash ? { earlier: clash.earlier_value, later: clash.later_value } : null } : null,
    contract: /\b(agreement|contract|terms and conditions|lease|tenancy)\b/i.test(latest.body) && checkContract(latest.body).clues.length > 1,
  };
}

/** A polite request to pay in parts. It waits as a draft, like every other letter, until the reader has sent it. */
export function askToPayInParts(office: PostOffice, mailboxId: string, caseId: string, monthly: unknown, start: unknown) {
  const { c, latest, open, owed, today, conflicts } = read(office, mailboxId, caseId);
  if (!open) throw new Refused(c.state === "scam" ? "Postie does not write to likely scams." : "This case is solved.");
  if (!owed || !latest) throw new Refused("Postie can't find an amount to pay in this letter.");
  const sum = (value: number) => money({ value, currency: owed.currency }), plan = typeof monthly === "number" ? instalments(owed.value, monthly, owed.currency) : null;
  if (!plan) throw new Refused("Type how much you can pay each month.");
  if (plan.months < 2) throw new Refused(`That pays all of it at once. Type less than ${sum(owed.value)}.`);
  if (plan.months > MOST_MONTHS) throw new Refused(`That would take ${plan.months} months. Few companies agree to more than ${MOST_MONTHS}. Try a higher amount, or ask them for help with the bill.`);
  const first = start === undefined ? nextMonth(today) : start;
  if (typeof first !== "string" || !isDate(first) || daysBetween(today, first) < 1 || daysBetween(today, first) > 120) throw new Refused("Choose a first day within the next four months.");
  const clash = conflicts.find((x) => !x.settled_by), parts = plan.last ? `${plan.full} ${plan.full === 1 ? "payment" : "payments"} of ${sum(plan.each)} and a last one of ${sum(plan.last)}` : `${plan.full} payments of ${sum(plan.each)}`;
  const text = `To ${c.sender},

${c.reference ? `Reference: ${c.reference}\n\n` : ""}Your letter of ${longDate(latest.date)} asks me to pay ${sum(owed.value)}. I want to pay, but I can't pay all of it at once.

I can pay ${sum(plan.each)} each month, starting on ${longDate(first)}. That makes ${parts}.
${clash ? `\nYour letters give two amounts, ${clash.earlier_value} and ${clash.later_value}. Please also tell me which one is right. I'm not agreeing to the higher amount by asking this.\n` : ""}
Please tell me in writing whether you accept. Please also confirm that you won't add fees or take other steps while I keep to this plan.

Please reply within 14 days.

Thank you,
[Your name]`;
  office.db.tx(() => office.addDraft(caseId, "reply", text, `You asked to pay ${sum(plan.each)} a month. That takes ${plan.months} months. They can say no, so keep the date in mind until they answer.`, today));
  return { months: plan.months };
}

/** Said the day before, so there is still time to look for a document. */
export const packing = (title: string, date: string, missing: string[]) => `${title} is on ${dayAndMonth(date)}. Still to get ready: ${missing.map((m) => m.charAt(0).toLowerCase() + m.slice(1)).join(", ")}.`;
