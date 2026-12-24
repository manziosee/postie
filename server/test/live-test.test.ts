import { expect, it } from "vitest";
import { smallPdf } from "../src/connectors/live-test.ts";

it("makes a PDF whose table points at its objects", () => {
  const pdf = smallPdf(["Balance (final): $80.00"]).toString("latin1");
  const start = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  expect(pdf.slice(start, start + 4)).toBe("xref");
  [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(pdf.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true));
  expect(pdf).toContain("Balance \\(final\\): $80.00");
});
