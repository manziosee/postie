import { afterEach, expect, it, vi } from "vitest";
import { brain, generate, NotConnected } from "../src/agent/model.ts";
import { config } from "../src/config.ts";

const cfg = config as { mode: "demo" | "personal"; reader?: "claude" | "gemini" | "groq" };
afterEach(() => { [cfg.mode, cfg.reader] = ["demo", undefined]; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("never falls back to Gemini when a private mailbox is locked to Groq", async () => {
  [cfg.mode, cfg.reader] = ["personal", "groq"];
  vi.stubEnv("GROQ_API_KEY", ""); // Groq can't be reached
  vi.stubEnv("GEMINI_GATEWAY_URL", "http://gateway.test/gemini/c1");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await brain()).toBeNull();
  await expect(generate({ system: "Read.", prompt: "Go", effort: "low", maxTokens: 50 })).rejects.toThrow(NotConnected);
  expect(fetch).not.toHaveBeenCalled();
});
