import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export const PROVIDERS = ["anthropic", "gemini", "groq", "box", "deepgram", "pinecone", "agentmail", "telegram", "tgfiles"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface Connection {
  provider: Provider;
  status: "connected" | "restricted" | "available" | "none" | "not_on_sprite";
  baseUrl: string | null;
  nextStep: string | null;
  usage: string | null;
}

interface FindResult {
  match?: string;
  connector?: { gateway_base_url?: string; usage_snippet?: string };
  next_step?: string;
}

const cache = new Map<Provider, { at: number; value: Connection }>();
const TTL = 60_000;
const RETRY = 3_000, STALE = 600_000;

/**
 * Asks the Sprite which connector serves a provider. The answer is a gateway URL.
 * No key is returned, because the gateway adds the credential after the request leaves the Sprite.
 */
const asking = new Map<Provider, Promise<Connection>>();

function refresh(provider: Provider): Promise<Connection> {
  const now = asking.get(provider);
  if (now) return now;
  const before = cache.get(provider)?.value;
  const asked = lookUp(provider).then(({ value, sure }) => {
    // A lookup that failed says nothing about the connector, so an earlier good answer stands and we ask again soon.
    const kept = !sure && before?.status === "connected" ? before : value;
    cache.set(provider, { at: sure ? Date.now() : Date.now() - TTL + RETRY, value: kept });
    return kept;
  }).finally(() => asking.delete(provider));
  asking.set(provider, asked);
  return asked;
}

/** A connected service is answered from memory at once, and looked up again in the background. */
export async function connection(provider: Provider): Promise<Connection> {
  const hit = cache.get(provider);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const fresh = refresh(provider);
  return hit?.value.status === "connected" && Date.now() - hit.at < STALE ? hit.value : fresh;
}

async function lookUp(provider: Provider): Promise<{ value: Connection; sure: boolean }> {
  const override = process.env[`${provider.toUpperCase()}_GATEWAY_URL`];
  const base = { provider, nextStep: null, usage: null };
  if (override) return { value: { ...base, status: "connected", baseUrl: trim(override) }, sure: true };
  let stdout: string;
  try {
    ({ stdout } = await run("sprite-env", ["connectors", "find", provider], { timeout: 20_000 }));
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    const direct = DIRECT[provider];
    if (missing && direct && process.env[direct.key]) return { value: { ...base, status: "connected", baseUrl: direct.url }, sure: true };
    return { value: { ...base, status: missing ? "not_on_sprite" : "none", baseUrl: null }, sure: missing };
  }
  try {
    return { value: readFindResult(provider, JSON.parse(stdout) as FindResult), sure: true };
  } catch {
    return { value: { ...base, status: "none", baseUrl: null }, sure: false };
  }
}

export function readFindResult(provider: Provider, result: FindResult): Connection {
  const url = result.connector?.gateway_base_url;
  const connected = result.match === "connected" && Boolean(url);
  const status = connected ? "connected" : result.match === "restricted" || result.match === "available" ? result.match : "none";
  return {
    provider,
    status,
    baseUrl: connected && url ? trim(url) : null,
    nextStep: result.next_step ?? null,
    usage: result.connector?.usage_snippet ?? null,
  };
}

const trim = (url: string) => url.replace(/\/+$/, "");

export class ConnectorError extends Error {
  constructor(readonly provider: Provider, readonly status: number, detail: string, readonly retryAfter = 0) {
    super(`${provider} connector returned ${status}: ${detail.slice(0, 300)}`);
  }
}

/** Local development only: without a Sprite there is no gateway, so a key from .env is used directly. */
const DIRECT: Partial<Record<Provider, { url: string; key: string; header: string; prefix?: string }>> = {
  gemini: { url: "https://generativelanguage.googleapis.com", key: "GEMINI_API_KEY", header: "x-goog-api-key" },
  groq: { url: "https://api.groq.com/openai/v1", key: "GROQ_API_KEY", header: "authorization", prefix: "Bearer " },
  deepgram: { url: "https://api.deepgram.com", key: "DEEPGRAM_API_KEY", header: "authorization", prefix: "Token " },
  agentmail: { url: "https://api.agentmail.to", key: "AGENTMAIL_API_KEY", header: "authorization", prefix: "Bearer " },
  pinecone: { url: "https://api.pinecone.io", key: "PINECONE_API_KEY", header: "api-key" },
};

/** True when calls go straight to the provider with a key from .env. */
export const isDirect = async (provider: Provider) => {
  const { baseUrl } = await connection(provider);
  return baseUrl !== null && baseUrl === DIRECT[provider]?.url;
};

const RETRY_AFTER_MS = [1_000, 3_000];

/** Calls a provider through its connector. Deliberately sends no Authorization header to the gateway. */
export async function call(provider: Provider, path: string, init: RequestInit = {}, timeoutMs = 60_000, directHost?: string, retryAfterMs = RETRY_AFTER_MS): Promise<Response> {
  const { baseUrl, status } = await connection(provider);
  if (!baseUrl) throw new ConnectorError(provider, 0, status);
  const headers = new Headers(init.headers);
  const direct = DIRECT[provider];
  const local = direct && baseUrl === direct.url;
  if (local) headers.set(direct.header, `${direct.prefix ?? ""}${process.env[direct.key]}`);
  const url = `${local && directHost ? directHost : baseUrl}${path}`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) });
    if (response.ok) return response;
    const detail = await response.text();
    // Short outages at a provider or the gateway usually pass within seconds.
    if (![502, 503, 504].includes(response.status) || attempt === retryAfterMs.length) throw new ConnectorError(provider, response.status, detail, Number(response.headers.get("retry-after")) || 0);
    await new Promise((resolve) => setTimeout(resolve, retryAfterMs[attempt]));
  }
}

export const isConnected = async (provider: Provider) => (await connection(provider)).status === "connected";
