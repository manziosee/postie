import { sentences } from "./scam.ts";

/** "Check before I sign": sentences that surprise people later. Rules find them; the text is not kept. It never says a contract is safe. */

export interface Term { id: string; title: string; means: string; ask: string; quote: string }
export interface ContractCheck { clues: Term[]; missing: string[]; by: "rules" | "ai" }

const RULES: { id: string; title: string; means: string; ask: string; find: RegExp; not?: RegExp }[] = [
  { id: "renews", title: "It renews by itself", means: "If you forget to cancel, you are tied in and pay again.", ask: "Can you remind me before it renews, or can I turn renewal off?", find: /\b(?:automatically|auto-?)\s*(?:renew|extend)\w*|\b(?:renew|extend)\w*\s+(?:automatically|by itself)|\bautomatic renewal\b/i, not: /\b(?:not|never|won'?t)\b[^.]{0,30}\b(?:renew|extend)/i },
  { id: "exit", title: "Leaving early costs money", means: "You pay to get out, sometimes for every month that is left.", ask: "What exactly would I pay if I left after three months?", find: /\b(?:early termination|cancellation|termination|exit|break)\s+(?:fee|charge|penalty|cost)s?\b|\b(?:terminat|cancel|leav|end)\w*[^.]{0,90}\b(?:must pay|has to pay|will pay|penalty|remaining (?:months|balance|payments|rent|fees))\b/i, not: /\b(?:no|without|free of)\b[^.]{0,30}\b(?:fee|charge|penalty|cost)/i },
  { id: "locked", title: "You can't leave for some time", means: "There is a shortest time that you have to stay and pay.", ask: "What happens if I lose my job or have to move?", find: /\b(?:minimum|fixed|initial)\s+(?:term|period|commitment)\b/i, not: /\bno (?:minimum|fixed)/i },
  { id: "notice", title: "You have to say early that you are leaving", means: "Miss this date, and you may pay for longer. Put it in your calendar.", ask: "How do I give notice, and will you confirm it in writing?", find: /\b(?:\d+|one|two|three|six|thirty|sixty|ninety)\s*(?:\(\d+\)\s*)?(?:days?|weeks?|months?)['’]?\s*(?:prior |advance |written )*notice\b|\bnotice (?:period )?of (?:at least )?\w+ (?:days|weeks|months)\b/i },
  { id: "price", title: "They can change the price or the rules", means: "What you agree to today may not be what you pay later.", ask: "How much can the price go up, and can I leave if it does?", find: /\b(?:may|can|reserves? the right to|entitled to)\b[^.]{0,60}\b(?:change|increase|raise|adjust|amend|modify|vary)\b[^.]{0,60}\b(?:prices?|fees?|rent|rates?|terms|charges?|agreement|conditions)\b/i, not: /\b(?:may not|cannot|can'?t)\b/i },
  { id: "refund", title: "You don't get your money back", means: "What you pay stays with them, even if you never use it.", ask: "Is there any case in which I get this back?", find: /\bnon-?refundable\b|\b(?:no|not be|without|never) refund\w*/i },
  { id: "deduct", title: "They may take money by themselves", means: "Money can leave your account or your pay without asking you each time.", ask: "Will you tell me the amount before you take it?", find: /\b(?:authori[sz]e|agree|allow|consent)\w*\b[^.]{0,70}\b(?:deduct|debit|withdraw|charge)\b|\bdeduct(?:ed)?\b[^.]{0,40}\b(?:salary|wages|deposit|account)\b/i },
  { id: "late", title: "Paying late gets expensive", means: "A small delay adds a fee or interest.", ask: "How many days late can I be before this starts?", find: /\b(?:late (?:payment )?(?:fee|charge|penalty)|interest\b[^.]{0,40}(?:%|percent)|(?:%|percent)[^.]{0,30}\bper (?:day|week|month))/i, not: /\bno late (?:payment )?(?:fee|charge|penalty)/i },
  { id: "guarantee", title: "You may owe someone else's debt", means: "If the other person doesn't pay, they can ask you for all of it.", ask: "Can I sign without this part?", find: /\bpersonal(?:ly)? guarantee\w*|\bjointly and severally\b|\bguarantor\b/i },
  { id: "rights", title: "You give up a right", means: "You may not be able to go to court or complain about something.", ask: "Why do you need this, and can it be taken out?", find: /\bwaives?\b|\bbinding arbitration\b|\bclass action\b|\bgives? up (?:any|all|the|your) (?:right|claim)/i },
  { id: "compete", title: "It limits your next job", means: "After you leave, you may not work for some companies or customers.", ask: "Which companies, where, and for how long?", find: /\bnon-?compet\w*|\b(?:shall|will|may|must) not\b[^.]{0,80}\b(?:compet\w+|similar business|other employer)\b/i },
  { id: "alone", title: "They decide alone", means: "They can act without asking or telling you.", ask: "Will you tell me in writing before you do this?", find: /\bsole discretion\b|\bwithout (?:prior |any )?notice\b|\bat any time and for any reason\b/i },
  { id: "data", title: "They may share your details", means: "Other companies can get your name, number or habits.", ask: "Who gets my details, and can I say no?", find: /\b(?:share|sell|disclose|transfer)\b[^.]{0,60}\b(?:data|details|information)\b[^.]{0,60}\b(?:partners|third part\w+|affiliates|others)\b/i, not: /\b(?:not|never|won'?t)\b/i },
];
const HAS: [string, RegExp][] = [
  ["How you can leave", /\b(cancel|terminat|notice|withdraw)\w*/i],
  ["How long it lasts", /\b(term|period|months?|years?|until|expires?|ongoing|start date|end date)\b/i],
  ["What you pay in total", /[$€£]\s?\d|\b\d[\d,.]*\s?(?:rwf|frw|usd|eur|kes|ugx|tzs|dollars?|euros?|francs?|shillings?)\b/i],
];

export function checkContract(text: string): ContractCheck {
  const lines = sentences(text), clues: Term[] = [];
  for (const { find, not, ...term } of RULES) {
    const quote = lines.find((l) => find.test(l) && !not?.test(l));
    if (quote) clues.push({ ...term, quote: quote.length > 320 ? `${quote.slice(0, 317)}…` : quote });
  }
  return { clues, missing: HAS.filter(([, find]) => !find.test(text)).map(([name]) => name), by: "rules" };
}
