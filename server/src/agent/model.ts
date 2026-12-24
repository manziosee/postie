import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "../config.ts";
import { call, connection, isConnected } from "../connectors/gateway.ts";

/** One request to whichever model is connected. No tools: it can only return text or facts in a fixed shape. */
interface Request {
  system: string;
  prompt: string;
  file?: { mime: string; data: string };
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

async function withClaude({ system, prompt, file, schema, effort, maxTokens }: Request & { schema?: z.ZodType }) {
  const source = file && { type: "base64" as const, data: file.data };
  const block = !source ? [] : file.mime === "application/pdf"
    ? [{ type: "document" as const, source: { ...source, media_type: "application/pdf" as const } }]
    : [{ type: "image" as const, source: { ...source, media_type: file.mime as "image/png" | "image/jpeg" | "image/webp" } }];
  const response = await (await claudeClient()).beta.messages.parse({
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    model: config.model,
    max_tokens: maxTokens,
    system,
    output_config: { effort, ...(schema && { format: betaZodOutputFormat(schema) }) },
    messages: [{ role: "user", content: [...block, { type: "text", text: prompt }] }],
  });
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early (${response.stop_reason})`);
  if (schema) {
    if (!response.parsed_output) throw new Error("Claude returned no facts.");
    return response.parsed_output;
  }
  return filled(response.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
}

interface Interaction {
  status?: string;
  steps?: { type: string; content?: { type: string; text?: string }[] }[];
}

async function withGemini({ system, prompt, file, schema, effort, maxTokens }: Request & { schema?: z.ZodType }) {
  const part = !file ? [] : [{ type: file.mime === "application/pdf" ? "document" : "image", data: file.data, mime_type: file.mime }];
  const response = await call("gemini", "/v1beta/interactions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: config.geminiModel,
      store: false, // Google would otherwise keep the conversation for later retrieval
      system_instruction: system,
      input: [...part, { type: "text", text: prompt }],
      generation_config: { thinking_level: effort, max_output_tokens: maxTokens },
      ...(schema && { response_format: { type: "text", mime_type: "application/json", schema: plainSchema(z.toJSONSchema(schema)) } }),
    }),
  }, 120_000);
  const result = (await response.json()) as Interaction;
  if (result.status !== "completed") throw new Error(`Gemini stopped early (${result.status})`);
  const text = filled((result.steps ?? []).filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : "")).join(""));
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
