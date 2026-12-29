import { describe, expect, it } from "vitest";
import { search, sniff } from "../src/agent/tasks.ts";
import { chunk } from "../src/connectors/deepgram.ts";
import { addDays, daysBetween, isDate, realToday } from "../src/dates.ts";
import { findMismatch, matchCase, verify } from "../src/logic.ts";
import { samples } from "../src/samples.ts";
import type { CaseRow } from "../src/types.ts";

const day = "2026-12-28";
const row = (over: Partial<CaseRow>): CaseRow => ({
  id: "a", mailbox_id: "m", title: "Bill", sender: "Riverbend Clinic", reference: "RB-20418", solved_at: null, is_scam: 0,
  respond_by: null, action: null, reply_expected_by: null, created_on: day, ...over,
});

describe("dates", () => {
  it("crosses years and leap days", () => {
    expect(addDays("2026-12-28", 5)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-28", "2027-01-02")).toBe(5);
  });
  it("starts a new day at midnight where the reader lives", () => {
    const before = process.env.TZ;
    const halfPastMidnightInKigali = new Date("2026-12-24T22:30:00Z");
    process.env.TZ = "Africa/Kigali";
    expect(realToday(halfPastMidnightInKigali)).toBe("2026-12-25");
    process.env.TZ = "UTC";
    expect(realToday(halfPastMidnightInKigali)).toBe("2026-12-24");
    if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  });

  it("rejects dates that do not exist", () => {
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("soon")).toBe(false);
  });
});

describe("samples", () => {
  it("quote only what their letters say", () => {
    for (const [name, sample] of Object.entries(samples)) expect(verify(sample(day)).unverified, name).toEqual([]);
  });
});

describe("verify", () => {
  it("flags an invented quote and drops an impossible date", () => {
    const facts = verify({
      ...samples.clinicSecond(day),
      amounts: [{ kind: "amount_due", label: "x", value: 1, currency: "USD", quote: "You owe one dollar." }],
      deadlines: [{ who: "user", what: "Pay", date: "2026-02-31", quote: "Your total balance is now $140.00." }],
    });
    expect(facts.unverified).toEqual(["You owe one dollar."]);
    expect(facts.deadlines).toEqual([]);
  });
});

describe("matchCase", () => {
  it("files the same sender and reference together, ignoring punctuation", () => {
    expect(matchCase({ sender: "RIVERBEND CLINIC", reference: "RB 20418" }, [row({})])).toEqual({ type: "same", id: "a" });
  });
  it("only suggests when the reference differs", () => {
    expect(matchCase({ sender: "Riverbend Clinic", reference: "RB-9" }, [row({})])).toEqual({ type: "ask", id: "a" });
  });
  it("never matches on reference alone", () => {
    expect(matchCase({ sender: "Someone Else", reference: "RB-20418" }, [row({})])).toEqual({ type: "new" });
  });
  it("keeps scams apart", () => {
    expect(matchCase({ sender: "Riverbend Clinic", reference: "RB-20418" }, [row({ is_scam: 1 })])).toEqual({ type: "new" });
  });
});

describe("findMismatch", () => {
  const first = verify(samples.clinicFirst(day));
  const second = verify(samples.clinicSecond(day));
  it("finds two different amounts", () => {
    const m = findMismatch(first, second);
    expect([m?.earlier.value, m?.later.value]).toEqual([80, 140]);
  });
  it("stays quiet when amounts agree, currencies differ or a quote is unverified", () => {
    expect(findMismatch(first, first)).toBeNull();
    expect(findMismatch(first, { ...second, amounts: second.amounts.map((a) => ({ ...a, currency: "EUR" })) })).toBeNull();
    expect(findMismatch(first, { ...second, unverified: second.amounts.map((a) => a.quote) })).toBeNull();
  });
});

describe("helpers", () => {
  it("recognises files by their bytes", () => {
    expect(sniff(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
    expect(sniff(Buffer.from("<html><script>"))).toBeNull();
  });
  it("splits long text without losing any", () => {
    const text = "One sentence here. ".repeat(300);
    expect(chunk("See shop.example.com now. Then rest.", 1800, 10)).toEqual(["See shop.example.com now.", "Then rest."]);
    const parts = chunk(text);
    expect(parts.every((p) => p.length <= 1800)).toBe(true);
    expect(parts.join(" ")).toBe(text.trim());
  });
  it("search admits when nothing matches", () => {
    expect(search("helicopter", []).answer).toMatch(/could not find/);
  });
});
