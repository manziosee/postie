import { beforeEach, describe, expect, it, vi } from "vitest";
import { search } from "../src/agent/tasks.ts";
import { createApp } from "../src/app.ts";
import { Db } from "../src/db.ts";
import { PostOffice } from "../src/postoffice.ts";
import { samples } from "../src/samples.ts";
import { LANGUAGES, SAMPLE_TRANSLATIONS } from "../src/translations.ts";

let office: PostOffice;
let box: string;
const find = (title: string) => office.overview(box).cases.find((c) => c.title === title)!;

beforeEach(() => {
  office = new PostOffice(new Db(":memory:"), () => new Date(2026, 11, 28, 9));
  box = office.createMailbox().id;
});

describe("following a case", () => {
  it("runs from mismatch to silence to solved", () => {
    expect(find("Clinic bill").state).toBe("noted");

    const { caseId } = office.openSample(box, "clinicSecond");
    expect(find("Clinic bill")).toMatchObject({ id: caseId, state: "needs_you", mismatch: true, letters: 2 });

    const dispute = office.pendingDraft(caseId)!;
    expect(dispute.body).toContain("$80.00");
    expect(dispute.body).toContain("$140.00");
    office.markSent(box, dispute.id, dispute.body);
    expect(find("Clinic bill")).toMatchObject({ state: "waiting", replyExpectedBy: "2027-01-11" });

    office.skip(box, 14);
    expect(find("Clinic bill").state).toBe("waiting");
    office.skip(box, 1);
    expect(find("Clinic bill").state).toBe("overdue");
    const followUp = office.pendingDraft(caseId)!;
    expect(followUp.kind).toBe("follow_up");
    expect(office.review(box)).toEqual([]); // running again adds nothing

    office.markSent(box, followUp.id, followUp.body);
    expect(office.tray(box)).toContain("clinicCorrection");
    office.openSample(box, "clinicCorrection");
    const detail = office.caseDetail(box, caseId);
    expect(detail.conflicts).toHaveLength(1);
    expect(detail.conflicts[0]!.settled_by).not.toBeNull();
    expect(detail.draft).toBeNull();

    office.setSolved(box, caseId, true);
    expect(find("Clinic bill").state).toBe("solved");
  });

  it("notices when someone else breaks a promise", () => {
    expect(find("Rental deposit").state).toBe("waiting");
    office.skip(box, 6);
    expect(find("Rental deposit")).toMatchObject({ state: "overdue", hasDraft: true });
  });

  it("gives a scam no case work and no search results", () => {
    const { caseId } = office.openSample(box, "scam");
    expect(find("Parcel release fee")).toMatchObject({ state: "scam", hasDraft: false, action: null });
    expect(office.searchable(box).some((l) => l.case_id === caseId)).toBe(false);
  });

  it("lists every letter, newest first", () => {
    const letters = office.allLetters(box);
    expect(letters).toHaveLength(5);
    expect(letters.map((l) => l.date)).toEqual(letters.map((l) => l.date).sort().reverse());
    expect(letters.find((l) => l.direction === "out")!.summary).toMatch(/deposit/);
  });

  it("asks before joining a letter with a different reference", () => {
    const { caseId, letterId } = office.receive(box, { ...samples.clinicSecond("2026-12-28"), reference: "OTHER-1" }, { source: "claude" });
    const clinic = office.overview(box).cases.find((c) => c.reference === "RB-20418")!;
    expect(caseId).not.toBe(clinic.id);
    expect(office.answerSuggestion(box, letterId, true)).toBe(clinic.id);
    expect(office.overview(box).cases.some((c) => c.id === caseId)).toBe(false);
    expect(office.caseDetail(box, clinic.id).conflicts).toHaveLength(1);
  });
});

describe("the diary", () => {
  it("records every simulated morning, and notices silence on the right day", () => {
    office.skip(box, 15);
    const { days, wakings } = office.diary(box);
    const rounds = days.flatMap((d) => d.rounds);
    expect(rounds).toHaveLength(15);
    expect(rounds.every((r) => r.kind === "simulated" && r.time === null)).toBe(true);
    expect(wakings).toEqual([]); // a moved clock is never shown as a real waking
    // The landlord promised an answer by 2 January, so Postie notices on the 3rd.
    const noticed = days.find((d) => d.events.some((e) => e.text.startsWith("No answer from Maple Court")))!;
    expect(noticed).toMatchObject({ date: "2027-01-03", rounds: [{ followUps: 1 }] });
  });

  it("gives a reminder once, not every morning", () => {
    office.skip(box, 20);
    const texts = office.diary(box).days.flatMap((d) => d.events.map((e) => e.text));
    expect(texts.filter((t) => t.startsWith("Resident card renewal is due"))).toEqual(["Resident card renewal is due by 6 January."]);
    expect(texts.filter((t) => t.includes("has passed"))).toHaveLength(1);
  });

  it("shows when the Sprite really woke", () => {
    office.recordRound({ mailbox_id: null, kind: "manual", on_date: "2026-12-28", checked: 4, collected: 0, follow_ups: 0, note: null });
    office.recordRound({ mailbox_id: null, kind: "automation", on_date: "2026-12-28", checked: 4, collected: 0, follow_ups: 1, note: null });
    expect(office.diary(box).wakings).toMatchObject([{ date: "2026-12-28", time: "09:00", checked: 4, followUps: 1 }]);
  });
});

