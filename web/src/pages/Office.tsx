import { Camera, ChevronRight, FileUp, Inbox } from "lucide-react";
import { useState } from "react";
import { count, type CaseCard, type Overview, type Status } from "../api.ts";
import { useAddLetter } from "../components/AddLetter.tsx";
import { Problem, STAMPS } from "../components/ui.tsx";
import { ORDER, whatNow } from "./Home.tsx";

const TINTS: Record<CaseCard["state"], string> = { needs_you: "#fbe4df", overdue: "#fbe4df", waiting: "#dfeaf9", noted: "#eeefe9", scam: "#e4e6e0", solved: "#d9f2e5" };
export const Chip = ({ state }: { state: CaseCard["state"] }) => <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium" style={{ background: TINTS[state], color: state === "needs_you" || state === "overdue" ? "#9c2a12" : STAMPS[state].color === "#57615f" ? "#17201f" : STAMPS[state].color }}><i className="size-1.5 rounded-full bg-current" />{STAMPS[state].label}</span>;

export function CaseRows({ cases, today }: { cases: CaseCard[]; today: string }) {
  return (
    <ul className="divide-y divide-line">{[...cases].sort((a, b) => ORDER[a.state] - ORDER[b.state]).map((c) => (
      <li key={c.id}><a href={`#/case/${c.id}`} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-[#f4f5f0]">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg font-semibold text-dusk" style={{ background: TINTS[c.state] }}>{c.sender.replace(/^the /i, "")[0]?.toUpperCase()}</span>
        <span className="min-w-0 flex-1"><strong className="block truncate font-semibold">{c.title}</strong><span className="block truncate text-[0.875rem] text-soft"><span className="max-sm:hidden">{c.sender}</span><span className="sm:hidden">{whatNow(c, today)}</span></span></span>
        <span className="w-[42%] truncate text-[0.875rem] max-sm:hidden">{whatNow(c, today)}</span><span className="flex shrink-0 justify-end sm:w-26"><Chip state={c.state} /></span><ChevronRight size={17} className="shrink-0 text-soft transition-transform group-hover:translate-x-0.5 max-sm:hidden" aria-hidden="true" />
      </a></li>))}</ul>
  );
}

const TABS = [["all", "All"], ["you", "Need you"], ["them", "Waiting"], ["done", "Settled"]] as const;
const belongs = (c: CaseCard, tab: (typeof TABS)[number][0]) => tab === "all" || (tab === "you" ? c.state === "needs_you" || c.state === "overdue" : tab === "them" ? c.state === "waiting" : c.state === "solved" || c.state === "scam" || c.state === "noted");

/** The post office of someone who has logged in. The demo has its own, in Home.tsx. */
export function Office({ data, status, onFiles, incoming, onIncoming }: { data: Overview; status: Status | null; onFiles: (files: File[]) => void; incoming: File[] | null; onIncoming: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("all"), [over, setOver] = useState(false);
  const add = useAddLetter({ mode: data.mode, status, onFiles, incoming, onIncoming }), shown = data.cases.filter((c) => belongs(c, tab));
  return (
    <div className="wrap"><div className="flex flex-wrap items-center justify-between gap-3 py-3"><div><h1>Post office</h1><p className="mt-0.5 text-soft">Every problem has its own case, until you say it's solved.</p></div><button type="button" className="btn btn-main !rounded-lg" disabled={!add.canRead || add.opening} onClick={() => add.begin()}><Camera size={18} />{add.opening ? "Opening the PDF…" : "Add a letter"}</button></div>
      <div onDragOver={(e) => { e.preventDefault(); setOver(add.canRead); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (add.canRead) add.begin([...e.dataTransfer.files]); }}
        className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border-2 border-dashed px-5 py-4 transition-colors ${over ? "border-post bg-[#fbe4df]" : "border-[#c9cdc3] bg-white/60"}`}><FileUp size={22} className="text-post" aria-hidden="true" /><p className="flex-1 basis-60">{status && !add.canRead ? "Postie can't reach the service that reads letters. Please try again in a minute." : `Drop a PDF here, or photos of up to ${add.most} pages of one letter.`}</p><a href="#/connect" className="inline-flex min-h-11 items-center gap-2 font-medium text-dusk underline underline-offset-4"><Inbox size={17} aria-hidden="true" />Send emails and messages instead</a></div>
      <div className="mt-3"><Problem>{add.wrong}</Problem></div>
      <section className="card mt-3" aria-labelledby="cases"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="cases">{count(shown.length, "case")}</h2>
        <div className="flex gap-0.5 rounded-lg bg-ice p-1" role="group" aria-label="Show">{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-9 rounded-md px-3 text-[0.875rem] font-medium ${tab === id ? "bg-white shadow-sm" : "text-soft hover:text-ink"}`}>{name}</button>)}</div></div>
        <div className="mt-2">{shown.length ? <CaseRows cases={shown} today={data.today} /> : <p className="py-10 text-center text-soft">{data.cases.length ? "Nothing here." : "No cases yet. Add your first letter, and Postie opens one."}</p>}</div></section>
      {add.windows}
    </div>
  );
}
