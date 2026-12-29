import { expect, it } from "vitest";
import { Db } from "../src/db.ts";
import { readNotice } from "../src/notices.ts";
import { PostOffice } from "../src/postoffice.ts";
import type { Extraction } from "../src/types.ts";

const at = "2026-12-27", robot = "alert@uptimerobot.com", hub = "notifications@github.com";

it("reads outages and builds without the AI", () => {
  expect(readNotice(robot, "Monitor is DOWN: api.example.com/health", "Root cause\nHTTP 502 - Bad Gateway\nLocation", at)).toMatchObject({ title: "api.example.com/health is down", explanation: expect.stringContaining("HTTP 502 - Bad Gateway"), about: { state: "problem" } });
  expect(readNotice(robot, "Monitor is UP: api.example.com/health", "", at)).toMatchObject({ next_step: null, about: { name: "api.example.com/health", state: "ok" } });
  expect(readNotice(hub, "[ada/shop] Run failed: CI - main (1a2b3c4)", "", at)).toMatchObject({ title: "ada/shop: CI - main failed", about: { name: "ada/shop CI - main", state: "problem" } });
  expect(readNotice(hub, "[ada/shop] PR run succeeded: CI - main (9f8e7d6)", "", at)!.about).toMatchObject({ name: "ada/shop CI - main", state: "ok" });
  expect(readNotice(hub, "Re: [ada/shop] Fix the cart (#12)", "", at)).toBeNull();
  expect(readNotice("alert@uptimerobot.com.evil.example", "Monitor is UP: api.example.com/health", "", at)).toBeNull();
});

it("closes an outage when it's over, and opens it again if it returns", () => {
  const office = new PostOffice(new Db(":memory:")), box = office.createMailbox(undefined, false).id;
  const get = (e: Extraction) => office.receive(box, e, { source: "claude" }).caseId;
  const card = (id: string) => office.overview(box).cases.find((c) => c.id === id)!.state;
  const say = (state: string, name = "api.example.com") => readNotice(robot, `Monitor is ${state}: ${name}`, "", at)!;
  const id = get(say("DOWN"));
  expect(card(id)).toBe("needs_you");
  const other = get(say("DOWN", "api.example.com/v2"));
  expect(other).not.toBe(id); // a similar name is another service
  const forged = get({ ...say("UP"), about: { name: "api.example.com", state: "ok", from: "eve@example.org" } });
  expect(forged).not.toBe(id);
  expect(card(id)).toBe("needs_you"); // only the address that raised it can close it
  expect(get(say("UP"))).toBe(id);
  expect(card(id)).toBe("solved");
  expect(card(other)).toBe("needs_you");
  expect(get(say("DOWN"))).toBe(id);
  expect(card(id)).toBe("needs_you");
});

it("keeps weekly reports together without arguing about their figures", () => {
  const office = new PostOffice(new Db(":memory:")), box = office.createMailbox(undefined, false).id;
  const report = (name: string, value: number): Extraction => ({ ...readNotice(robot, "Monitor is UP: x", "", at)!, sender: name, title: "Weekly report", category: "report", about: { name, state: "report", from: "hi@example.com" }, transcript: `Due ${value}`, amounts: [{ kind: "amount_due", label: "Overdue", value, currency: "RWF", quote: `Due ${value}` }] });
  const first = office.receive(box, report("Afterhours", 10), { source: "claude" }), second = office.receive(box, report("Afterhours week", 20), { source: "claude" });
  expect(second.caseId).toBe(first.caseId);
  // The reader forgot to call it a report, and named it differently. The subject still gives it away.
  const third = { ...report("Website", 30), about: { name: "", state: "none" as const, from: "hi@example.com" } }, subject = (n: number) => `Subject: Your week: ${n} visitors\n\nDue 30`;
  office.receive(box, { ...report("Afterhours", 30), transcript: subject(17) }, { source: "claude" });
  expect(office.receive(box, { ...third, transcript: subject(25) }, { source: "claude" }).caseId).toBe(first.caseId);
  expect(office.caseDetail(box, first.caseId)).toMatchObject({ draft: null, conflicts: [], case: { state: "noted" } });
});
