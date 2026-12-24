import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export const PROVIDERS = ["anthropic", "box", "deepgram", "pinecone"] as const;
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

/**
 * Asks the Sprite which connector serves a provider. The answer is a gateway URL.
 * No key is returned, because the gateway adds the credential after the request leaves the Sprite.
 */
export async function connection(provider: Provider): Promise<Connection> {
  const hit = cache.get(provider);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await lookUp(provider);
  cache.set(provider, { at: Date.now(), value });
  return value;
}

async function lookUp(provider: Provider): Promise<Connection> {
  const override = process.env[`${provider.toUpperCase()}_GATEWAY_URL`];
  const base = { provider, nextStep: null, usage: null };
  if (override) return { ...base, status: "connected", baseUrl: trim(override) };
  let stdout: string;
  try {
    ({ stdout } = await run("sprite-env", ["connectors", "find", provider], { timeout: 10_000 }));
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    if (missing && provider === "deepgram" && process.env.DEEPGRAM_API_KEY) return { ...base, status: "connected", baseUrl: DEEPGRAM_DIRECT };
    return { ...base, status: missing ? "not_on_sprite" : "none", baseUrl: null };
  }
  try {
    return readFindResult(provider, JSON.parse(stdout) as FindResult);
  } catch {
    return { ...base, status: "none", baseUrl: null };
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
  constructor(readonly provider: Provider, readonly status: number, detail: string) {
    super(`${provider} connector returned ${status}: ${detail.slice(0, 300)}`);
  }
}

/** Local development only: without a Sprite there is no gateway, so a key from .env is used directly. */
const DEEPGRAM_DIRECT = "https://api.deepgram.com";

/** Calls a provider through its connector. Deliberately sends no Authorization header to the gateway. */
export async function call(provider: Provider, path: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<Response> {
  const { baseUrl, status } = await connection(provider);
  if (!baseUrl) throw new ConnectorError(provider, 0, status);
  const headers = new Headers(init.headers);
  if (baseUrl === DEEPGRAM_DIRECT) headers.set("authorization", `Token ${process.env.DEEPGRAM_API_KEY}`);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new ConnectorError(provider, response.status, await response.text());
  return response;
}

export const isConnected = async (provider: Provider) => (await connection(provider)).status === "connected";