it("sums up the morning in words", () => {
  expect(office.overview(box).briefing).toBe("One problem needs you, and one is waiting for an answer. City Residents Office: send one photo and one proof of address, by 6 January. Two new letters are on the counter.");
  office.openSample(box, "clinicSecond");
  office.skip(box, 6);
  expect(office.overview(box).briefing).toContain("Maple Court Lettings is one day late, so I wrote a follow-up for you to check.");
  expect(office.overview(box).briefing).toContain("Two letters from Riverbend Clinic don't match");
});

it("doesn't say the date twice when the step already has it", () => {
  office.receive(box, { ...samples.permit("2026-12-28"), sender: "Harbour Council", reference: "H-1", next_step: "Pay $212.40 by 6 January 2027." }, { source: "claude" });
  expect(office.overview(box).briefing).toContain("Harbour Council: pay $212.40 by 6 January 2027. ");
});

it("writes dates in words, even when the model doesn't", () => {
  office.receive(box, { ...samples.permit("2026-12-28"), sender: "Harbour Council", reference: "H-1", next_step: "Pay $212.40 by 2027-01-06" }, { source: "claude" });
  expect(office.overview(box).briefing).toContain("Harbour Council: pay $212.40 by 6 January 2027. ");
});

it("has every sample explanation in every language", () => {
  for (const sample of Object.values(samples)) {
    const { explanation, next_step } = sample("2026-12-28");
    for (const text of [explanation, next_step]) {
      if (text) for (const language of Object.keys(LANGUAGES)) expect(SAMPLE_TRANSLATIONS[text]?.[language as "fr"], text).toBeTruthy();
    }
  }
});

it("finds the right line without a model", () => {
  const { sources } = search("When will they decide about my deposit?", office.searchable(box));
  expect(sources[0]!.quote).toMatch(/our decision by/);
  expect(sources.every((s) => s.title !== "Clinic bill")).toBe(true);
});

describe("the web app", () => {
  const json = { "content-type": "application/json" };

  it("keeps visitors apart", async () => {
    const app = createApp(office);
    const first = await app.request("/api/state");
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    const mine = ((await first.json()) as { cases: { id: string }[] }).cases[0]!.id;
    expect((await app.request(`/api/cases/${mine}`, { headers: { cookie } })).status).toBe(200);
    expect((await app.request(`/api/cases/${mine}`)).status).toBe(404);
    expect((await app.request(`/api/cases/${mine}/solve`, { method: "POST" })).status).toBe(404);
  });

  it("will not send the same draft twice", async () => {
    const app = createApp(office);
    const headers = { ...json, cookie: `postie=${box}` };
    const { caseId } = office.openSample(box, "clinicSecond");
    const id = office.pendingDraft(caseId)!.id;
    const send = () => app.request(`/api/drafts/${id}/sent`, { method: "POST", headers, body: JSON.stringify({ body: "Hello" }) });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(400);
  });

  it("explains a sample letter in Kinyarwanda without a model", async () => {
    const app = createApp(office), headers = { ...json, cookie: `postie=${box}` };
    const letter = office.allLetters(box).find((l) => l.sender === "City Residents Office")!;
    const ask = (language: string, cookie = headers.cookie) => app.request(`/api/letters/${letter.id}/translate`, { method: "POST", headers: { ...headers, cookie }, body: JSON.stringify({ language }) });
    expect(await (await ask("rw")).json()).toMatchObject({ nextStep: expect.stringContaining("Ohereza ifoto") });
    expect((await ask("xx")).status).toBe(400);
    expect((await ask("rw", `postie=${office.createMailbox().id}`)).status).toBe(404);
  });

  it("says so when no model is connected", async () => {
    const form = new FormData();
    form.append("letter", new File(["%PDF-1.7"], "a.pdf"));
    for (const key of ["GROQ_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"]) vi.stubEnv(key, "");
    const response = await createApp(office).request("/api/letters", { method: "POST", body: form });
    expect(response.status).toBe(503);
    vi.unstubAllEnvs();
  });
});
