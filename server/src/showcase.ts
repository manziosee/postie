import { download, fileAll } from "./connectors/box.ts";
import { rememberAll, similar } from "./connectors/pinecone.ts";
import { emailSamples, samples } from "./samples.ts";

/**
 * Box and Pinecone at work in the public demo, with the invented sample letters only.
 * Nothing a visitor adds or types comes here: the questions are fixed, and the folder is apart from anyone's own archive.
 */

/** The letters keep one date, so the folder and the index don't fill up with a new copy every day. */
const DAY = "2026-12-28", SPACE = "invented-samples", FOLDER = "Postie demo letters";
const { scam: _scam, ...real } = samples;
const letters = Object.entries({ ...real, ...emailSamples }).map(([id, make]) => ({ id, ...make(DAY) }));

/** Asked in other words than the letters use, because finding those is what the search is for. */
export const QUESTIONS = {
  live: "How do I prove where I live?",
  trip: "When am I going away?",
  shop: "Is my online shop working?",
  hired: "Who wants to hire me?",
  mistake: "Which company got my numbers wrong and paid me back?",
} as const;
export type QuestionId = keyof typeof QUESTIONS;

const sentence = (body: string) => body.replace(/\s+/g, " ").trim();

interface Found { question: string; ms: number; matches: { title: string; sender: string; explanation: string; score: number }[] }
let indexed: Promise<void> | null = null;
const answers = new Map<QuestionId, { at: number; found: Promise<Found> }>();

const index = () => (indexed ??= rememberAll(SPACE, letters.map((l) => ({ id: l.id, text: `${l.title}\n${l.explanation}\n${l.transcript}` }))).catch((error: unknown) => { indexed = null; throw error; }));

async function look(id: QuestionId): Promise<Found> {
  await index();
  for (let tries = 0; ; tries++) {
    const start = performance.now(), hits = await similar(SPACE, QUESTIONS[id], 3), ms = Math.round(performance.now() - start);
    const matches = hits.flatMap(({ id: letter, score }) => { const l = letters.find((x) => x.id === letter); return l ? [{ title: l.title, sender: l.sender, explanation: sentence(l.explanation), score }] : []; });
    if (matches.length) return { question: QUESTIONS[id], ms, matches };
    if (tries === 4) throw new Error("Pinecone found nothing in the sample letters.");
    await new Promise((resolve) => setTimeout(resolve, 1_500)); // a new vector needs a moment before a search sees it
  }
}

/** One search for each question every ten minutes, however many people ask. */
export function findSample(id: QuestionId) {
  const known = answers.get(id);
  if (known && Date.now() - known.at < 600_000) return known.found;
  const found = look(id);
  answers.set(id, { at: Date.now(), found });
  found.catch(() => answers.delete(id));
  return found;
}

export interface Shelf { folder: string; cases: { name: string; files: { id: string; name: string; size: number; added: string }[] }[] }
let shelf: { at: number; list: Promise<Shelf> } | null = null;
const opened = new Map<string, Promise<string>>();

async function fill(): Promise<Shelf> {
  const cases = new Map<string, { name: string; text: string }[]>();
  for (const l of Object.values(real).map((make) => make(DAY))) {
    const name = `${l.sender} - ${l.title}`;
    cases.set(name, [...(cases.get(name) ?? []), { name: `${l.letter_date} ${l.title}.txt`, text: l.transcript }]);
  }
  return { folder: FOLDER, cases: await fileAll(FOLDER, [...cases].map(([name, files]) => ({ name, files }))) };
}

/** The real folder in Box, listed again every ten minutes. Letters that are missing are filed first. */
export function sampleShelf() {
  if (shelf && Date.now() - shelf.at < 600_000) return shelf.list;
  const list = fill();
  shelf = { at: Date.now(), list };
  list.catch(() => { shelf = null; });
  return list;
}

/** Only a file from that folder can be opened, whatever number is asked for. */
export async function sampleFile(id: string) {
  const { cases } = await sampleShelf();
  if (!cases.some((k) => k.files.some((f) => f.id === id))) return null;
  let text = opened.get(id);
  if (!text) { text = download(id).then((b) => b.toString("utf8")); opened.set(id, text); text.catch(() => opened.delete(id)); }
  return text;
}
