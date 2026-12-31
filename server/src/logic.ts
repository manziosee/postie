import { dayAndMonth, daysBetween, isDate, longDate } from "./dates.ts";
import type { Amount, CaseRow, CaseState, Category, Extraction, Facts } from "./types.ts";

/**
 * Pure rules. The model reads letters; this file decides what is late,
 * what belongs together and what does not match.
 */

const squash = (text: string) =>
  text.toLowerCase().normalize("NFKC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();

export const quoteIsInLetter = (quote: string, transcript: string) =>
  squash(quote).length > 0 && squash(transcript).includes(squash(quote));

/** Checks every quote against the letter and drops dates that are not real calendar dates. */
export function verify(extraction: Extraction): Facts {
  const quotes = [
    ...extraction.amounts.map((a) => a.quote),
    ...extraction.deadlines.map((d) => d.quote),
    ...extraction.scam.reasons.map((r) => r.quote),
    ...extraction.orders_to_ai,
    ...(extraction.consequences ?? []).map((c) => c.quote),
    ...(extraction.bring ?? []).map((b) => b.quote),
  ];
  return {
    ...extraction,
    letter_date: isDate(extraction.letter_date) ? extraction.letter_date : null,
    deadlines: extraction.deadlines.filter((d) => isDate(d.date)),
    ...(extraction.consequences && { consequences: extraction.consequences.map((c) => ({ ...c, date: isDate(c.date) ? c.date : null })) }),
    ...(extraction.renewal && !isDate(extraction.renewal.date) && { renewal: { what: "", date: "" } }),
    ...(extraction.events && { events: extraction.events.filter((e) => isDate(e.date)).map((e) => ({ ...e, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time ?? "") ? e.time : null })) }),
    unverified: [...new Set(quotes.filter((q) => !quoteIsInLetter(q, extraction.transcript)))],
  };
}

export const caseState = (row: CaseRow, today: string, hasPendingDraft: boolean): CaseState => {
  if (row.is_scam) return "scam";
  if (row.solved_at) return "solved";
  if (row.reply_expected_by) return daysBetween(row.reply_expected_by, today) > 0 ? "overdue" : "waiting";
  if (hasPendingDraft || row.respond_by || row.action) return "needs_you";
  return "noted";
};

/** The model names the subject. Letters read before it did, and the samples, are sorted by their words. */
export function categoryOf(facts: Facts): Exclude<Category, "scam"> {
  if (facts.category) return facts.category;
  const words = `${facts.title} ${facts.sender}`.toLowerCase();
  if (/card|permit|licen[cs]e|council|office|tax|visa/.test(words)) return "official";
  if (facts.amounts.some((a) => a.kind === "amount_due") || /bill|invoice|deposit|payment/.test(words)) return "bill";
  if (/appointment|check-?up/.test(words)) return "appointment";
  return "other";
}

const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export type Match = { type: "same"; id: string } | { type: "ask"; id: string } | { type: "new" };

/** Same sender and reference files itself. Same sender alone is only a suggestion. */
export function matchCase(letter: Pick<Extraction, "sender" | "reference">, cases: CaseRow[]): Match {
  const sameSender = cases.filter((c) => !c.is_scam && key(c.sender) === key(letter.sender));
  const reference = letter.reference ? key(letter.reference) : "";
  if (reference) {
    const exact = sameSender.find((c) => c.reference && key(c.reference) === reference);
    if (exact) return { type: "same", id: exact.id };
  }
  const open = sameSender.filter((c) => !c.solved_at);
  return open.length === 1 && open[0] ? { type: "ask", id: open[0].id } : { type: "new" };
}

