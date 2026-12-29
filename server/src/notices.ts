import type { Extraction } from "./types.ts";

/**
 * Notices that always look the same are read by our own code. It's instant, never misreads "up" as "down",
 * and leaves the reader's daily limit for real letters. Anything unusual returns null and goes to the reader.
 */
export function readNotice(from: string, subject: string, text: string, date: string): Extraction | null {
  const notice = (sender: string, name: string, ok: boolean, title: string, explanation: string, next: string): Extraction => ({
    sender, reference: null, letter_date: date, title: title.slice(0, 120), explanation, next_step: ok ? null : next, transcript: text,
    amounts: [], deadlines: [], scam: { likely: false, reasons: [] }, orders_to_ai: [], unreadable: [], category: "work", events: [],
    matters: { yes: !ok, why: ok ? "" : next }, about: { name, state: ok ? "ok" : "problem", from },
  });
  if (/@(.+\.)?uptimerobot\.com$/.test(from)) {
    const m = /monitor is (down|up):\s*(\S.*)$/i.exec(subject);
    if (!m) return null;
    const name = m[2]!.trim().slice(0, 100), ok = m[1]!.toLowerCase() === "up", cause = /root cause\s*:?\s*([^\n]{3,100})/i.exec(text)?.[1]?.trim();
    return notice("UptimeRobot", name, ok, `${name} is ${ok ? "up again" : "down"}`, ok ? `${name} is working again.` : `${name} is not answering.${cause ? ` The reason given is: ${cause}.` : ""} People can't use it until it's fixed.`, "Check why the service is down");
  }
  if (from === "notifications@github.com" || from === "noreply@github.com") {
    const m = /^\[([^\]]+)\] (?:PR )?run (failed|failure|succeeded|success|passed)[^:]*: (.+?)(?: \([0-9a-f]{6,40}\))?$/i.exec(subject.trim());
    if (!m) return null;
    const ok = !/^fail/i.test(m[2]!), repo = m[1]!, run = m[3]!;
    return notice("GitHub", `${repo} ${run}`, ok, `${repo}: ${run} ${ok ? "passed" : "failed"}`, ok ? `The automatic checks "${run}" passed in ${repo}.` : `The automatic checks "${run}" failed in ${repo}. New changes there may not be safe to publish yet.`, "Open the failed run on GitHub");
  }
  return null;
}
