import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/**/*.test.ts"], env: { POSTIE_MODE: "demo", ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "", DEEPGRAM_API_KEY: "", PINECONE_API_KEY: "", POSTIE_VISITOR_AI: "" } } });
