import { isAutomatic } from "./logic.ts";
import { sentences } from "./scam.ts";
import type { Facts } from "./types.ts";

/**
 * What a letter threatens, and what it asks for. The model names both when it reads a letter. These rules find them in
 * older letters too. Everything shown carries its sentence from the letter.
 */

export interface Consequence { what: string; date: string | null; quote: string }
export interface Needed { id: string; item: string; quote: string }

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 80);
const overlaps = (a: string, b: string) => { const [x, y] = [key(a), key(b)]; return x.includes(y) || y.includes(x); };

const IF_NOT = /\b(if\b[^.]*\b(not|don'?t|doesn'?t|fail|no|late|later|after)\b|otherwise\b|failure to\b|without (?:them|it|this|these)\b|after that (?:day|date)\b)/i;
const HAPPENS = /\b(will|may|can|cannot|can'?t|must|ends?|loses?|added|charged?)\b/i;
const HARMLESS = /\b(ignore|disregard)\b|\b(?:did not|didn'?t) (?:request|ask|make|sign)|\bif you (?:have|need|want)\b[^.]*\b(question|help)|\bno (?:action|further)\b/i;
const MEANS: [RegExp, string][] = [
  [/\b(court|legal|lawyer|solicitor|debt collect\w*|collection agency|bailiff)\b/i, "They may take it to a court or a debt collector."],
  [/\b(evict\w*|leave the (?:flat|house|property|premises))\b/i, "You could lose your home. Get help with this one today."],
  [/\b(disconnect\w*|cut off|suspend\w*|switched off|block\w*|deactivat\w*)\b/i, "They may stop the service."],
  [/\b(apply|start) again\b|\bnew application\b/i, "You may have to apply again from the start."],
  [/\b(clos\w+|cancel\w*|terminat\w*|expire\w*|withdraw\w*|offer ends?)\b/i, "They may close or cancel it."],
  [/\b(fee|charges?|charged|penalty|interest|fine)\b/i, "It may cost you more."],
];

export function consequencesOf(facts: Facts, by: string | null): Consequence[] {
  const named = (facts.consequences ?? []).filter((c) => c.what && !facts.unverified.includes(c.quote)).map((c) => ({ what: c.what, date: c.date ?? by, quote: c.quote }));
  if (facts.scam.likely || isAutomatic(facts)) return named;
  const found = sentences(facts.transcript).filter((s) => s.length < 400 && IF_NOT.test(s) && HAPPENS.test(s) && !HARMLESS.test(s))
    .flatMap((quote) => { const means = MEANS.find(([find]) => find.test(quote)); return means ? [{ what: means[1], date: by, quote }] : []; });
  return [...named, ...found.filter((f) => !named.some((n) => overlaps(n.quote, f.quote)))].slice(0, 4);
}

const ASKS = /\b(bring|send|provide|submit|enclose|include|attach|show|carry|upload|missing|requires?|required|need(?:ed)?)\b|\bwith you\b/i;
const NOT_ASKED = /\b(?:don'?t|do not|no) need\b|\bnot (?:needed|required|necessary)\b|\b(?:do not|don'?t|never) (?:bring|send|show|share)\b|\bwe (?:have|'ve) (?:sent|attached|enclosed|included)\b/i;
const THINGS: [RegExp, string][] = [
  [/\bpassport[- ](?:sized? )?photo\w*|\brecent photo\w*/i, "A passport photo"],
  [/\bproof of (?:your )?(?:home )?address\b/i, "Proof of your address"],
  [/\bproof of (?:your )?income\b|\bpay ?slips?\b|\bsalary slips?\b/i, "Proof of your income"],
  [/\bphoto ID\b|\b(?:national |valid )?ID\b(?! ?(?:number|:))|\b[Ii]dentity card\b|\b[Ii]dentification\b/, "Your ID"],
  [/\bpassport\b(?![- ](?:sized? )?photo)/i, "Your passport"],
  [/\bbirth certificate\b/i, "Your birth certificate"],
  [/\bmarriage certificate\b/i, "Your marriage certificate"],
  [/(?<!such as (?:a )?)\bbank statements?\b/i, "A bank statement"],
  [/\bdriv(?:ing|er'?s) licen[cs]e\b/i, "Your driving licence"],
  [/\binsurance card\b/i, "Your insurance card"],
  [/\bbooking (?:number|reference|confirmation)\b/i, "Your booking number"],
  [/\bthis letter\b/i, "This letter"],
];

export function neededIn(facts: Facts): Needed[] {
  if (facts.scam.likely || isAutomatic(facts)) return [];
  const named = (facts.bring ?? []).filter((b) => b.item.trim() && !facts.unverified.includes(b.quote));
  // The model read the whole letter, so the rules only help when it was never asked.
  const list = facts.bring ? named : sentences(facts.transcript).filter((s) => ASKS.test(s) && !NOT_ASKED.test(s)).flatMap((quote) => THINGS.filter(([find]) => find.test(quote)).map(([, item]) => ({ item, quote })));
  const seen = new Set<string>();
  return list.flatMap(({ item, quote }) => { const id = key(item); return !id || seen.has(id) ? [] : (seen.add(id), [{ id, item, quote }]); }).slice(0, 12);
}

/** How many small payments make the whole. Counted in the smallest coin, so nothing is lost to rounding. */
export function instalments(owed: number, monthly: number, currency: string) {
  let digits = 2;
  try { digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { /* an unknown currency */ }
  const unit = 10 ** digits, whole = Math.round(owed * unit), each = Math.round(monthly * unit);
  if (!(each > 0) || !Number.isFinite(each)) return null;
  const full = Math.floor(whole / each), rest = whole - full * each;
  return { full, each: each / unit, last: rest / unit, months: full + (rest ? 1 : 0) };
}
