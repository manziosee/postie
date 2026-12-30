import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import type { CaseState } from "../api.ts";
import { Bird, Stamp } from "./ui.tsx";

/** One invented clinic bill, from the day it lands to the day it is solved. */
const DAYS: { day: number; tab: string; state: CaseState; from: string | null; line: string; sum: string; say: string }[] = [
  { day: 1, tab: "The bill", state: "needs_you", from: "Riverbend Clinic", line: "Your total balance is now $140.00.", sum: "$140", say: "In October they said $80. I've written a letter asking why." },
  { day: 1, tab: "You ask", state: "waiting", from: "You", line: "Your two letters don't match. Which amount is right?", sum: "$140", say: "You checked it and sent it. Now I'll watch for their answer." },
  { day: 16, tab: "No reply", state: "overdue", from: null, line: "Their answer should be here", sum: "$140", say: "Two weeks, and nothing came. Your follow-up is ready." },
  { day: 21, tab: "Solved", state: "solved", from: "Riverbend Clinic", line: "We made a mistake. Your correct balance is $80.00.", sum: "$80", say: "They've corrected it. You can close this one." },
];

export function Stage() {
  const still = useReducedMotion() ?? false;
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (chosen || still) return;
    const timer = setInterval(() => { if (!document.documentElement.classList.contains("still")) setAt((n) => (n + 1) % DAYS.length); }, 4600);
    return () => clearInterval(timer);
  }, [chosen, still]);
  const d = DAYS[at]!;
  return (
    <div className="mx-auto w-full max-w-5xl rounded-[1.75rem] bg-[#fffef9] p-2.5 text-left text-ink shadow-[0_50px_70px_-40px_rgb(50_35_5/0.85)] sm:p-3.5" role="group" aria-label="Example: one clinic bill, from day 1 to day 21">
      <div className="grid grid-cols-4 gap-1.5">{DAYS.map((x, i) => (
        <button key={x.tab} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setChosen(true); }} className={`relative min-h-16 overflow-hidden rounded-2xl px-2 py-2 text-left leading-tight transition-colors sm:px-5 ${i === at ? "bg-night text-white" : "bg-ice hover:bg-[#e2e5db]"}`}>
          <span className={`block text-[0.88rem] ${i === at ? "text-[#c3cfcd]" : "text-soft"}`}>Day {x.day}</span><strong className="block text-[0.92rem] font-semibold sm:text-lg">{x.tab}</strong>
          {i === at && !chosen && !still && <i key={at} className="fill absolute inset-x-0 bottom-0 h-1 bg-post" />}
        </button>))}</div>
      <div className="mt-2.5 grid gap-2.5 sm:mt-3.5 sm:gap-3.5 md:grid-cols-[1.1fr_1fr]">
        <div className="relative grid h-60 place-items-center overflow-hidden rounded-2xl bg-[#cbdff8] p-5 sm:h-80">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={at} initial={still ? false : { y: 190, rotate: 7 }} animate={{ y: 0, rotate: at % 2 ? 1.5 : -2 }} exit={still ? {} : { y: -330, rotate: -8 }} transition={{ duration: 0.42, ease: [0.3, 0.8, 0.3, 1] }} className={`flex w-full max-w-[21rem] flex-col rounded-lg ${d.from ? "paper overflow-hidden" : "h-44 items-center justify-center border-2 border-dashed border-[#06366f]/45 sm:h-52"}`}>
              {d.from ? <>{d.from !== "You" && <div className="airmail h-2 shrink-0" />}<div className="flex min-h-44 flex-col p-5 sm:min-h-52 sm:p-6"><p className="text-soft">From {d.from === "You" ? "you" : d.from}</p><p className="mt-auto font-type text-[clamp(0.862rem,1.495vw,1.058rem)] leading-tight tracking-[-0.02em]">{d.line}</p></div></>
                : <p className="px-6 text-center font-type text-xl italic text-[#06366f]">{d.line}</p>}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex min-h-64 flex-col rounded-2xl bg-ice p-5 sm:p-7">
          <div className="flex items-start gap-3"><Bird className="bob w-16 shrink-0 sm:w-20" /><p className="min-h-[4.6rem] flex-1 rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-[1rem] leading-snug">{d.say}</p></div>
          <div className="mt-auto flex items-end justify-between gap-3 pt-5"><div><span className="block text-soft">They ask for</span><span className="font-num font-semibold text-[1.775rem] leading-none tracking-[-0.04em]">{d.sum}</span></div>
            <motion.div key={at} initial={still ? false : { scale: 1.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 24, delay: still ? 0 : 0.3 }}><Stamp state={d.state} size="1.1rem" /></motion.div></div>
        </div>
      </div>
    </div>
  );
}
