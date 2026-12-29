import type { CaseState, Facts } from "../../server/src/types.ts";

export type { CaseState, Facts };

export interface CaseCard {
  id: string; title: string; sender: string; reference: string | null; state: CaseState;
  respondBy: string | null; action: string | null; replyExpectedBy: string | null; solvedOn: string | null;
  letters: number; hasDraft: boolean; mismatch: boolean;
}
export interface Overview {
  today: string; mode: "demo" | "personal"; briefing: string; skipped: number; ownLetters: number; lastReview: string | null; cases: CaseCard[];
  tray: { id: string; sender: string; hint: string }[];
  events: { case_id: string | null; on_date: string; text: string }[];
}
export interface Letter {
  id: string; direction: "in" | "out"; date: string; title: string; explanation: string; body: string;
  facts: Facts | null; source: string; pages: number; suggestedCase: { id: string; title: string } | null;
}
export interface Round { kind: "automation" | "manual" | "simulated"; time: string | null; checked: number; collected: number; followUps: number; note: string | null }
export interface Diary {
  today: string; mode: "demo" | "personal"; wakings: (Round & { date: string })[];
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
  connectors: { provider: string; status: string }[]; brain: "claude" | "gemini" | "groq" | null; canRead: boolean; pages: number; pdf: boolean; canSpeak: boolean; keysHere: number;
}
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
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
