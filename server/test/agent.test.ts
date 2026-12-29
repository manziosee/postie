import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { agenda, doubtDates, inviteText, occurrences, readInvite } from "../src/calendar.ts";
import { signed } from "../src/connectors/agentmail.ts";
import { briefing } from "../src/logic.ts";
import type { CalendarEvent, Facts } from "../src/types.ts";

const ics = (...lines: string[]) => ["BEGIN:VCALENDAR", "METHOD:REQUEST", "BEGIN:VEVENT", ...lines, "BEGIN:VALARM", "SUMMARY:Reminder", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const from = (events: CalendarEvent[], caseId = "a") => ({ facts: { events } as unknown as Facts, sender: "Team", caseId });

it("reads an invite on the reader's own clock", () => {
  const [e] = readInvite(ics("UID:1", "SUMMARY:Sprint review\\, part", " two", "DTSTART;TZID=America/New_York:20270108T090000", "LOCATION:Room 4"), "Africa/Kigali");
  expect(e).toMatchObject({ what: "Sprint review, parttwo", date: "2027-01-08", time: "16:00", place: "Room 4", repeats: null, uid: "1" });
  expect(readInvite(ics("SUMMARY:Call", "DTSTART:20270108T230000Z"), "Africa/Kigali")[0]).toMatchObject({ date: "2027-01-09", time: "01:00" });
  expect(readInvite(ics("SUMMARY:Holiday", "DTSTART;VALUE=DATE:20270108"), "Africa/Kigali")[0]).toMatchObject({ date: "2027-01-08", time: null });
  expect(readInvite(ics("SUMMARY:Odd", 'DTSTART;TZID="Pacific Standard Time":20270108T090000'), "Africa/Kigali")[0]!.time).toBe("09:00");
  expect(readInvite("nonsense")).toEqual([]);
});

it("repeats stand-ups on the right days", () => {
  const [e] = readInvite(ics("SUMMARY:Stand-up", "DTSTART;TZID=Africa/Kigali:20270104T093000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20270113T000000Z"), "Africa/Kigali");
  expect(occurrences(e!, "2027-01-05", "2027-02-01")).toEqual(["2027-01-06", "2027-01-08", "2027-01-11", "2027-01-13"]);
  expect(inviteText([e!])).toContain("2027-01-04 at 09:30, every week");
  const plain: CalendarEvent = { what: "x", date: "2027-01-08", time: null, place: null };
  expect(occurrences({ ...plain, repeats: "weekdays" }, "2027-01-08", "2027-01-12")).toEqual(["2027-01-08", "2027-01-11", "2027-01-12"]);
  expect(occurrences({ ...plain, repeats: "fortnightly" }, "2027-01-08", "2027-02-10")).toEqual(["2027-01-08", "2027-01-22", "2027-02-05"]);
  expect(occurrences({ ...plain, repeats: "daily", count: 2 }, "2027-01-08", "2027-02-10")).toHaveLength(2);
  expect(occurrences(plain, "2027-01-09", "2027-02-10")).toEqual([]);
});

it("moves, cancels and never doubles a meeting", () => {
  const at = (time: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({ what: "Budget call", date: "2027-01-08", time, place: null, uid: "u", ...more });
  const list = (...l: ReturnType<typeof from>[]) => agenda(l, "2027-01-01", "2027-02-01");
  expect(list(from([at("10:00")]), from([at("15:00")], "b"))).toMatchObject([{ time: "15:00", caseId: "b" }]);
  expect(list(from([at("10:00")]), from([at("10:00", { cancelled: true })]))).toEqual([]);
  expect(list(from([at("10:00")]), from([at("10:00", { uid: undefined, what: "budget call" })]))).toHaveLength(1);
});

it("says what is on today", () => {
  expect(briefing([], 0, "2027-01-08", [{ what: "Stand-up", time: "09:30" }, { what: "Dentist", time: null }])).toBe("Nothing needs you today. Today you have Stand-up at 09:30 and Dentist.");
});

it("believes only calls that AgentMail signed", () => {
  const key = `whsec_${Buffer.from("a secret").toString("base64")}`, now = Date.parse("2027-01-08T10:00:00Z"), at = String(now / 1000), body = '{"a":1}';
  const sum = createHmac("sha256", "a secret").update(`m1.${at}.${body}`).digest("base64");
  const heads = (h: Record<string, string>) => (n: string) => ({ "svix-id": "m1", "svix-timestamp": at, "svix-signature": `v1,AAAA v1,${sum}`, ...h })[n];
  expect(signed(body, heads({}), key, now)).toBe(true);
  expect(signed(`${body} `, heads({}), key, now)).toBe(false);
  expect(signed(body, heads({}), key, now + 400_000)).toBe(false);
  expect(signed(body, heads({ "svix-signature": "v1,AAAA" }), key, now)).toBe(false);
  expect(signed(body, () => undefined, key, now)).toBe(false);
});

it("doubts a date that isn't the day the message names", () => {
  const on = (date: string): CalendarEvent[] => [{ what: "Interview", date, time: null, place: null }];
  expect(doubtDates("Two weeks from this Friday", on("2027-01-13"))[0]!.what).toBe("Interview (check the date)");
  expect(doubtDates("Two weeks from this Friday", on("2027-01-15"))[0]!.what).toBe("Interview");
  expect(doubtDates("Not Friday but the 13th", on("2027-01-13"))[0]!.what).toBe("Interview");
  expect(doubtDates("On 13 January, a Friday", on("2027-01-13"))[0]!.what).toBe("Interview");
  expect(doubtDates("See you soon", on("2027-01-13"))[0]!.what).toBe("Interview");
});
