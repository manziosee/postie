import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import * as box from "../connectors/box.ts";
import { isConnected } from "../connectors/gateway.ts";
import * as pinecone from "../connectors/pinecone.ts";
import { doubtDates } from "../calendar.ts";
import { quoteIsInLetter } from "../logic.ts";
import type { PostOffice } from "../postoffice.ts";
import type { CalendarEvent, DraftRow, LetterRow } from "../types.ts";
import { LANGUAGES, SAMPLE_TRANSLATIONS, type Language } from "../translations.ts";
import { answer, readLetter, readText, translate, writeDraft, type Page } from "./letters.ts";
import { modelReady } from "./model.ts";

const EXTENSIONS: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Trusts the bytes, not the file name or the browser's label. */
export function sniff(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export const mailboxDir = (mailboxId: string) => path.join(config.dataDir, "files", mailboxId);
export const filePath = (letter: Pick<LetterRow, "id" | "mailbox_id" | "mime">, page = 1) =>
  path.join(mailboxDir(letter.mailbox_id), `${letter.id}${page > 1 ? `-${page}` : ""}.${EXTENSIONS[letter.mime ?? ""] ?? "bin"}`);

const attempt = async (what: string, work: () => Promise<unknown>) => {
  try {
    await work();
  } catch (error) {
    console.error(`${what} failed:`, error instanceof Error ? error.message : error);
  }
};

/** Reads a real letter, files it, and tidies up around it. */
export async function takeIn(office: PostOffice, mailboxId: string, pages: Page[], fileName: string, externalId?: string) {
  const extraction = await readLetter(pages, office.role(mailboxId));
  const result = office.receive(mailboxId, extraction, { source: "claude", fileName, mime: pages[0]!.mime, externalId });
  const letter = office.letter(mailboxId, result.letterId);
  await fs.mkdir(mailboxDir(mailboxId), { recursive: true });
  for (const [i, page] of pages.entries()) {
    await fs.writeFile(filePath({ ...letter, mime: page.mime }, i + 1), page.bytes);
    if (i) office.addPage(letter.id, i + 1, page.mime);
  }

  const draft = office.pendingDraft(result.caseId);
  if (draft) await improveDraft(office, draft);

  // Visitors' uploads in demo mode never leave this machine except to be read.
  if (config.mode === "personal") {
    const row = office.caseRow(result.caseId);
    if (await isConnected("box")) {
      await attempt("Box archive", async () => {
        for (const [i, page] of pages.entries()) {
          await box.archive(`${row.sender} - ${row.title}`, `${letter.letter_date} ${letter.id.slice(0, 8)} ${i ? `page ${i + 1} ` : ""}${fileName}`, page.bytes, page.mime);
        }
      });
    }
    if (!row.is_scam && (await isConnected("pinecone"))) {
      await attempt("Pinecone index", () => pinecone.remember(mailboxId, letter.id, `${letter.title}\n${letter.explanation}\n${letter.body}`));
    }
  }
  return result;
}

const JUST_GO = /^(attend|join|add|save|put|mark|note|show up|turn up|be |go |arrive|come|check in|prepare to attend|plan to attend)\b/i;

/** Reads an email or a pasted message. Newsletters and adverts come back without a case. */
export async function takeInText(office: PostOffice, mailboxId: string, text: string, meta: { externalId?: string; skipNews?: boolean; invite?: CalendarEvent[]; from?: string } = {}) {
  const facts = await readText(text, office.today(mailboxId), office.role(mailboxId));
  // Quotes are checked against what really arrived, not against the model's own copy of it.
  const extraction = { ...facts, transcript: text, events: meta.invite?.length ? meta.invite : doubtDates(text, facts.events ?? []), about: facts.about && { ...facts.about, from: meta.from } };
  // Turning up is on the agenda already. It isn't a problem that needs someone.
  if (extraction.events.length && !facts.deadlines.some((d) => d.who === "user") && JUST_GO.test(facts.next_step ?? "")) extraction.next_step = null;
  // Something that is broken or running out always needs a look, even if the message asks for nothing.
  if (facts.about?.state === "problem" && facts.about.name) {
    extraction.next_step ??= `Check ${facts.about.name}`;
    if (!facts.matters?.yes) extraction.matters = { yes: true, why: "Something you use has a problem" };
  }
  if (meta.skipNews && facts.category === "news" && (facts.about?.state ?? "none") === "none" && !facts.scam.likely && !meta.invite?.length) return { setAside: true as const, title: facts.title };
  const result = office.receive(mailboxId, extraction, { source: "claude", externalId: meta.externalId });
  const row = office.caseRow(result.caseId), letter = office.letter(mailboxId, result.letterId);
  if (config.mode === "personal" && !row.is_scam && (await isConnected("pinecone"))) {
    await attempt("Pinecone index", () => pinecone.remember(mailboxId, letter.id, `${letter.title}\n${letter.explanation}\n${letter.body}`));
  }
  return { setAside: false as const, ...result };
}

/** "Have I seen this before?": the same sender in other cases, then letters that mean something similar. */
export async function seenBefore(office: PostOffice, mailboxId: string, caseId: string) {
  const known = office.knownSender(mailboxId, caseId), row = office.ownCase(mailboxId, caseId);
  if (config.mode !== "personal" || row.is_scam || known.length >= 3 || !(await isConnected("pinecone"))) return known;
  const latest = office.lettersOf(caseId).findLast((l) => l.direction === "in");
  if (latest) await attempt("Pinecone memory", async () => {
    for (const { id, score } of await pinecone.similar(mailboxId, `${latest.title}\n${latest.explanation}`)) {
      const letter = office.searchable(mailboxId).find((l) => l.id === id);
      if (score < 0.84 || !letter || letter.case_id === caseId || known.some((k) => k.caseId === letter.case_id) || known.length >= 3) continue;
      known.push(office.memory(office.caseRow(letter.case_id), office.today(mailboxId)));
    }
  });
  return known;
}

/** The explanation in the reader's own language, translated once and then remembered. */
export async function explainIn(office: PostOffice, letter: LetterRow, language: Language) {
  const saved = office.translation(letter.id, language);
  if (saved) return saved;
  const next = letter.facts ? (JSON.parse(letter.facts) as { next_step: string | null }).next_step : null;
  const known = letter.source === "sample" && SAMPLE_TRANSLATIONS[letter.explanation];
  if (known) return { explanation: known[language], next_step: next && (SAMPLE_TRANSLATIONS[next]?.[language] ?? null) };
  const fresh = await translate(LANGUAGES[language], letter.explanation, next);
  office.saveTranslation(letter.id, language, fresh);
  return fresh;
}

/** Replaces the plain draft with a better one. Keeps the plain one if anything goes wrong. */
export async function improveDraft(office: PostOffice, draft: DraftRow) {
  const letters = office.lettersOf(draft.case_id);
  if (letters.every((l) => l.source === "sample") || !(await modelReady())) return;
  await attempt("Draft", async () => {
    const body = await writeDraft(letters, `${draft.reason} The current plain draft is:\n${draft.body}`);
    const latest = office.pendingDraft(draft.case_id);
    if (latest?.id === draft.id && latest.body === draft.body) {
      office.db.run("UPDATE drafts SET body = ? WHERE id = ?", body, draft.id);
    }
  });
}

export async function ask(office: PostOffice, mailboxId: string, question: string, talk?: string) {
  const all = office.searchable(mailboxId);
  if (!(await modelReady())) return { mode: "search" as const, ...search(question, all) };

  let letters = all;
  if (config.mode === "personal" && all.length > 8 && (await isConnected("pinecone"))) {
    await attempt("Pinecone search", async () => {
      const ids = await pinecone.recall(mailboxId, question);
      const found = ids.flatMap((id) => all.find((l) => l.id === id) ?? []);
      if (found.length) letters = found;
    });
  }
  const result = await answer(question, letters, office.today(mailboxId), talk);
  const sources = result.sources.flatMap((s) => {
    const letter = letters.find((l) => l.id === s.letter_id);
    return letter && quoteIsInLetter(s.quote, letter.body) ? [source(letter, s.quote)] : [];
  });
  return { mode: "answer" as const, answer: result.answer, sources };
}

const source = (letter: LetterRow, quote: string) => ({ caseId: letter.case_id, letterId: letter.id, title: letter.title, date: letter.letter_date, quote });

const COMMON = new Set("a about an and are as at be by can did do does for from has have how i in is it me my of on or our say said tell that the their them they this to was we what when where which who why will with you your".split(" "));

const hasWord = (text: string, start: string) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).some((w) => w.startsWith(start));

