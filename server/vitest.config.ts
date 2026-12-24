import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/**/*.test.ts"], env: { POSTIE_MODE: "demo", ANTHROPIC_API_KEY: "" } } });
