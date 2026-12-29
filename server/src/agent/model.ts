import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "../config.ts";
import { call, connection, ConnectorError, isConnected } from "../connectors/gateway.ts";

/** One request to whichever model is connected. No tools: it can only return text or facts in a fixed shape. */
interface Request {
  system: string;
  prompt: string;
  /** The pages of one letter, in order. */
  files?: readonly { mime: string; data: string }[];
  effort: "low" | "medium";
  maxTokens: number;
}

export type Brain = "claude" | "gemini";

const hasClaude = async () => (await isConnected("anthropic")) || Boolean(process.env.ANTHROPIC_API_KEY);

/** Claude if it is connected, otherwise Gemini. */
export const brain = async (): Promise<Brain | null> => ((await hasClaude()) ? "claude" : (await isConnected("gemini")) ? "gemini" : null);

/**
 * May this mailbox's own letters go to the model? Gemini's free plan lets Google staff read what is sent and
 * may not be offered to visitors in Europe, so a public demo keeps to the samples unless POSTIE_VISITOR_AI=on.
 */
export async function modelReady(): Promise<boolean> {
  const which = await brain();
  return which === "claude" || (which === "gemini" && (config.mode === "personal" || config.visitorAi));
}

export class NotConnected extends Error {
  constructor() {
    super("No model is available.");
  }
}

export async function generate(request: Request): Promise<string>;
export async function generate<T extends z.ZodType>(request: Request & { schema: T }): Promise<z.infer<T>>;
export async function generate(request: Request & { schema?: z.ZodType }): Promise<unknown> {
  if (!(await modelReady())) throw new NotConnected();
  return (await brain()) === "claude" ? withClaude(request) : withGemini(request);
}

async function claudeClient() {
  const { baseUrl } = await connection("anthropic");
  if (!baseUrl) return new Anthropic();
  return new Anthropic({
    baseURL: baseUrl.replace(/\/v1$/, ""),
    apiKey: "held-by-the-connector",
    // The gateway adds the real key. Send no credential header at all.
    defaultHeaders: { "x-api-key": null, authorization: null },
  });
}

async function withClaude({ system, prompt, files = [], schema, effort, maxTokens }: Request & { schema?: z.ZodType }) {
  const blocks = files.map(({ mime, data }) => mime === "application/pdf"
    ? { type: "document" as const, source: { type: "base64" as const, data, media_type: "application/pdf" as const } }
    : { type: "image" as const, source: { type: "base64" as const, data, media_type: mime as "image/png" | "image/jpeg" | "image/webp" } });
  const response = await (await claudeClient()).beta.messages.parse({
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    model: config.model,
    max_tokens: maxTokens,
    system,
    output_config: { effort, ...(schema && { format: betaZodOutputFormat(schema) }) },
    messages: [{ role: "user", content: [...blocks, { type: "text", text: prompt }] }],
  });
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early (${response.stop_reason})`);
  if (schema) {
    if (!response.parsed_output) throw new Error("Claude returned no facts.");
    return response.parsed_output;
  }
  return filled(response.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
}

interface Generated {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

/** Moves to the next model when one is over its limit, overloaded or too slow. */
async function firstFreeGemini(body: string): Promise<Response> {
  const models = config.geminiModels;
  for (const [i, model] of models.entries()) {
    const last = i === models.length - 1;
    try {
      return await call("gemini", `/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json" }, body }, last ? 40_000 : 20_000, undefined, last ? undefined : []);
    } catch (error) {
      const busy = error instanceof ConnectorError ? [404, 429, 502, 503, 504].includes(error.status) : error instanceof Error && error.name === "TimeoutError";
      if (last || !busy) throw error;
      console.error(`${model} is busy, trying ${models[i + 1]}`);
    }
  }
  throw new Error("No Gemini model is configured.");
}

/** Uses generateContent, because the Sprites connector does not forward Google's newer Interactions API. */
async function withGemini({ system, prompt, files = [], schema, effort, maxTokens }: Request & { schema?: z.ZodType }) {
  const parts = files.map(({ mime, data }) => ({ inlineData: { mimeType: mime, data } }));
  const response = await firstFreeGemini(JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [...parts, { text: prompt }] }],
    generationConfig: {
      maxOutputTokens: maxTokens,
      thinkingConfig: { thinkingLevel: effort },
      ...(schema && { responseMimeType: "application/json", responseJsonSchema: plainSchema(z.toJSONSchema(schema)) }),
    },
  }));
  const result = (await response.json()) as Generated;
  const candidate = result.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw new Error(`Gemini stopped early (${candidate?.finishReason ?? result.promptFeedback?.blockReason ?? "no answer"})`);
  const text = filled((candidate.content?.parts ?? []).map((p) => (p.thought ? "" : p.text ?? "")).join(""));
  return schema ? schema.parse(JSON.parse(text)) : text;
}

const filled = (text: string) => {
  if (!text.trim()) throw new Error("The model returned nothing.");
  return text.trim();
};

/** Gemini writes "may be null" as a list of types, where Zod writes a choice between two schemas. */
export function plainSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(plainSchema);
  if (!node || typeof node !== "object") return node;
  const { $schema: _, additionalProperties: __, anyOf, ...rest } = node as Record<string, unknown>;
  const out = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, plainSchema(v)]));
  if (!Array.isArray(anyOf)) return out;
  const real = anyOf.filter((o) => o.type !== "null");
  if (real.length === 1 && real.length < anyOf.length && typeof real[0].type === "string") {
    return { ...out, ...(plainSchema(real[0]) as object), type: [real[0].type, "null"] };
  }
  return { ...out, anyOf: anyOf.map(plainSchema) };
}
