import { KeyRound } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import type { Status } from "../api.ts";
import { PAPER } from "./Boxes.tsx";
import { reader } from "./Partners.tsx";
import { Bird } from "./ui.tsx";

const Track = () => <div className="relative mx-auto h-16 w-0 border-l-2 border-dashed border-white/35 md:mx-0 md:h-0 md:w-full md:border-l-0 md:border-t-2"><span className="courier grid h-7 w-10 place-items-center rounded bg-[#fffef8] shadow-lg"><svg viewBox="0 0 40 28" className="size-full" aria-hidden="true"><path d="m2 3 18 13L38 3" fill="none" stroke="#17201f" strokeOpacity=".45" strokeWidth="1.8" /></svg></span></div>;

/** Who does what: pick a job and watch it travel from Postie, past the key keeper, to the service that does it. */
export function Relay({ status }: { status: Status | null }) {
  const model = reader(status);
  const jobs = [
    { job: "Read a letter", name: model.name, logo: model.logo, paper: model.paper, sends: "The photo or PDF", back: "Sender, dates and amounts, each with the line it came from" },
    { job: "Say it aloud", name: "Deepgram", logo: "deepgram.svg", paper: PAPER.mint, sends: "The explanation, or your recorded question", back: "A spoken voice, or your words as text" },
    { job: "File it", name: "Box", logo: "box.svg", paper: PAPER.sky, sends: "The letter", back: "A copy in that case's own folder" },
    { job: "Find it again", name: "Pinecone", logo: "pinecone.png", paper: PAPER.stone, sends: "Your question", back: "The letters closest in meaning" },
  ];
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState(false);
  const still = useReducedMotion() ?? false;
  useEffect(() => {
    if (chosen || still) return;
    const timer = setInterval(() => { if (!document.documentElement.classList.contains("still")) setAt((n) => (n + 1) % 4); }, 4800);
    return () => clearInterval(timer);
  }, [chosen, still]);
  const j = jobs[at]!;
  return (
    <div className="overflow-hidden rounded-[2rem] bg-night p-4 text-white sm:p-8">
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/[0.07] p-1.5 lg:grid-cols-4" role="group" aria-label="Choose a job">
        {jobs.map((x, i) => <button key={x.job} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setChosen(true); }} className={`flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-3 font-medium transition-colors ${i === at ? "bg-white text-ink" : "text-[#c3cfcd] hover:bg-white/10 hover:text-white"}`}>{x.job}</button>)}
      </div>
      <div className="mt-8 grid items-center gap-3 md:grid-cols-[11rem_minmax(2.5rem,1fr)_11rem_minmax(2.5rem,1fr)_15rem] md:py-8 lg:grid-cols-[12rem_1fr_12rem_1fr_18rem]">
        <div className="rounded-2xl bg-white/[0.08] p-5 text-center"><Bird className="bob mx-auto w-24" /><h3 className="mt-3 text-xl">Postie</h3><p className="text-[#c3cfcd]">On its Fly.io Sprite</p></div>
        <Track />
        <div className="rounded-2xl bg-post p-5 text-center"><KeyRound size={34} className="swing mx-auto" aria-hidden="true" /><h3 className="mt-3 text-xl">Key keeper</h3><p>Fly.io's gateway adds the key here</p></div>
        <Track />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={j.name} initial={still ? false : { opacity: 0, scale: 0.94, rotate: 2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={still ? {} : { opacity: 0, scale: 0.96 }} transition={{ duration: 0.25 }} className="rounded-2xl p-6 text-ink" style={{ background: j.paper }}>
            <img src={`/logos/${j.logo}`} alt="" className="size-12 mix-blend-multiply" /><h3 className="mt-4 text-2xl">{j.name}</h3>
            <dl className="mt-3 grid gap-2.5 leading-snug md:min-h-[8.5rem] md:content-start"><div><dt className="text-ink/65">Postie sends</dt><dd className="font-medium">{j.sends}</dd></div><div><dt className="text-ink/65">Comes back</dt><dd className="font-medium">{j.back}</dd></div></dl>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
