import { AlarmClock, FileSearch, Mail, MoonStar, PenLine, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { send, type RoundTold } from "../api.ts";
import { Bird, Problem } from "./ui.tsx";

const ICONS = { wake: AlarmClock, mail: Mail, case: FileSearch, letter: PenLine, sleep: MoonStar };

/** The morning round, really done, then told one step at a time. */
export function Watch({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), started = useRef(false), list = useRef<HTMLOListElement>(null), still = useReducedMotion();
  const [round, setRound] = useState<RoundTold | null>(null);
  const [shown, setShown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    if (started.current) return;
    started.current = true;
    send<RoundTold>("/api/round").then((r) => { setRound(r); setShown(still ? r.steps.length : 1); onDone(); }, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (!round || shown >= round.steps.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 1250);
    return () => clearTimeout(t);
  }, [round, shown]);
  const steps = round?.steps.slice(0, shown) ?? [], over = Boolean(round && shown >= round.steps.length), last = steps.at(-1), wrote = round?.steps.find((s) => s.kind === "letter");

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="watch-title" className="m-auto w-[min(44rem,calc(100vw-1.5rem))] max-w-none bg-transparent backdrop:bg-deep/85">
      <div className="relative overflow-hidden rounded-3xl bg-[#fffef9]">
        <div className="relative h-44 overflow-hidden bg-dusk transition-colors duration-1000" style={{ background: last?.kind === "sleep" ? "#16272c" : undefined }}>
          <i aria-hidden="true" className="absolute left-[64%] top-8 size-20 rounded-full bg-[#ffd27a] shadow-[0_0_60px_20px_rgb(255_210_122/0.4)] transition-transform duration-[1.4s]" style={{ transform: round && last?.kind !== "sleep" ? "none" : "translateY(10rem)" }} />
          <div className="absolute inset-x-0 bottom-0 h-9 bg-deep" />
          <motion.div className="absolute bottom-6" animate={{ left: round ? `${8 + (50 * Math.max(0, shown - 1)) / Math.max(1, round.steps.length - 1)}%` : "8%" }} transition={{ duration: still ? 0 : 0.9 }}><Bird className={`w-24 ${over ? "" : "hop"}`} mood={!round || last?.kind === "sleep" ? "sleepy" : last?.tone === "late" ? "worried" : last?.kind === "letter" ? "proud" : "calm"} /></motion.div>
          <span className="absolute right-16 top-4 font-num font-semibold text-3xl text-white">07:00</span>
          <button type="button" aria-label="Close" className="absolute right-3 top-3 grid size-11 place-items-center rounded-xl text-white hover:bg-white/15" onClick={() => dialog.current?.close()}><X /></button>
        </div>
        <div className="p-5 sm:p-7"><h2 id="watch-title" className="text-[1.224rem]">{over ? "That was one morning" : "Postie is on its round"}</h2>
          {round?.simulated && <p className="mt-1.5 text-soft">The demo clock jumped to the next morning with something to do.</p>}
          {!round && !error && <p role="status" className="mt-5 text-lg">Waking up…</p>}
          <Problem>{error}</Problem>
          <ol ref={list} aria-live="polite" className="mt-5 grid max-h-[min(22rem,38dvh)] gap-2 overflow-y-auto">{steps.map((s, i) => { const Icon = ICONS[s.kind]; return (
            <motion.li key={i} initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`flex items-center gap-4 rounded-xl px-4 py-3 text-[1rem] ${s.tone === "late" ? "bg-[#fbe4df]" : s.kind === "letter" ? "bg-[#c4f0da]" : "bg-ice"}`}><Icon className="size-6 shrink-0 text-post" aria-hidden="true" />{s.text}</motion.li>); })}</ol>
          {over && <div className="mt-6 flex flex-wrap gap-3">{wrote?.caseId && <a href={`#/case/${wrote.caseId}`} onClick={() => dialog.current?.close()} className="btn btn-main">Read what it wrote</a>}<button type="button" autoFocus={!wrote} className="btn btn-line" onClick={() => dialog.current?.close()}>Close</button></div>}
          {round && !over && <button type="button" className="mt-4 min-h-11 text-dusk underline" onClick={() => setShown(round.steps.length)}>Show everything now</button>}
        </div>
      </div>
    </dialog>
  );
}