/** Word search, used when no model is connected. It finds sentences; it does not answer. */
export function search(question: string, letters: LetterRow[]) {
  const words = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter((w) => w.length > 2 && !COMMON.has(w))
    .map((w) => w.slice(0, Math.max(4, Math.ceil(w.length * 0.6)))); // "decide" also finds "decision"
  const scored = letters.flatMap((letter) => {
    const heading = `${letter.title} ${letter.body.split("\n")[0]}`.toLowerCase();
    const context = words.filter((w) => hasWord(heading, w)).length;
    return letter.body.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.length > 20).map((sentence) => {
      // A word the title already covers says less about this particular line.
      const hits = words.filter((w) => hasWord(sentence.toLowerCase(), w)).reduce((sum, w) => sum + (hasWord(heading, w) ? 1 : 2), 0);
      return { letter, sentence, score: hits + context };
    });
  });
  const ranked = scored.sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  const best = ranked.filter((s) => s.score > 0 && s.score >= top - 1).slice(0, 3);
  return {
    answer: best.length ? "These lines in your letters look closest." : "I could not find that in your letters.",
    sources: best.map((b) => source(b.letter, b.sentence)),
  };
}

/** Brings in anything new from the Box inbox folder. */
export async function collectFromBox(office: PostOffice, mailboxId: string) {
  if (!(await isConnected("box")) || !(await modelReady())) return 0;
  let count = 0;
  for (const item of await box.listFolder(await box.inboxFolder())) {
    const externalId = `box:${item.id}`;
    if (item.type !== "file" || office.hasExternal(mailboxId, externalId)) continue;
    await attempt(`Letter ${item.id} from Box`, async () => {
      const bytes = await box.download(item.id);
      const mime = sniff(bytes);
      if (!mime || bytes.length > config.maxUploadBytes) return;
      await takeIn(office, mailboxId, [{ bytes, mime }], item.name, externalId);
      count++;
    });
  }
  return count;
}
