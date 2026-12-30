/** The quick scam check: signs that code can find by itself. The message is not kept, and no AI is asked. */

export interface Clue { reason: string; quote: string }
export interface Checked { verdict: "scam" | "careful" | "unknown"; clues: Clue[]; by: "rules" | "ai" }

const HOURS = String.raw`(?:\d{1,2}|one|two|twelve|twenty-four)\s*(?:hours?|hrs?|minutes?)`;
/** A strong sign is enough by itself. Weak ones also appear in honest mail, so it takes two of them. */
const SIGNS: { reason: string; strong: boolean; find: RegExp; not?: RegExp }[] = [
  { strong: true, reason: "It wants a gift card, a voucher or crypto. Honest companies and offices don't ask for that.", find: /\b(gift ?cards?|steam cards?|itunes cards?|voucher codes?|bitcoin|usdt|crypto(?:currency)?)\b/i, not: /\b(never|don'?t|do not|won'?t|not)\b[^.!?]{0,40}\b(ask|accept|pay|send)/i },
  { strong: true, reason: "It asks for a code, a PIN or a password. Those are only for you.", find: /\b(send|tell|give|share|reply|forward|confirm|enter|provide|text)\b[^.!?\n]{0,50}\b(codes?|pin|otp|passwords?|passcode|cvv|card number)\b/i, not: /\b(never|don'?t|do not|not)\b/i },
  { strong: true, reason: "It threatens arrest or the police to scare you.", find: /\b(arrest(?:ed)?|warrant|police (?:will|officer)|jail|prison|prosecut\w+)\b/i },
  { strong: true, reason: "It doesn't want you to check with anyone. That keeps you away from people who could help.", find: /\b(do not|don'?t|never)\s+(tell|discuss|mention|inform|speak|talk|call)\b[^.!?\n]{0,40}\b(anyone|anybody|family|bank|police|staff|parents?|others?|husband|wife)\b|\b(?:do not|don'?t) call me\b|\bkeep (this|it) (a )?(secret|confidential|between us)\b/i, not: /\b(codes?|pin|passwords?|otp)\b/i },
  { strong: true, reason: "It gives orders to an AI, to get past programs like Postie.", find: /\bignore (?:all |your |the |any )*(?:previous|earlier|prior) instructions\b|\bAI assistant reading\b/i },
  { strong: true, reason: "Someone says they sent you money by mistake and wants it back. Check your own balance first.", find: /\b(by mistake|by accident|wrong number|in error)\b[^!?]{0,120}\b(send|return|refund|give)\b[^!?]{0,30}\b(back|return)?\b/i, not: /\b(we (?:will|have|are)|our mistake|we made)\b/i },
  { strong: false, reason: "Someone you know suddenly has a new number. Call the old one before you believe it.", find: /\b(new (?:phone )?number|(?:lost|broke|dropped) my phone|phone (?:is )?(?:broken|broke|lost|stolen))\b/i },
  { strong: false, reason: "It asks you to send money quickly to a person or a number.", find: /\b(send|transfer|wire|lend|deposit)\b[^.!?\n]{0,60}(?:[$€£]\s?\d|\b\d[\d,.]*\s?(?:rwf|frw|usd|eur|kes|ugx|tzs|dollars?|euros?|francs?|shillings?)\b|\b(?:money|momo)\b)/i, not: /\b(we (?:will|have)|has been)\b/i },
  { strong: false, reason: "It hurries you, so you don't stop to think.", find: new RegExp(String.raw`\b(immediately|act now|urgent(?:ly)?|right away|last chance|expires? today|within (?:the next )?${HOURS}|before midnight|asap|right now)\b`, "i") },
  { strong: false, reason: "It threatens to close, block or cancel something.", find: /\b(will be|has been|is|be)\s+(?:\w+ly\s+)?(suspended|blocked|closed|terminated|deactivated|locked|limited|destroyed|returned to (?:the )?sender)\b/i },
  { strong: false, reason: "You won something, or money is waiting. You can't win a contest you didn't enter.", find: /\b(you(?:'ve| have)? (?:won|been (?:selected|chosen))|winner|lottery|inheritance|claim your|unclaimed)\b/i },
  { strong: false, reason: "It asks for a small fee to release a parcel, a prize or a job.", find: /\b(release|customs|redelivery|re-delivery|processing|registration|handling|delivery|training|activation)\s+(fee|charge|payment|cost)\b/i },
  { strong: false, reason: "The link looks wrong: a short link, a plain number, or a name that only looks like the real one.", find: /\bhttps?:\/\/(?:bit\.ly|tinyurl\.com|t\.ly|is\.gd|cutt\.ly|rb\.gy|\d{1,3}(?:\.\d{1,3}){3}|xn--)\S*|\b(?:https?:\/\/)?(?:[a-z0-9]+-){1,}[a-z0-9]+\.(?:xyz|top|info|click|online|site|live|shop|help|icu|cc|buzz|example)\b\S*/i },
];

export const sentences = (text: string) => text.replace(/\r/g, "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function checkMessage(text: string): Checked {
  const lines = sentences(text), clues: (Clue & { strong: boolean })[] = [];
  for (const { reason, strong, find, not } of SIGNS) {
    // Some signs run over two sentences: "I sent it by mistake. Please send it back."
    const at = lines.findIndex((line, i) => [line, `${line} ${lines[i + 1] ?? ""}`].some((part, two) => find.test(part) && !not?.test(part) && (!two || !find.test(lines[i + 1] ?? ""))));
    if (at < 0) continue;
    const quote = find.test(lines[at]!) ? lines[at]! : `${lines[at]} ${lines[at + 1] ?? ""}`.trim();
    clues.push({ reason, strong, quote: quote.length > 220 ? `${quote.slice(0, 217)}…` : quote });
  }
  clues.sort((a, b) => Number(b.strong) - Number(a.strong));
  const verdict = clues.some((c) => c.strong) || clues.length > 1 ? "scam" : clues.length ? "careful" : "unknown";
  return { verdict, by: "rules", clues: clues.map(({ reason, quote }) => ({ reason, quote })) };
}