type Message = Pick<Extraction, "about" | "category" | "transcript">;
const isReport = (m: Message) => m.about?.state === "report" || (m.category === "report" && m.about?.state === "none");
/** An automatic message about a service, or regular figures. Its sender's address is known. */
export const isAutomatic = (m: Message) => Boolean(m.about?.from) && (m.about?.state !== "none" || isReport(m));
/** "Your week: 17 visitors" and "Your week: 25 visitors" are the same subject. */
const subjectOf = (m: Message) => key((/^Subject: (.*)$/m.exec(m.transcript)?.[1] ?? "").replace(/\d+/g, ""));

/** True when two automatic messages are about the same thing, from the same address. */
export function sameService(a: Message, b: Message): boolean {
  if (!isAutomatic(a) || !isAutomatic(b) || a.about!.from !== b.about!.from || isReport(a) !== isReport(b)) return false;
  const [x, y] = [key(a.about!.name), key(b.about!.name)];
  if (!isReport(a)) return Boolean(x) && x === y;
  // The reader may name a report a little differently each week.
  return Boolean(x && y && (x.includes(y) || y.includes(x))) || (Boolean(subjectOf(a)) && subjectOf(a) === subjectOf(b));
}

export const money = (amount: Pick<Amount, "value" | "currency">) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: amount.currency }).format(amount.value);
  } catch {
    return `${amount.value} ${amount.currency}`;
  }
};

export interface Mismatch {
  label: string;
  earlier: Amount;
  later: Amount;
}

const onlyVerified = (facts: Facts, kind: Amount["kind"]) =>
  facts.amounts.filter((a) => a.kind === kind && !facts.unverified.includes(a.quote));

/**
 * Compares the amount owed in two letters. It only speaks up when each letter
 * states exactly one such amount in the same currency, so it stays quiet when unsure.
 */
export function findMismatch(earlier: Facts, later: Facts): Mismatch | null {
  const [a, ...moreA] = onlyVerified(earlier, "amount_due");
  const [b, ...moreB] = onlyVerified(later, "amount_due");
  if (!a || !b || moreA.length || moreB.length) return null;
  if (a.currency !== b.currency || a.value === b.value) return null;
  return { label: "Amount you owe", earlier: a, later: b };
}

/** Plain drafts, used when no model is connected or it fails. */
export function draftDispute(sender: string, reference: string | null, m: Mismatch, dates: [string, string]) {
  return `To ${sender},

${reference ? `Reference: ${reference}\n\n` : ""}Your two letters show different amounts, and I would like to understand why.

Your letter of ${longDate(dates[0])} says: "${m.earlier.quote}"
Your letter of ${longDate(dates[1])} says: "${m.later.quote}"

Please tell me which amount is correct. If it is ${money(m.later)}, please send an itemised list showing what was added. Please also confirm that nothing further will be charged while you look into this.

Please reply in writing within 14 days.

Thank you,
[Your name]`;
}

export function draftFollowUp(sender: string, reference: string | null, sentOn: string | null, dueOn: string, today: string) {
  const late = daysBetween(dueOn, today);
  return `To ${sender},

${reference ? `Reference: ${reference}\n\n` : ""}${sentOn ? `I wrote to you on ${longDate(sentOn)}. ` : ""}I expected an answer by ${longDate(dueOn)}. That was ${late} ${late === 1 ? "day" : "days"} ago and I have not received one.

Please reply in writing within 7 days, or tell me who is handling this and when I can expect an answer.

Thank you,
[Your name]`;
}

