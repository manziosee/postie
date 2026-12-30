import { RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Detail, Letter } from "../api.ts";
import { LanguagePicker, useExplained } from "./Language.tsx";
import { Problem, ReadAloud, Stamp } from "./ui.tsx";

export interface Opened { detail: Detail; letter: Letter }

/** The envelope: it lands, opens, the letter slides out, the stamp comes down. */
export function Opening({ sender, load, canSpeak, onClose, onGo }: {
  sender: string; load: () => Promise<Opened>; canSpeak: boolean; onClose: () => void; onGo: (caseId: string) => void;
}) {
  const still = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const started = useRef(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(t); }, []);

  // The files stay in `load`, so a failed letter can be tried again without choosing it again.
  const read = () => {
    setError(null);
    const wait = new Promise((r) => setTimeout(r, still ? 0 : 750));
    Promise.all([load(), wait]).then(([o]) => { setOpened(o); setTimeout(() => setOut(true), still ? 0 : 520); }, (e: Error) => setError(e.message));
  };
  useEffect(() => {
    dialog.current?.showModal();
    if (started.current) return;
    started.current = true;
    read();
  }, []);
  const said = useExplained(opened?.letter);

  const facts = opened?.letter.facts;
  const state = opened?.detail.case.state;
  const mismatch = opened?.detail.conflicts.find((c) => c.later_letter === opened.letter.id);

  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`Letter from ${sender}`}
      className="m-auto w-[min(46rem,calc(100vw-1.5rem))] max-w-none overflow-visible bg-transparent backdrop:bg-deep/85">
      {!out ? (
        <div className="flex flex-col items-center gap-8 py-10">
          <motion.div initial={still ? false : { y: -260, rotate: -7 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 130, damping: 15 }}
            className="relative aspect-[8/5] w-[min(26rem,84vw)] [perspective:900px]">
            <div className="airmail absolute inset-0 rounded-lg" />
            <div className="absolute inset-2.5 rounded bg-white" />
            <motion.div className="absolute inset-x-2.5 top-2.5 h-[52%] origin-top bg-[#e6e1d0] [clip-path:polygon(0_0,100%_0,50%_100%)]" animate={opened ? { rotateX: 180 } : { rotateX: 0 }} transition={{ duration: still ? 0 : 0.42 }} />
            <p className="absolute inset-x-6 bottom-6 truncate text-center font-type text-lg text-ink">{sender}</p>
          </motion.div>
          {error ? <Problem>{error}</Problem> : <p role="status" className="text-center text-lg font-medium text-white">Postie is reading it…{slow && <span className="block font-normal text-[#c3cfcd]">When it's busy, this can take up to a minute.</span>}</p>}
          <div className="flex flex-wrap justify-center gap-3">
            {error && <button type="button" autoFocus className="btn btn-main" onClick={read}><RotateCcw size={18} />Try again</button>}
            <button type="button" className="btn btn-night" onClick={() => dialog.current?.close()}>{error ? "Close" : "Leave it for now"}</button>
          </div>
        </div>
      ) : opened && facts && state && (
        <motion.div initial={still ? false : { y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 170, damping: 22 }}
          className="paper relative max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl">
          <div className="airmail h-3" />
          <div className="p-6 sm:p-9">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-soft">From {facts.sender}</p>
                <h2 className="mt-1 text-3xl sm:text-4xl">{facts.title}</h2>
              </div>
              <motion.div initial={still ? false : { scale: 2.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: still ? 0 : 0.35, type: "spring", stiffness: 420, damping: 22 }}>
                <Stamp state={state} size="clamp(1.05rem, 4vw, 1.4rem)" />
              </motion.div>
            </div>
            <div className="mt-6"><LanguagePicker /></div>
            <p className="mt-5 text-xl leading-relaxed" lang={said.lang} aria-live="polite">{said.text}</p>
            {said.lang !== "en" && said.nextStep && <p className="mt-3 text-lg font-semibold" lang={said.lang}>{said.nextStep}</p>}
            {said.note && <p role="status" className="mt-2 text-soft">{said.note}</p>}
            {mismatch && (
              <p className="mt-5 rounded-xl bg-ice px-5 py-4 text-lg"><strong>This doesn't match an earlier letter.</strong> They wrote {mismatch.earlier_value} before, and {mismatch.later_value} now.</p>
            )}
            {facts.orders_to_ai.length > 0 && (
              <p className="mt-5 rounded-xl bg-deep px-5 py-4 text-lg text-white"><strong>This letter also tried to give Postie orders.</strong> Postie treats letters as something to read, not something to obey.</p>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" autoFocus className="btn btn-main" onClick={() => onGo(opened.detail.case.id)}>
                {state === "scam" ? "See why" : opened.detail.draft ? "See what to do" : "Go to the case"}
              </button>
              <ReadAloud className="btn btn-line" viaDeepgram={canSpeak} lang={said.lang} text={said.text} />
              <button type="button" className="btn text-soft hover:underline" onClick={() => dialog.current?.close()}>Close</button>
            </div>
          </div>
        </motion.div>
      )}
    </dialog>
  );
}
