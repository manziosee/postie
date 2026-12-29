import { motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { Bird, Stamp } from "./ui.tsx";

/** The letter is stamped, flies into its pigeonhole, and Postie tips its cap. */
export function SolvedParty({ title, onEnd }: { title: string; onEnd: () => void }) {
  const still = useReducedMotion();
  useEffect(() => { const t = setTimeout(onEnd, still ? 1800 : 3600); return () => clearTimeout(t); }, [onEnd, still]);
  return (
    <motion.div role="status" onClick={onEnd} className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-deep/90 p-6 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex flex-col items-center">
        <div className="relative h-72 w-[min(26rem,86vw)]">
          <div className="absolute inset-x-0 bottom-0 mx-auto grid h-28 w-64 grid-cols-3 gap-2 rounded-xl bg-[#7a5b34] p-2" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className="rounded bg-[#4b3620] shadow-[inset_0_10px_14px_rgb(0_0_0/0.5)]" />)}</div>
          <motion.div className="paper absolute inset-x-0 top-0 mx-auto w-64 rounded-lg p-5 text-ink" animate={still ? {} : { y: [0, 0, -26, 176], scale: [1, 1, 1.03, 0.26], opacity: [1, 1, 1, 0] }} transition={{ duration: 2.3, times: [0, 0.5, 0.65, 1], ease: "easeInOut" }}>
            <div className="airmail -mx-5 -mt-5 mb-4 h-2 rounded-t-lg" /><p className="truncate font-title text-xl">{title}</p>{[90, 100, 72].map((w) => <i key={w} className="mt-2.5 block h-1.5 rounded bg-line" style={{ width: `${w}%` }} />)}
            <motion.div className="mt-4 w-fit" initial={still ? false : { scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: still ? 0 : 0.35, type: "spring", stiffness: 420, damping: 20 }}><Stamp state="solved" size="1.8rem" /></motion.div>
          </motion.div>
          <div className="absolute -bottom-2 -left-2 sm:-left-6"><Bird className="tip-hat w-28" mood="proud" /></div>
        </div>
        <p className="mt-8 font-title text-4xl">That's settled.</p><p className="mt-2 text-lg text-[#c3cfcd]">One less thing on the kitchen table.</p>
      </div>
    </motion.div>
  );
}
