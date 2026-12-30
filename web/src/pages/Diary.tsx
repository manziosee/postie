import { AlarmClock, FastForward, Hand, MoonStar } from "lucide-react";
import { useEffect, useState } from "react";
import { count, get, niceDate, type Diary as DiaryData, type Round } from "../api.ts";
import { Bird, Problem, Scene } from "../components/ui.tsx";
import { useShell } from "../shell.ts";
import { Movement } from "../components/Boxes.tsx";

const did = (r: Round) => [r.checked ? `checked ${count(r.checked, "open case")}` : "found no open cases", r.collected ? `collected ${count(r.collected, "letter")} from Box` : "", r.followUps ? `wrote ${count(r.followUps, "follow-up")}` : ""].filter(Boolean).join(", ");
const KINDS = { automation: [AlarmClock, "Woke by itself"], manual: [Hand, "Round started by hand"], simulated: [FastForward, "Simulated morning"] } as const;

type Day = DiaryData["days"][number];
/** Mornings on which nothing happened are folded into one line. */
function fold(days: Day[]) {
  const out: (Day | { quiet: Day[] })[] = [];
  for (const day of days) {
    const last = out.at(-1);
    if (day.events.length || day.rounds.some((r) => r.note || r.collected || r.followUps)) out.push(day);
    else if (last && "quiet" in last) last.quiet.push(day);
    else out.push({ quiet: [day] });
  }
  return out;
}

function Wakings({ data }: { data: DiaryData }) {
  const demo = data.mode !== "personal", last = data.wakings[0];
  return (
    <section className="rule"><div className="frame"><div className="wrap py-14">
      <div className="grid gap-8 rounded-[2rem] bg-night p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-center">
        <div><h2 className="text-[clamp(1.213rem,1.991vw,1.572rem)]">Nobody pressed <em>a button</em></h2>
          <p className="mt-4 max-w-[44ch] text-lg text-[#c9d2d0]">{last ? `These are real mornings, not simulated ones. Fly.io's schedule woke this Sprite, and Postie ${demo ? "went through every open mailbox" : "went through your cases"}.` : "Postie's Sprite is set to wake at 07:00 each morning. Real mornings are listed here once they've happened."}</p></div>
        {last ? <ol className="grid gap-2">{data.wakings.map((r, i) => (
          <li key={`${r.date}-${r.time}-${i}`} className={`flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl px-5 py-3.5 ${i ? "bg-white/[0.07]" : "bg-[#f7dfa8] text-ink"}`}>
            <span className="font-num font-semibold text-[1.163rem] leading-none tabular-nums">{r.time}</span><strong className="font-semibold">{niceDate(r.date)}</strong>
            <span className={`sm:ml-auto ${i ? "text-[#c9d2d0]" : ""}`}>{demo ? `${count(r.checked, "mailbox").replace("mailboxs", "mailboxes")} checked${r.followUps ? `, ${count(r.followUps, "follow-up")} written` : ""}` : did(r)}</span>
          </li>))}</ol>
          : <div className="flex items-center gap-5 rounded-2xl bg-white/[0.07] p-6"><MoonStar size={34} className="shrink-0 text-[#f7dfa8]" aria-hidden="true" /><p>No real morning recorded yet.</p></div>}
      </div>
    </div></div></section>
  );
}

export function Diary({ version }: { version: number }) {
  const shell = useShell();
  const [data, setData] = useState<DiaryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { get<DiaryData>("/api/diary").then(setData, (e: Error) => setError(e.message)); }, [version]);
  return (
    <>
      <section className="scene"><Scene wide eager at="100% 100%" /><div className="frame !border-transparent"><div className="wrap relative pb-44 pt-12 sm:pb-52 sm:pt-16">
        <h1 className="text-[clamp(1.596rem,3.234vw,2.48rem)]">Postie's <em>diary</em></h1><p className="mt-4 max-w-[46ch] text-lg">What it did while you were getting on with your day.</p>
        {!shell && <Bird className="bob absolute bottom-2 left-[7%] w-28 sm:left-[38%] sm:w-36" />}</div></div>{!shell && <Movement />}</section>
      {error && <div className="wrap py-8"><Problem>{error}</Problem></div>}
      {data && <>
        <Wakings data={data} />
        <section className="rule"><div className="frame"><div className="wrap py-14">
          <h2 className="text-[clamp(1.213rem,1.991vw,1.572rem)]">Your mail, <em>day by day</em></h2>
          {data.days.length === 0 && <p className="mt-6 rounded-2xl bg-ice px-6 py-10 text-lg">Nothing yet. Add a letter and Postie will start writing.</p>}
          <ol className="thread mt-8 max-w-4xl">{fold(data.days).map((d) => "quiet" in d ? (
            <li key={`q${d.quiet[0]!.date}`} className="thread-item"><span className="thread-dot border-[#c3c7bc] bg-snow" />
              <p className="flex items-center gap-3 rounded-xl px-5 py-3.5 text-soft"><MoonStar size={20} className="shrink-0" aria-hidden="true" />{d.quiet.length === 1 ? `${niceDate(d.quiet[0]!.date)}: a quiet morning.` : `${niceDate(d.quiet.at(-1)!.date)} to ${niceDate(d.quiet[0]!.date)}: ${d.quiet.length} quiet mornings.`} Nothing had changed.{d.quiet.some((x) => x.rounds.some((r) => r.kind === "simulated")) ? " (Simulated)" : ""}</p></li>
          ) : (
            <li key={d.date} className="thread-item"><span className={`thread-dot ${d.rounds.some((r) => r.followUps) ? "border-post bg-post" : "border-night bg-white"}`} />
              <article className="paper rounded-xl p-5 sm:p-6"><h3 className="text-xl">{niceDate(d.date)}</h3>
                {d.rounds.map((r, i) => { const [Icon, name] = KINDS[r.kind]; return <p key={i} className="mt-3 flex items-start gap-3 rounded-lg bg-ice px-4 py-3"><Icon size={20} className="mt-0.5 shrink-0 text-post" aria-hidden="true" /><span><strong>{r.time ? `${r.time}. ` : ""}{name}</strong>, {did(r)}.{r.note && <span className="block text-postdark">{r.note}</span>}</span></p>; })}
                <ul className="mt-3 grid">{d.events.map((e, i) => <li key={i}>{e.caseId ? <a href={`#/case/${e.caseId}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{e.text}</a> : e.text}</li>)}</ul></article></li>
          ))}</ol>
        </div></div></section>
      </>}
    </>
  );
}
