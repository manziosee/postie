import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { call, connection } from "./gateway.ts";

/** Postie's own email address. Everyone's forwarded mail arrives in this one inbox. */
export interface Message {
  message_id: string; from: string; to?: string[]; cc?: string[]; subject?: string; text?: string; html?: string; timestamp: string; labels?: string[];
  headers?: Record<string, string>; attachments?: { attachment_id: string; size: number; filename?: string; content_type?: string; content_disposition?: string }[];
}

async function request<T>(at: string, body?: unknown): Promise<T> {
  const { baseUrl } = await connection("agentmail");
  const init = body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {};
  return (await (await call("agentmail", `${baseUrl?.endsWith("/v0") ? "" : "/v0"}${at}`, init, 20_000)).json()) as T;
}

let address: string | null = null;
export async function inbox(): Promise<string> {
  if (address) return address;
  if (config.inbox) return (address = config.inbox);
  // Never borrow another inbox of the owner's: its address may hold their name, and everyone who registers sees this one.
  const { inboxes = [] } = await request<{ inboxes?: { inbox_id: string; client_id?: string }[] }>("/inboxes");
  return (address = inboxes.find((i) => i.client_id === "postie")?.inbox_id ?? (await request<{ inbox_id: string }>("/inboxes", { client_id: "postie", display_name: "Postie" })).inbox_id);
}

const messages = async () => `/inboxes/${encodeURIComponent(await inbox())}/messages`;

/** Newest first. Spam, and mail whose sender can't be proven, are left out by AgentMail. */
export const recent = async (after: Date) =>
  (await request<{ messages?: Message[] }>(`${await messages()}?limit=100&after=${encodeURIComponent(after.toISOString())}`)).messages ?? [];

export const read = async (id: string) => request<Message>(`${await messages()}/${encodeURIComponent(id)}`);

export async function attachment(messageId: string, id: string, most: number): Promise<Buffer> {
  const { download_url } = await request<{ download_url: string }>(`${await messages()}/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(id)}`);
  if (new URL(download_url).protocol !== "https:") throw new Error("Unexpected attachment address.");
  const response = await fetch(download_url, { signal: AbortSignal.timeout(20_000) }); // a signed link, so it needs no key
  if (!response.ok) throw new Error(`The attachment answered ${response.status}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > most) throw new Error("The attachment is too large.");
  return bytes;
}

export const sendMail = async (to: string, subject: string, text: string) => request(`${await messages()}/send`, { to: [to], subject, text });

interface Hook { url: string; inbox: string; secret: string }
const hookFile = () => path.join(config.dataDir, "agentmail-hook.json");
let hook: Hook | null = null;
/**
 * Asks AgentMail, once, to call this Postie whenever an email arrives. Fly.io's connector lets a Sprite create
 * this but not look it up again, so the signing secret is kept beside the letters, readable only by Postie.
 * It proves that a call is genuine. It can't read or send any mail.
 */
export async function listen(publicUrl: string): Promise<string> {
  const url = `${publicUrl}/webhook/agentmail`, box = await inbox();
  const kept = hook ?? (await fs.readFile(hookFile(), "utf8").then((t) => JSON.parse(t) as Hook, () => null));
  if (kept?.url === url && kept.inbox === box) return (hook = kept).secret;
  const { secret } = await request<{ secret: string }>(`/inboxes/${encodeURIComponent(box)}/webhooks`, { url, event_types: ["message.received"] });
  hook = { url, inbox: box, secret };
  await fs.writeFile(hookFile(), JSON.stringify(hook), { mode: 0o600 });
  return secret;
}
let asking: Promise<string> | null = null;
/** One request at a time, so two calls together can't set it up twice. */
export const hookSecret = () => (config.publicUrl ? (asking ??= listen(config.publicUrl).finally(() => { asking = null; })) : Promise.resolve(null));

/** True only for a message AgentMail signed in the last five minutes. */
export function signed(body: string, header: (name: string) => string | undefined, key: string, now = Date.now()): boolean {
  const id = header("svix-id"), at = header("svix-timestamp"), given = header("svix-signature");
  if (!id || !at || !given || !(Math.abs(now / 1000 - Number(at)) < 300)) return false;
  const right = createHmac("sha256", Buffer.from(key.replace(/^whsec_/, ""), "base64")).update(`${id}.${at}.${body}`).digest();
  return given.split(" ").some((s) => { const [v, sum = ""] = s.split(","), mine = Buffer.from(sum, "base64"); return v === "v1" && mine.length === right.length && timingSafeEqual(mine, right); });
}
