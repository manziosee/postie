import { Pause, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useSyncExternalStore, type ReactNode } from "react";
import { Scene } from "./ui.tsx";

/** Paper colours shared with the postage stamps. */
export const PAPER = { sand: "#f7dfa8", lilac: "#e2d8f7", sky: "#cbdff8", mint: "#c4f0da", stone: "#e9e4d2", peach: "#f6d3c1", night: "#16272c" };

export function Box({ paper, className = "", title, children, art }: { paper: keyof typeof PAPER; className?: string; title: ReactNode; children?: ReactNode; art?: ReactNode }) {
  const still = useReducedMotion() ?? false;
  return (
    <motion.div className={`grid ${className}`} initial={still ? false : { opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.3, 1] }}>
      <div className={`box flex flex-col ${paper === "night" ? "text-white" : ""}`} style={{ background: PAPER[paper] }}>
        {art && <div className="relative mb-6 h-44" aria-hidden="true">{art}</div>}
        <h3 className="mt-auto text-xl">{title}</h3>
        {children && <div className={`mt-2 leading-snug ${paper === "night" ? "text-[#c3cfcd]" : "text-ink/75"}`}>{children}</div>}
      </div>
    </motion.div>
  );
}

const isPaused = () => document.documentElement.classList.contains("still");
const onPause = (tell: () => void) => { addEventListener("movement", tell); return () => removeEventListener("movement", tell); };

/** Stops every looping picture. All these buttons share one choice, which lasts until the page is reloaded. */
export function Movement({ className = "glass absolute bottom-4 right-4 inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium text-ink" }: { className?: string }) {
  const paused = useSyncExternalStore(onPause, isPaused);
  return <button type="button" onClick={() => { document.documentElement.classList.toggle("still", !paused); dispatchEvent(new Event("movement")); }} className={`${className} motion-reduce:hidden`}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? "Play movement" : "Pause movement"}</button>;
}

export const Top = ({ title, text, night = false, children }: { title: ReactNode; text: string; night?: boolean; children?: ReactNode }) => (
  <section className={`scene ${night ? "scene-night" : ""}`}><Scene eager night={night} at="50% 58%" />
    <div className="flex flex-col items-center px-5 pb-72 pt-10 text-center sm:pb-48 sm:pt-14"><h1 className="max-w-[20ch] text-[clamp(1.596rem,3.36vw,2.57rem)]">{title}</h1><p className="mt-4 max-w-[46ch] text-lg">{text}</p>{children}</div>
    <Movement />
  </section>
);

export const Section = ({ title, text, children }: { title: ReactNode; text?: string; children: ReactNode }) => (
  <section className="rule"><div className="frame"><div className="wrap py-14 sm:py-20"><h2 className="text-[clamp(1.277rem,2.234vw,1.754rem)]">{title}</h2>{text && <p className="mt-3 max-w-[56ch] text-lg text-soft">{text}</p>}<div className="mt-9">{children}</div></div></div></section>
);

export const Envelope = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 96 64" className={className}><rect x="1" y="1" width="94" height="62" rx="5" fill="#fffef8" stroke="#17201f" strokeOpacity=".22" /><path d="m3 4 45 33L93 4" fill="none" stroke="#17201f" strokeOpacity=".3" strokeWidth="1.6" /><rect x="74" y="42" width="13" height="15" rx="1.5" fill="#c23a1e" /></svg>
);
