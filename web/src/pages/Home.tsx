import { Camera, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { count, daysBetween, niceDate, type CaseCard, type Overview, type Status } from "../api.ts";
import { Bird, Scene, Stamp } from "../components/ui.tsx";

const ORDER = { overdue: 0, needs_you: 1, waiting: 2, scam: 3, solved: 4 };

export function whatNow(c: CaseCard, today: string): string {
  if (c.state === "scam") return "Do not pay or reply";
  if (c.state === "solved") return c.solvedOn ? `Solved on ${niceDate(c.solvedOn)}` : "Solved";
  if (c.state === "overdue" && c.replyExpectedBy) return `Their answer is ${count(daysBetween(c.replyExpectedBy, today), "day")} late`;
  if (c.mismatch && c.hasDraft) return "Two letters don't match";
  if (c.hasDraft) return "A letter is ready for you to check";
  if (c.respondBy) {
    const left = daysBetween(today, c.respondBy);
    return left < 0 ? `You are ${count(-left, "day")} late` : left === 0 ? "Due today" : `${count(left, "day")} left for you to act`;
  }
  if (c.replyExpectedBy) return `They should answer by ${niceDate(c.replyExpectedBy)}`;
  return c.action ?? "Nothing to do for now";
}

function headline(cases: CaseCard[]) {
  const n = cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length;
  if (n) return `${count(n, "problem")} ${n === 1 ? "needs" : "need"} you today`;
  return cases.length ? "Nothing needs you today" : "Bring me the letter you're avoiding";
}

export function Home({ data, status, onSample, onFile }: { data: Overview; status: Status | null; onSample: (t: Overview["tray"][number]) => void; onFile: (f: File) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const cases = [...data.cases].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  const spare = (3 - (cases.length % 3)) % 3;
  const canRead = status?.canRead ?? false;

  return (
    <>
      <section className="scene">
        <Scene wide eager at="100% 100%" />
        <div className="frame !border-transparent"><div className="wrap relative pb-44 pt-12 sm:pb-52 sm:pt-16">
          <div>
            <h1 className="max-w-[15ch] text-[clamp(3.1rem,8.4vw,6.25rem)]">{headline(data.cases)}</h1>
            <p className="mt-4 max-w-[48ch] text-lg">Give Postie a confusing letter. It explains it, watches for the reply, and writes to them again if none comes.</p>
          </div>
          <Bird className="absolute bottom-2 left-[7%] w-28 sm:left-[38%] sm:w-36" />
        </div></div>
      </section>

        <section className="rule" aria-labelledby="counter">
          <div className="frame"><div className="wrap grid items-center gap-y-8 py-10 gap-x-12 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <div className={`-m-5 rounded-2xl p-5 outline-dashed outline-2 transition-colors ${over ? "bg-ice outline-post" : "outline-transparent"}`}
              onDragOver={(e) => { e.preventDefault(); setOver(canRead); }} onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file && canRead) onFile(file); }}>
              <h2 id="counter" className="text-3xl">{data.tray.length ? `${count(data.tray.length, "new letter")} on the counter` : "Got another letter?"}</h2>
            <div className="mt-5 grid justify-items-start gap-3">
              <button type="button" className="btn btn-main" disabled={!canRead} onClick={() => picker.current?.click()}><Camera size={22} />Add a letter</button>
              <input ref={picker} type="file" className="sr-only" tabIndex={-1} aria-label="Choose a letter" accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file); }} />
              <p className="max-w-[34ch] text-soft">
                {!canRead ? "This demo opens sample letters only, so nobody's private mail is sent to an AI service." : data.mode === "demo" ? "Choose or drop a photo or PDF, up to 10 MB. Please don't use real private letters in this demo." : "Choose or drop a photo or PDF, up to 10 MB."}
              </p>
            </div>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {data.tray.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => onSample(t)} className="airmail group block w-full rounded-lg p-2 text-left transition-transform hover:-translate-y-1 hover:rotate-[-0.6deg]">
                    <span className="flex items-center justify-between gap-3 rounded bg-white px-4 py-4 text-ink">
                      <span className="min-w-0"><span className="block text-lg font-semibold leading-tight tracking-tight">{t.sender}</span><span className="block font-title italic text-soft">{t.hint}</span></span>
                      <span className="shrink-0 font-bold text-post group-hover:underline">Open</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div></div>
        </section>

      <section className="rule" aria-labelledby="wall">
        <div className="frame"><div className="wrap py-14">
          <h2 id="wall" className="text-[2.9rem]">Your pigeonholes</h2>
          <p className="mt-2 text-soft">One for each problem. It stays here until you say it's solved.</p>
          {cases.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-ice px-6 py-10 text-lg">Empty for now. Add a letter and Postie will open a case for it.</p>
          ) : (
            <ul className="mt-6 grid gap-2.5 rounded-2xl bg-[#f3f4ef] p-2.5 shadow-[inset_0_0_0_1px_var(--color-line)] sm:grid-cols-2 lg:grid-cols-3">
              {cases.map((c) => (
                <li key={c.id} className="hole">
                  <a href={`#/case/${c.id}`} className="paper group flex h-full flex-col rounded-md p-5 transition-transform hover:-translate-y-1">
                    <span className="flex min-h-9 items-start justify-between gap-3"><Stamp state={c.state} size="1.05rem" /><span className="text-soft">{count(c.letters, "letter")}</span></span>
                    <span className="mt-5 block text-[1.4rem] font-semibold leading-tight tracking-tight">{c.title}</span>
                    <span className="block text-soft">{c.sender}</span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-5 font-semibold">{whatNow(c, data.today)}<ChevronRight size={20} className="shrink-0 transition-transform group-hover:translate-x-1" /></span>
                  </a>
                </li>
              ))}
              {Array.from({ length: spare }, (_, i) => <li key={i} aria-hidden="true" className="hole max-lg:hidden" />)}
            </ul>
          )}
        </div></div>
      </section>

      {data.events.length > 0 && (
        <section className="rule" aria-labelledby="round">
          <div className="frame"><div className="wrap grid gap-6 py-14 md:grid-cols-[13rem_minmax(0,1fr)]">
            <h2 id="round" className="text-[2.9rem]">What Postie noticed</h2>
            <ul className="divide-y divide-line">
              {data.events.map((e, i) => (
                <li key={i} className="grid gap-x-6 py-3 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <span className="text-soft">{niceDate(e.on_date)}</span>
                  {e.case_id ? <a className="underline-offset-4 hover:underline" href={`#/case/${e.case_id}`}>{e.text}</a> : <span>{e.text}</span>}
                </li>
              ))}
            </ul>
          </div></div>
        </section>
      )}
    </>
  );
}
