import { config } from "../config.ts";
import { call } from "./gateway.ts";

/** Splits at sentence ends so each request stays inside the text-to-speech size limit. */
export function chunk(text: string, max = 1800): string[] {
  const parts: string[] = [];
  let current = "";
  for (const sentence of text.match(/[^.!?\n]+[.!?\n]*\s*/g) ?? [text]) {
    for (let i = 0; i < sentence.length; i += max) {
      const piece = sentence.slice(i, i + max);
      if (current.length + piece.length > max) {
        parts.push(current);
        current = "";
      }
      current += piece;
    }
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

export async function speak(text: string): Promise<Buffer> {
  const audio: Buffer[] = [];
  for (const part of chunk(text)) {
    const response = await call("deepgram", "/v1/speak?model=aura-2-thalia-en&encoding=mp3", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: part }),
    });
    audio.push(Buffer.from(await response.arrayBuffer()));
  }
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
