import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "../..");

try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch {
  // .env is optional
}

const env = process.env;

/** The deploy script writes the commit into VERSION, so a deploy can prove that the new code is running. */
function version() {
  try {
    return fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
  } catch {
    return "dev";
  }
}

export const config = {
  version: version(),
  port: Number(env.PORT ?? 8080),
  mode: env.POSTIE_MODE === "personal" ? ("personal" as const) : ("demo" as const),
  dataDir: path.resolve(ROOT, env.POSTIE_DATA_DIR ?? "data"),
  model: env.POSTIE_MODEL ?? "claude-sonnet-5-6",
  /** Tried in this order. Each has its own free allowance, so a busy one is not the end. */
  geminiModels: (env.GEMINI_MODEL ?? "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3-flash-preview").split(",").map((m) => m.trim()).filter(Boolean),
  /** When set, only this service reads letters. If it can't be reached, reading fails instead of going to another one. */
  reader: (["claude", "gemini", "groq"] as const).find((r) => r === env.POSTIE_READER),
  /** Groq reads visitors' letters. It is free, does not train on them and by default keeps no copy. The first model sees photos, the others only text. */
  groqVision: env.GROQ_VISION_MODEL ?? "qwen/qwen3.8-27b",
  groqText: env.GROQ_TEXT_MODEL ?? "openai/gpt-oss-120b",
  groqSpare: env.GROQ_SPARE_MODEL ?? "openai/gpt-oss-20b",
  language: env.DEEPGRAM_LANGUAGE ?? "en",
  boxFolderId: env.BOX_FOLDER_ID ?? "0",
  demoUploadsPerDay: Number(env.DEMO_UPLOADS_PER_DAY ?? 40),
  uploadsPerMailbox: 5,
  /** For people with an account. */
  uploadsPerPersonPerDay: 10,
  emailsPerPerson: Number(env.EMAILS_PER_PERSON ?? 20),
  emailsPerDay: Number(env.EMAILS_PER_DAY ?? 60),
  /** Postie's email address. Empty: Postie's own inbox in the AgentMail account, made when it is first needed. */
  inbox: env.POSTIE_INBOX,
  /** The public web address. AgentMail calls it when an email arrives, which also wakes a sleeping Sprite. */
  publicUrl: env.POSTIE_URL?.replace(/\/+$/, ""),
  /** Clearing the cookie gives a new mailbox, so tries are also counted for each internet address. Many people can share one. */
  uploadsPerAddress: 15,
  maxUploadBytes: 10 * 1024 * 1024,
  demoLifetimeHours: 24,
  /** Gemini's free plan lets Google staff read what is sent, and may not be offered to visitors in Europe. */
  visitorAi: env.POSTIE_VISITOR_AI === "on",
};

const KEY_NAMES = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "GROQ_API_KEY", "DEEPGRAM_API_KEY", "PINECONE_API_KEY", "BOX_ACCESS_TOKEN", "AGENTMAIL_API_KEY"];

/** Names of any partner keys present on this machine. On a Sprite this should be empty. */
export const keysOnThisMachine = () => KEY_NAMES.filter((name) => Boolean(process.env[name]));
