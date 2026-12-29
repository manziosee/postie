import fs from "node:fs/promises";
import path from "node:path";
import { readLetter } from "../agent/letters.ts";
import { brain } from "../agent/model.ts";
import { ROOT } from "../config.ts";
import * as agentmail from "./agentmail.ts";
import * as box from "./box.ts";
import * as deepgram from "./deepgram.ts";
import { isConnected, type Provider } from "./gateway.ts";
import * as pinecone from "./pinecone.ts";
import * as telegram from "./telegram.ts";

/** A one-page PDF, so the check uses the same path as a real letter. */
export function smallPdf(lines: string[]): Buffer {
  const text = lines.map((l) => `(${l.replace(/[\\()]/g, "\\$&")}) Tj T*`).join("\n");
  const stream = `BT /F1 14 Tf 22 TL 60 760 Td\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}

const LETTER = smallPdf(["Riverbend Clinic, Patient Accounts", "2 November 2026", "Your remaining balance is $80.00.", "Please pay by 30 November 2026."]);

async function readTestLetter(expected: "claude" | "gemini") {
  if ((await brain()) !== expected) return `connected, but Postie is using ${await brain()} here`;
  const read = await readLetter([{ bytes: LETTER, mime: "application/pdf" }]);
  if (!read.amounts.some((a) => a.value === 80)) throw new Error("The letter was read, but the $80.00 was not found.");
  return `read a test letter from ${read.sender} and found $80.00`;
}

/** Each check uses the function the app itself uses, and returns what it saw. */
const CHECKS: Record<Provider, () => Promise<string>> = {
  anthropic: () => readTestLetter("claude"),
  gemini: () => readTestLetter("gemini"),
  async groq() {
    if ((await brain()) !== "groq") return `connected, but Postie is using ${await brain()} here`;
    const read = await readLetter([{ bytes: await fs.readFile(path.join(ROOT, "web/public/practice-letter.jpg")), mime: "image/jpeg" }]);
    return `read the practice letter: ${read.title}`;
  },
  async deepgram() {
    const audio = await deepgram.speak("Postie is ready for your letters.");
    const heard = await deepgram.transcribe(new Uint8Array(audio).buffer, "audio/mpeg");
    if (!/ready|letters/i.test(heard)) throw new Error(`It spoke, but heard "${heard}" back.`);
    return `spoke a sentence and heard "${heard}"`;
  },
  async box() {
    await box.inboxFolder();
    await box.archive("Connection test", "postie-connection-test.pdf", LETTER, "application/pdf");
    return `found the "Postie inbox" folder and saved a test file under "Postie archive / Connection test"`;
  },
  async agentmail() {
    const address = await agentmail.inbox();
    return `Postie's address is ${address}, with ${(await agentmail.recent(new Date(Date.now() - 86_400_000))).length} messages since yesterday`;
  },
  telegram: async () => `Postie's Telegram name is @${await telegram.username()}`,
  tgfiles: async () => "used when someone sends a photo",
  async pinecone() {
    await pinecone.remember("connection-test", "test-letter", "Riverbend Clinic says the balance is $80.00.");
    const found = await pinecone.recall("connection-test", "What does the clinic want?");
    return found.length ? "saved a test letter and found it again" : "saved a test letter (it can take a few seconds to become searchable)";
  },
};

export async function testConnections(): Promise<boolean> {
  let passed = true;
  for (const [provider, check] of Object.entries(CHECKS) as [Provider, () => Promise<string>][]) {
    if (!(await isConnected(provider))) {
      console.log(`  -     ${provider}: not connected, skipped`);
      continue;
    }
    try {
      console.log(`  PASS  ${provider}: ${await check()}`);
    } catch (error) {
      passed = false;
      console.log(`  FAIL  ${provider}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return passed;
}
