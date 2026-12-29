import { addDays, isDate } from "./dates.ts";
import type { CalendarEvent, Facts, Repeat } from "./types.ts";

/** Calendar invites are read by code, not by the model, so a time or a time zone can't be misread. */

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const pad = (n: number) => String(n).padStart(2, "0");
const zone = () => process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What a clock in `tz` shows at this moment. */
function wall(at: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** "20270108T090000" in New York becomes the date and time on the reader's own clock. */
function moment(value: string, tzid: string | null, local = zone()): { date: string; time: string | null } | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!isDate(date)) return null;
  if (!m[4]) return { date, time: null };
  const as = Date.parse(`${date}T${m[4]}:${m[5]}:00Z`), plain = { date, time: `${m[4]}:${m[5]}` };
  if (m[6]) return wall(new Date(as), local);
  if (!tzid) return plain;
  try {
    const offset = (at: number) => { const w = wall(new Date(at), tzid); return Date.parse(`${w.date}T${w.time}:00Z`) - at; };
    return wall(new Date(as - offset(as - offset(as))), local); // twice, so a clock change that day is right
  } catch { return plain; } // a time zone name only Windows knows
}

const unescape = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();

export function readInvite(ics: string, local = zone()): CalendarEvent[] {
  const lines = ics.slice(0, 200_000).replace(/\r?\n[ \t]/g, "").split(/\r?\n/), out: CalendarEvent[] = [];
  const cancelled = lines.some((l) => /^METHOD:CANCEL/i.test(l));
  let now: Map<string, { value: string; params: string }> | null = null, nested = 0;
  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) { now = new Map(); nested = 0; continue; }
    if (!now) continue;
    if (/^BEGIN:/i.test(line)) { nested++; continue; } // a reminder inside the event
    if (/^END:VEVENT/i.test(line)) {
      const get = (k: string) => now!.get(k)?.value ?? "", tz = (k: string) => /TZID="?([^";:]+)/i.exec(now!.get(k)?.params ?? "")?.[1] ?? null;
      const at = moment(get("DTSTART"), tz("DTSTART"), local);
      if (at) {
        const rule = Object.fromEntries(get("RRULE").toUpperCase().split(";").map((x) => x.split("=") as [string, string])), every = Number(rule.INTERVAL ?? 1);
        const days = (rule.BYDAY ?? "").split(",").map((d) => DAYS.indexOf(d)).filter((d) => d >= 0);
        const repeats: Repeat | null = rule.FREQ === "DAILY" && every === 1 ? "daily" : rule.FREQ === "WEEKLY" && every === 1 ? "weekly" : rule.FREQ === "WEEKLY" && every === 2 ? "fortnightly" : rule.FREQ === "MONTHLY" && every === 1 && !rule.BYDAY ? "monthly" : null;
        out.push({ what: unescape(get("SUMMARY")).slice(0, 200) || "Meeting", ...at, place: unescape(get("LOCATION")).slice(0, 200) || null, repeats, ...(days.length && { days }), until: rule.UNTIL ? moment(rule.UNTIL, null, local)?.date ?? null : null,
          ...(Number(rule.COUNT) > 0 && { count: Number(rule.COUNT) }), uid: get("UID").slice(0, 300) || undefined, ...((cancelled || /CANCELLED/i.test(get("STATUS"))) && { cancelled: true }) });
      }
      now = null;
      continue;
    }
    if (/^END:/i.test(line)) { nested--; continue; }
    const m = /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/i.exec(line);
    if (m && !nested) now.set(m[1]!.toUpperCase(), { params: m[2]!, value: m[3]! });
  }
  return out.slice(0, 20);
}

const REPEATS: Record<Repeat, string> = { daily: "every day", weekdays: "every weekday", weekly: "every week", fortnightly: "every two weeks", monthly: "every month" };
/** The invite in words, so it can be read, searched and asked about like the rest of the letter. */
export const inviteText = (events: CalendarEvent[]) =>
  events.map((e) => `Calendar invite${e.cancelled ? " (cancelled)" : ""}: ${e.what}\nWhen: ${e.date}${e.time ? ` at ${e.time}` : ""}${e.repeats ? `, ${REPEATS[e.repeats]}` : ""}${e.place ? `\nWhere: ${e.place}` : ""}`).join("\n\n");

/** The days an event falls on, from one date to another. */
export function occurrences(e: CalendarEvent, from: string, to: string): string[] {
  if (!e.repeats) return e.date >= from && e.date <= to ? [e.date] : [];
  const out: string[] = [], last = e.until && e.until < to ? e.until : to, start = weekday(e.date), wanted = e.days?.length ? e.days : [start];
  let left = e.count ?? Infinity;
  for (let i = 0, d = e.date; d <= last && left > 0 && i < 1500; d = addDays(e.date, ++i)) {
    const day = weekday(d), week = Math.floor((i + ((start + 6) % 7)) / 7); // weeks begin on Monday
    const hit = e.repeats === "daily" ? !e.days?.length || wanted.includes(day) : e.repeats === "weekdays" ? day > 0 && day < 6 : e.repeats === "monthly" ? d.slice(8) === e.date.slice(8) : wanted.includes(day) && (e.repeats === "weekly" || week % 2 === 0);
    if (!hit) continue;
    left--;
    if (d >= from) out.push(d);
  }
  return out;
}

export interface Coming { date: string; time: string | null; what: string; place: string | null; sender: string; caseId: string; repeats: Repeat | null }
const plainName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Everything someone has to be at. A newer invite replaces the older one, and a cancelled one takes it away. */
export function agenda(letters: { facts: Facts; sender: string; caseId: string }[], from: string, to: string): Coming[] {
  const known = new Map<string, { e: CalendarEvent; sender: string; caseId: string }>(); // letters come oldest first
  for (const l of letters) for (const e of l.facts.events ?? []) known.set(e.uid ?? `${e.date} ${e.time} ${plainName(e.what)}`, { e, sender: l.sender, caseId: l.caseId });
  const seen = new Set<string>();
  return [...known.values()].reverse().filter(({ e }) => !e.cancelled).flatMap(({ e, sender, caseId }) =>
    occurrences(e, from, to).map((date) => ({ date, time: e.time, what: e.what, place: e.place, sender, caseId, repeats: e.repeats ?? null })))
    .filter((x) => { const k = `${x.date} ${x.time} ${plainName(x.what)}`; return !seen.has(k) && seen.add(k); })
    .sort((a, b) => `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`));
}
export const HORIZON = 60;


/** The model may miscount days. When a message names a weekday, and the date found is neither that weekday nor written in it, say so. */
export function doubtDates(text: string, events: CalendarEvent[]): CalendarEvent[] {
  const named = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].flatMap((d, i) => (new RegExp(`\\b${d}s?\\b`, "i").test(text) ? [i] : []));
  if (!named.length) return events;
  const numbers = new Set((text.replace(/^Date: .*$/m, "").match(/\d+/g) ?? []).map(Number));
  return events.map((e) => (e.repeats || named.includes(weekday(e.date)) || numbers.has(Number(e.date.slice(8))) || /\b(today|tonight|tomorrow)\b/i.test(text) ? e : { ...e, what: `${e.what} (check the date)` }));
}
