import { beforeEach, describe, expect, it } from "vitest";
import { search } from "../src/agent/tasks.ts";
import { createApp } from "../src/app.ts";
import { Db } from "../src/db.ts";
import { PostOffice } from "../src/postoffice.ts";
import { samples } from "../src/samples.ts";

let office: PostOffice;
let box: string;
const find = (title: string) => office.overview(box).cases.find((c) => c.title === title)!;

beforeEach(() => {
  office = new PostOffice(new Db(":memory:"), () => new Date(2026, 11, 28, 9));
  box = office.createMailbox().id;
});

describe("following a case", () => {
  it("runs from mismatch to silence to solved", () => {
    expect(find("Clinic bill").state).toBe("waiting");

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

  it("says so when Claude is not connected", async () => {
    const form = new FormData();
    form.append("letter", new File(["%PDF-1.7"], "a.pdf"));
    const response = await createApp(office).request("/api/letters", { method: "POST", body: form });
    expect(response.status).toBe(503);
  });
});