interface Card {
  title: string; sender: string; state: CaseState; action: string | null; respondBy: string | null;
  replyExpectedBy: string | null; hasDraft: boolean; mismatch: boolean;
}
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (n: number) => WORDS[n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The morning summary, short enough to listen to. Written by code, so it can't get a date wrong. */
export function briefing(cards: Card[], unopened: number, today: string, on: { what: string; time: string | null }[] = [], pack: string[] = []): string {
  const late = cards.filter((c) => c.state === "overdue"), yours = cards.filter((c) => c.state === "needs_you");
  const n = late.length + yours.length, waiting = cards.filter((c) => c.state === "waiting").length;
  const rest = waiting ? `, and ${inWords(waiting)} ${waiting === 1 ? "is" : "are"} waiting for an answer` : "";
  const lines = [n ? `${capital(inWords(n))} ${n === 1 ? "problem needs" : "problems need"} you${rest}.` : waiting ? `Nothing needs you today${rest}.` : "Nothing needs you today."];
  for (const c of [...late, ...yours].slice(0, 3)) {
    const days = c.replyExpectedBy ? daysBetween(c.replyExpectedBy, today) : 0;
    if (c.state === "overdue" && days > 0) lines.push(`${c.sender} ${days === 1 ? "is one day" : `is ${inWords(days)} days`} late${c.hasDraft ? ", so I wrote a follow-up for you to check" : ""}.`);
    else if (c.mismatch && c.hasDraft) lines.push(`Two letters from ${c.sender} don't match, so I wrote a letter asking why.`);
    else if (c.hasDraft) lines.push(`A letter to ${c.sender} is ready for you to check.`);
    else if (c.respondBy && daysBetween(today, c.respondBy) < 0) lines.push(`The date for "${c.title}" has passed. It's still worth contacting ${c.sender} today.`);
    else if (c.action) {
      const step = c.action.replace(/[.\s]+$/, "");
      const by = c.respondBy && !step.includes(dayAndMonth(c.respondBy)) ? `, by ${dayAndMonth(c.respondBy)}` : ""; // the step may already say when
      lines.push(`${c.sender}: ${step.charAt(0).toLowerCase()}${step.slice(1)}${by}.`);
    }
  }
  const events = on.slice(0, 4).map((e) => `${e.what}${e.time ? ` at ${e.time}` : ""}`);
  if (events.length) lines.splice(1, 0, `Today you have ${events.length > 1 ? `${events.slice(0, -1).join(", ")} and ${events.at(-1)}` : events[0]}${on.length > 4 ? `, and ${on.length - 4} more` : ""}.`);
  if (pack.length) lines.push(...pack);
  if (unopened) lines.push(`${capital(inWords(unopened))} new ${unopened === 1 ? "letter is" : "letters are"} on the counter.`);
  return lines.join(" ");
}

/**
 * A model sometimes copies a letter twice, the second time with its lines broken. The second copy goes when it starts like
 * the first one and says nothing new. Any new number, such as a page with other amounts, keeps everything. Only a number at the
 * edge of a line may be a piece of a known one, because that is where the broken copy cuts.
 */
export function withoutRepeat(text: string): string {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), lines = text.split("\n"), first = lines.findIndex((l) => plain(l).length >= 6);
  if (first < 0) return text;
  for (let i = first + 3; i < lines.length; i++) {
    const here = plain(lines[i]!), start = plain(lines[first]!);
    if (here.length < 6 || !(here.startsWith(start) || start.startsWith(here))) continue;
    const head = lines.slice(0, i).join("\n").trimEnd(), a = plain(head), b = plain(lines.slice(i).join("\n"));
    if (b.length < 60 || b.length > a.length * 1.15) continue;
    const numbers = (s: string): string[] => s.match(/\d+(?:[.,]\d+)*/g) ?? [], known = new Set(numbers(head));
    const isNew = (line: string) => [...line.matchAll(/\d+(?:[.,]\d+)*/g)].some(({ 0: n, index }) =>
      !known.has(n) && !((!/[\p{L}\p{N}]/u.test(line.slice(0, index)) || !/[\p{L}\p{N}]/u.test(line.slice(index + n.length))) && [...known].some((k) => k.startsWith(n) || k.endsWith(n))));
    if (lines.slice(i).some(isNew)) continue;
    let same = 0, all = 0;
    for (let k = 0; k + 8 <= b.length; k++) { all++; if (a.includes(b.slice(k, k + 8))) same++; }
    if (same / all >= 0.7) return head;
  }
  return text;
}
