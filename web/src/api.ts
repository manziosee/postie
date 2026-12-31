import type { CaseState, Category, Facts, Mode, Repeat, Role } from "../../server/src/types.ts";

export type { CaseState, Category, Facts, Mode, Role };

export interface CaseCard {
  id: string; title: string; sender: string; reference: string | null; state: CaseState;
  respondBy: string | null; action: string | null; replyExpectedBy: string | null; solvedOn: string | null;
  letters: number; hasDraft: boolean; mismatch: boolean;
}
export interface Overview {
  today: string; mode: Mode; account: { name: string; email: string; role: Role } | null; avatar: string | null; briefing: string; skipped: number; ownLetters: number; lastReview: string | null; cases: CaseCard[];
  agenda: Coming[];
  tray: { id: string; sender: string; hint: string }[];
  events: { case_id: string | null; on_date: string; text: string }[];
}
export interface Letter {
  id: string; direction: "in" | "out"; date: string; title: string; explanation: string; body: string;
  facts: Facts | null; source: string; pages: number; suggestedCase: { id: string; title: string } | null;
}
export interface Round { kind: "automation" | "manual" | "simulated"; time: string | null; checked: number; collected: number; followUps: number; note: string | null }
export interface Diary {
  today: string; mode: Mode; wakings: (Round & { date: string })[];
  days: { date: string; rounds: Round[]; events: { caseId: string | null; text: string }[] }[];
}
export interface ListedLetter {
  id: string; caseId: string; caseTitle: string; sender: string; direction: "in" | "out"; date: string; title: string; summary: string; body: string; state: CaseState;
}
export interface Draft { id: string; kind: "dispute" | "follow_up" | "reply"; body: string; reason: string }
export interface Conflict {
  id: string; label: string; earlier_letter: string; earlier_quote: string; earlier_value: string;
  later_letter: string; later_quote: string; later_value: string; settled_by: string | null;
}
export interface Detail { today: string; case: CaseCard; letters: Letter[]; draft: Draft | null; conflicts: Conflict[] }
export interface Status {
  connectors: { provider: string; status: string }[]; brain: "claude" | "gemini" | "groq" | null; canRead: boolean; pages: number; pdf: boolean; canSpeak: boolean; keysHere: number; open: boolean;
}
export interface Planned { date: string; time: string | null; what: string; sender: string; caseId: string; kind: "due" | "reply" | "event"; place?: string | null; repeats?: Repeat | null }
export interface Coming { date: string; time: string | null; what: string; place: string | null; sender: string; caseId: string; repeats: Repeat | null }
export interface Dash {
  today: string; weeks: { from: string; received: number; sent: number }[]; categories: { category: Category; count: number }[]; plan: Planned[];
  matters: { caseId: string; title: string; sender: string; why: string; category: Category }[];
  saved: { questioned: { currency: string; value: number }[]; lateReplies: number; scams: number; explained: number; solved: number };
  mail: { read: number; setAside: number; waiting: number };
}
export interface MailState {
  available: boolean; instant: boolean; address: string | null; links: { email: string; code: string; verified: boolean; gmailCode: string | null }[]; most: number; reminders: string | null;
  read: number; setAside: number; waiting: number; items: { date: string; sender: string; subject: string; status: string; reason: string | null; caseId: string | null }[];
}
export type JobStage = "applied" | "interview" | "offer" | "rejected";
export interface MoneyLine { caseId: string; title: string; sender: string; value: number; currency: string; date: string | null }
export interface Notice { id: string; kind: "late" | "due" | "clash" | "down" | "up" | "job" | "today" | "renewal" | "letter"; title: string; text: string; href: string; date: string; read: boolean }
export interface Yarn { letters: number; bills: number; meetings: number; trips: number; jobs: number; solved: number; scams: number }
type Sum = { currency: string; value: number }[];
export interface Insights {
  today: string; jobs: { caseId: string; company: string; title: string; stage: JobStage; date: string; next: string | null; by: string | null }[];
  services: { name: string; ok: boolean; since: string; caseId: string; source: string; note: string }[];
  money: { owe: MoneyLine[]; back: MoneyLine[]; paid: MoneyLine[]; renewals: { caseId: string; what: string; sender: string; date: string; value: number | null; currency: string | null }[]; totals: { owe: Sum; back: Sum; paid: Sum } };
  clashes: { date: string; text: string; cases: string[] }[]; notices: Notice[]; sweater: Yarn;
}
export interface Show { date: string; parts: { kind: string; text: string }[]; seconds: number }
export interface Checked { verdict: "scam" | "careful" | "unknown"; clues: { reason: string; quote: string }[]; by: "rules" | "ai" }
export interface Call { with: string; lines: { who: "clerk" | "you"; text: string }[]; over: boolean; goals: { id: string; label: string; done: boolean }[]; tips: string[]; say: string }
export interface Help {
  ignore: { items: { what: string; date: string | null; quote: string }[]; by: string | null } | null;
  bring: { date: string | null; going: boolean; items: { id: string; item: string; quote: string; done: boolean }[] } | null;
  plan: { owed: number; currency: string; quote: string; first: string; clash: { earlier: string; later: string } | null } | null;
  contract: boolean;
}
export interface ContractCheck { clues: { id: string; title: string; means: string; ask: string; quote: string }[]; missing: string[]; by: "rules" | "ai" }
export interface Morning { date: string; time: string; checked: number; followUps: number }
export interface Awake { today: string; time: string; zone: string; last: Morning | null; mornings: Morning[]; next: { date: string; time: string } }
export interface Carol { title: string; verses: string[][] }
export interface Weekly { from: string; to: string; greeting: string; text: string[]; closing: string; sunday: boolean }
export interface Replies { to: string | null; subject: string; why: string | null; options: { id: string; label: string; body: string; answerWanted: boolean; ends: boolean }[] }
export interface TelegramState { available: boolean; linked: boolean; link: string | null; chat: string | null }
export interface Step { kind: "wake" | "mail" | "case" | "letter" | "sleep"; text: string; caseId: string | null; tone?: "good" | "late" }
export interface RoundTold { date: string; simulated: boolean; steps: Step[] }
export interface Remembered { caseId: string; title: string; sender: string; date: string; state: CaseState; note: string; warning: boolean }
export interface SharedCase { today: string; case: CaseCard; draft: string | null; letters: { direction: "in" | "out"; date: string; title: string; text: string }[] }
/** One turn of the conversation. The state goes back with the next message. */
export interface Said { say: string; cards: { title: string; text: string; href: string }[]; state: { at: string | null; queue: string[]; ask: "read" | "full" | null }; chips: string[]; open?: string }
export interface Answer { mode: "answer" | "search"; answer: string; sources: { caseId: string; title: string; date: string; quote: string }[] }

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("Postie can't be reached. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}

export const get = <T>(path: string) => request<T>(path);
export const send = <T = unknown>(path: string, body: unknown = {}, method = "POST") =>
  request<T>(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
export const upload = (files: File[]) => {
  const form = new FormData();
  for (const file of files) form.append("letter", file);
  form.append("consent", "yes"); // the demo asks first, in Consent.tsx
  return request<{ caseId: string; letterId: string }>("/api/letters", { method: "POST", body: form });
};
export const transcribe = (audio: Blob) =>
  request<{ text: string }>("/api/transcribe", { method: "POST", headers: { "content-type": audio.type || "audio/webm" }, body: audio });

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const niceDate = (iso: string) => at(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
export const fullDate = (iso: string) => at(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const daysBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 86_400_000);
export const cash = (value: number, currency: string) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: value % 1 ? 2 : 0 }).format(value); } catch { return `${value} ${currency}`; } };
export const sums = (list: { currency: string; value: number }[]) => list.map((x) => cash(x.value, x.currency)).join(" + ");
/** Gmail's own window, already filled in. The reader presses Send there. */
export const gmail = (to: string, subject: string, body: string) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const later = (iso: string, days: number) => new Date(at(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10);
export const part = (iso: string, o: Intl.DateTimeFormatOptions) => at(iso).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const REPEATS: Record<Repeat, string> = { daily: "every day", weekdays: "every weekday", weekly: "every week", fortnightly: "every two weeks", monthly: "every month" };
/** One line for each meeting: a repeating one shows its next day only. */
export const nextOnes = (list: Coming[]) => { const seen = new Set<string>(); return list.filter((e) => { const k = `${e.caseId}${e.what}${e.time}`; return !e.repeats || (!seen.has(k) && Boolean(seen.add(k))); }); };
