import { randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { call } from "./gateway.ts";

/**
 * Two custom connectors hold the bot's token, because Telegram puts it in the address:
 * "telegram" for https://api.telegram.org/bot{token} and "tgfiles" for https://api.telegram.org/file/bot{token}.
 */
interface File { file_id: string; file_size?: number }
export interface Update { update_id: number; message?: { chat: { id: number; type: string }; text?: string; caption?: string; photo?: File[]; document?: File } }

async function ask<T>(method: string, body: unknown = {}): Promise<T> {
  const answer = (await (await call("telegram", `/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, 20_000)).json()) as { ok: boolean; result: T; description?: string };
  if (!answer.ok) throw new Error(`Telegram: ${answer.description}`);
  return answer.result;
}

let name: string | null = null;
export const username = async () => (name ??= (await ask<{ username: string }>("getMe")).username);
export const send = (chatId: string, text: string) => ask("sendMessage", { chat_id: chatId, text: text.slice(0, 4000), link_preview_options: { is_disabled: true } });

export async function download(id: string, most: number): Promise<Buffer> {
  const { file_path, file_size = 0 } = await ask<{ file_path?: string; file_size?: number }>("getFile", { file_id: id });
  if (!file_path || file_size > most || !/^[\w./-]+$/.test(file_path) || file_path.includes("..")) throw new Error("This file can't be fetched.");
  const bytes = Buffer.from(await (await call("tgfiles", `/${file_path}`)).arrayBuffer());
  if (bytes.length > most) throw new Error("This file is too large.");
  return bytes;
}

const file = () => path.join(config.dataDir, "telegram-hook.json");
let secret: string | null = null;
/** Telegram repeats this secret with every call, which proves that the call is genuine. */
export async function hookSecret(): Promise<string | null> {
  if (secret || !config.publicUrl) return secret;
  const url = `${config.publicUrl}/webhook/telegram`, kept = await fs.readFile(file(), "utf8").then((t) => JSON.parse(t) as { url: string; secret: string }, () => null);
  if (kept?.url === url) return (secret = kept.secret);
  const fresh = randomBytes(24).toString("hex");
  await ask("setWebhook", { url, secret_token: fresh, allowed_updates: ["message"] });
  await fs.writeFile(file(), JSON.stringify({ url, secret: fresh }), { mode: 0o600 });
  return (secret = fresh);
}
export const genuine = (given: string | undefined, right: string) => given?.length === right.length && timingSafeEqual(Buffer.from(given), Buffer.from(right));
