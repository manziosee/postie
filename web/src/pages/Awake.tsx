import { Moon, Sunrise } from "lucide-react";
import { useEffect, useState } from "react";
import { count, get, niceDate, type Awake } from "../api.ts";
import { Section, Top } from "../components/Boxes.tsx";
import { Problem } from "../components/ui.tsx";

const did = (m: { checked: number; followUps: number }) => `It checked ${count(m.checked, "case")}${m.followUps ? ` and wrote ${count(m.followUps, "letter")}` : ""}.`;

/** Open to everyone: proof that the machine wakes up by itself. Nothing here is estimated. */
export function AwakePage() {
  const [now, setNow] = useState<Awake | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { get<Awake>("/api/awake").then(setNow, (e: Error) => setError(e.message)); }, []);
  const day = (date: string) => date === now?.today ? "today" : niceDate(date);
  return (
    <>
      <Top night title={<>Awake, <em>because you knocked</em></>} text="Postie's computer sleeps when nobody needs it, and a visit like yours wakes it. Every morning it also gets up by itself." />
      <Section title={now?.last ? <>I last woke at {now.last.time} {day(now.last.date)}, <em>by myself</em></> : <>When Postie <em>gets up</em></>} text={now?.last ? "Nobody pressed a button, and no page was open." : undefined}>
        <Problem>{error}</Problem>
        {now && <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="box flex flex-col text-white" style={{ background: "#16272c" }}><Moon className="text-sun" aria-hidden="true" /><p className="mt-5 text-[#c3cfcd]">Next alarm</p><p className="font-num font-semibold text-[2.55rem] leading-none">{now.next.time}</p><p className="mt-2">{niceDate(now.next.date)}, set by Fly.io's own schedule. If the computer is asleep, that wakes it.</p><p className="mt-3 text-[0.875rem] text-[#a9b7b5]">Times are in {now.zone.replace(/_/g, " ")}. It's {now.time} there.</p></div>
          <div className="card"><h2 className="flex items-center gap-2.5"><Sunrise size={21} className="text-post" aria-hidden="true" />Mornings on record</h2>
            {now.mornings.length ? <ol className="mt-2 divide-y divide-line">{now.mornings.map((m) => <li key={`${m.date}${m.time}`} className="flex flex-wrap gap-x-4 py-2.5"><strong className="font-semibold tabular-nums">{niceDate(m.date)}, {m.time}</strong><span className="text-soft">{did(m)}</span></li>)}</ol>
              : <p className="mt-2 text-soft">None yet. The first one appears here after the next alarm. Postie only lists mornings that really happened.</p>}
          </div>
        </div>}
      </Section>
    </>
  );
}
