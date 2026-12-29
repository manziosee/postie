import { addDays, dayAndMonth, daysBetween } from "./dates.ts";
import { money } from "./logic.ts";
import { Refused, type PostOffice } from "./postoffice.ts";

/**
 * "Practise the call": Postie plays the person who picks up the phone. The clerk follows rules, not an AI,
 * so practice never runs out. Nobody is called, and nothing that is said is kept.
 */

export interface Goal { id: "reference" | "problem" | "stand" | "date" | "proof"; label: string; done: boolean }
export interface Call { with: string; lines: { who: "clerk" | "you"; text: string }[]; over: boolean; goals: Goal[]; tips: string[]; say: string }

const DIGITS: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
const squash = (s: string) => s.toLowerCase().replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (w) => DIGITS[w]!).replace(/[^a-z0-9]/g, "");

const ASKS_DATE = /\b(when|how long|by what|which day|what day|deadline|by (?:monday|tuesday|wednesday|thursday|friday|next week|the end|\d))\b/i;
const ASKS_PROOF = /\b(your name|who am i (?:speaking|talking)|speaking (?:to|with)|in writing|by (?:email|e-mail|letter|post)|(?:write|email|send) (?:me|it|that|this)|confirmation|confirm (?:it|that|this))\b/i;
const REFUSES = /\b(no|not|don'?t|won'?t|can'?t|cannot|before i pay|first|dispute|disagree|wrong|check|look into|explain|why)\b/i;
const PAYS = /\b(yes|okay|ok|sure|fine|i(?:'ll| will) pay)\b/i;
const PROBLEM = /\b(bill|balance|amount|charge[ds]?|wrong|different|higher|more than|mistake|letter|reply|replied|answer|heard|waiting|appointment|deposit|renew\w*|document|proof|photo|payment|pay|extra|time|interview|offer|refund|why|question|problem)\b/i;

export function practiseCall(office: PostOffice, mailboxId: string, caseId: string, said: string[]): Call {
  const c = office.caseDetail(mailboxId, caseId), today = office.today(mailboxId), { case: row, conflicts } = c;
  if (row.state === "scam") throw new Refused("Don't call a likely scam, not even for practice. Find the real number on an old bill.");
  const clash = conflicts.find((x) => !x.settled_by), late = row.replyExpectedBy && daysBetween(row.replyExpectedBy, today) > 0 ? row.replyExpectedBy : null;
  const due = c.letters.findLast((l) => l.direction === "in")?.facts?.amounts.find((a) => a.kind === "amount_due");
  const digits = row.reference?.replace(/\D/g, "") ?? "", knows = (t: string) => digits.length >= 3 ? squash(t).includes(digits) : squash(t).includes(squash(row.reference ?? "?"));

  const goals: Goal[] = [
    ...(row.reference ? [{ id: "reference" as const, label: `Give your reference: ${row.reference}`, done: false }] : []),
    { id: "problem", label: clash ? `Say what's wrong: ${clash.earlier_value} became ${clash.later_value}` : late ? "Say that nobody answered your letter" : `Say what it's about: ${row.title}`, done: false },
    ...(clash || due ? [{ id: "stand" as const, label: "Don't agree to pay before they explain", done: false }] : []),
    { id: "date", label: "Ask when you'll hear back", done: false },
    { id: "proof", label: "Ask for a name, or for it in writing", done: false },
  ];
  const goal = (id: Goal["id"]) => goals.find((g) => g.id === id), meet = (id: Goal["id"]) => { const g = goal(id); if (g) g.done = true; };
  const lines: Call["lines"] = [{ who: "clerk", text: `Hello, ${row.sender}, how can I help you?` }];
  const reply = addDays(today, 7);
  let stage: "open" | "pushed" | "closing" = "open", over = false, asked = 0;
  if (!goal("stand")) stage = "open";

  for (const words of said.slice(0, 8)) {
    if (over) break;
    lines.push({ who: "you", text: words });
    const before = { date: goal("date")!.done, proof: goal("proof")!.done };
    if (row.reference && knows(words)) meet("reference");
    if (PROBLEM.test(words)) meet("problem");
    if (ASKS_DATE.test(words)) meet("date");
    if (ASKS_PROOF.test(words)) meet("proof");
    const now = { date: goal("date")!.done && !before.date, proof: goal("proof")!.done && !before.proof };
    const promise = [now.date && `You'll have an answer by ${dayAndMonth(reply)}.`, now.proof && "My name is Sam, and I'll send you that in writing."].filter(Boolean).join(" ");
    const say = (text: string) => lines.push({ who: "clerk", text });

    if (stage === "pushed") {
      if (PAYS.test(words) && !REFUSES.test(words)) { say(`All right, I'll note that you will pay. ${promise || "Is there anything else?"}`); }
      else { meet("stand"); say(`I understand. I'll ask a colleague to check it, and you don't need to pay until then. ${promise || "Is there anything else?"}`); }
      stage = "closing";
    } else if (stage === "open" && goal("reference") && !goal("reference")!.done && asked < 1) {
      asked++;
      say(goal("problem")!.done ? "I'm sorry to hear that. Do you have your reference number?" : "Of course. Do you have your reference number?");
    } else if (stage === "open" && !goal("problem")!.done && asked < 3) {
      asked = 3;
      say("Thank you, I've found it. What would you like to ask about it?");
    } else if (stage === "open" && goal("stand")) {
      const sum = clash?.later_value ?? money(due!);
      say(`${goal("reference")?.done ? "Thank you, I've found it" : "I looked it up by your name"}. My screen says ${sum}, and that looks right to me. Would you like to pay it now?`);
      stage = "pushed";
    } else if (stage === "open") {
      say(late ? `I'm sorry, your letter is still on somebody's desk. I'll pass it on today. ${promise || "Is there anything else?"}` : `Thank you. I've made a note, and someone will look at it. ${promise || "Is there anything else?"}`);
      stage = "closing";
    } else if (promise && !(goal("date")!.done && goal("proof")!.done)) say(`${promise} Is there anything else?`);
    else { say(promise ? `${promise} Goodbye, and thank you for calling.` : "Thank you for calling. Goodbye."); over = true; }
    if (!over && stage === "closing" && goal("date")!.done && goal("proof")!.done) { lines.at(-1)!.text = `${lines.at(-1)!.text.replace(/ ?Is there anything else\?$/, "")} Goodbye, and thank you for calling.`; over = true; }
  }
  if (said.length >= 8) over = true;

  const advice: Record<Goal["id"], string> = {
    reference: `Start with your reference, ${row.reference}. Read it slowly, and they'll find you at once.`,
    problem: clash ? `Say the two amounts in one sentence: "In your first letter it was ${clash.earlier_value}, and now it's ${clash.later_value}."` : late ? `Say when you expected their answer: "You should have answered by ${dayAndMonth(late)}."` : `Say what it's about in one short sentence, such as "${row.title}".`,
    stand: "You don't have to pay on the phone. You can say: \"Please explain the amount first. I'll pay when it's right.\"",
    date: "Before you hang up, ask: \"When will I hear from you?\" Without a date, nobody is late.",
    proof: "Ask for a name, or for the answer in writing. Then you can prove what they said.",
  };
  const missed = goals.filter((g) => !g.done), tips = missed.slice(0, 2).map((g) => advice[g.id]);
  if (over && tips.length < 2) tips.push(...["You said everything that matters. Write down the date and the name when you make the real call.", "Keep the letter in front of you, and speak as slowly as you like."].slice(0, 2 - tips.length));

  const hint = !lines.some((l) => l.who === "you")
    ? `Hello, ${row.reference ? `my reference is ${row.reference}. ` : ""}${clash ? `Your first letter said ${clash.earlier_value}, and now you ask for ${clash.later_value}. Why?` : late ? `I wrote to you, and I should have had an answer by ${dayAndMonth(late)}.` : `I'm calling about this: ${row.title}.`}`
    : stage === "pushed" ? "No, not yet. Please explain the amount first."
      : missed.some((g) => g.id === "reference") && stage === "open" ? `It's ${row.reference}.`
        : missed.some((g) => g.id === "problem") && stage === "open" ? `It's about my ${row.title.toLowerCase()}.`
          : "When will I hear from you, and can I have that in writing?";
  return { with: row.sender, lines, over, goals, tips: over ? tips : [], say: over ? "" : hint };
}
