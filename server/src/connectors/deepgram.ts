import { config } from "../config.ts";
import { call } from "./gateway.ts";

/** Splits at sentence ends. A piece grows to about `aim` letters, and never past `max`, the size limit for one request. */
export function chunk(text: string, max = 1800, aim = max): string[] {
  const parts: string[] = [];
  let current = "";
  for (const sentence of text.match(/[\s\S]+?(?:[.!?]+(?=\s|$)|\n|$)\s*/g) ?? [text]) {
    for (let i = 0; i < sentence.length; i += max) {
      const piece = sentence.slice(i, i + max);
      if (current && current.length + piece.length > aim) {
        parts.push(current);
        current = "";
      }
      current += piece;
    }
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Deepgram has no voice for Portuguese, Indonesian, Kinyarwanda or Swahili. */
export const VOICES = { en: "aura-2-thalia-en", fr: "aura-2-agathe-fr", es: "aura-2-celeste-es", clerk: "aura-2-arcas-en" } as const;

export async function speak(text: string, language: keyof typeof VOICES = "en"): Promise<Buffer> {
  // The wait grows with the length, so a few short pieces are spoken at the same time and joined in order.
  const parts = chunk(text, 1800, 180), audio: Buffer[] = [];
  const say = async (part: string) => Buffer.from(await (await call("deepgram", `/v1/speak?model=${VOICES[language]}&encoding=mp3`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: part }),
  })).arrayBuffer());
  let next = 0;
  const work = async () => { for (let i = next++; i < parts.length; i = next++) audio[i] = await say(parts[i]!).catch(() => say(parts[i]!)); };
  await Promise.all(Array.from({ length: 5 }, work));
  return Buffer.concat(audio);
}

export async function transcribe(audio: ArrayBuffer, mime: string): Promise<string> {
  const query = new URLSearchParams({ model: "nova-3", smart_format: "true", language: config.language });
  const response = await call("deepgram", `/v1/listen?${query}`, {
    method: "POST",
    headers: { "content-type": mime },
    body: audio,
  });
  const result = (await response.json()) as {
    results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
  };
  return result.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
}
