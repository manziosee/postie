import { afterEach, beforeEach, expect, it, vi } from "vitest";

const answers: (string | Error)[] = [];
vi.mock("node:child_process", () => ({ execFile: Object.assign(() => {}, { [Symbol.for("nodejs.util.promisify.custom")]: async () => { const a = answers.shift() ?? new Error("timed out"); if (a instanceof Error) throw a; return { stdout: a, stderr: "" }; } }) }));
const good = JSON.stringify({ match: "connected", connector: { gateway_base_url: "http://gateway.test/box/" } });

beforeEach(() => { vi.useFakeTimers(); vi.resetModules(); answers.length = 0; });
afterEach(() => vi.useRealTimers());

it("asks again soon after a lookup that failed", async () => {
  const { connection } = await import("../src/connectors/gateway.ts");
  answers.push(new Error("timed out"), good);
  expect((await connection("box")).status).toBe("none");
  vi.advanceTimersByTime(4_000);
  expect(await connection("box")).toMatchObject({ status: "connected", baseUrl: "http://gateway.test/box" });
});

it("keeps a good answer when a later lookup fails", async () => {
  const { connection } = await import("../src/connectors/gateway.ts");
  answers.push(good, new Error("timed out"));
  await connection("box");
  vi.advanceTimersByTime(61_000);
  expect((await connection("box")).status).toBe("connected");
  await vi.advanceTimersByTimeAsync(10);
  expect((await connection("box")).status).toBe("connected");
});
