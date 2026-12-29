import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CaseState } from "../api.ts";

export const STAMPS: Record<CaseState, { label: string; color: string }> = {
  needs_you: { label: "Needs you", color: "#c23a1e" },
  overdue: { label: "Overdue", color: "#9c2a12" },
  waiting: { label: "Waiting", color: "#2c5561" },
  solved: { label: "Solved", color: "#1f6547" },
  scam: { label: "Likely scam", color: "#17201f" },
};

export function Stamp({ state, size = "1rem" }: { state: CaseState; size?: string }) {
  const { label, color } = STAMPS[state];
  return <span className="stamp justify-self-start" style={{ color, fontSize: size }}>{label}</span>;
}

export function Bird({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 200" className={className} aria-hidden="true">
      <path d="M58 150c-22 6-38 5-50-2 14-3 26-11 37-24Z" fill="#7fb4c0" />
      <path d="M36 118c0-42 30-70 68-70 36 0 60 26 60 58 0 40-28 68-68 68-36 0-60-20-60-56Z" fill="#fff" />
      <path d="M96 174c40 0 68-28 68-68 0-8-1-15-4-22 0 46-34 74-78 74-14 0-26-2-36-7 10 15 28 23 50 23Z" fill="#cfe7ec" />
      <path d="M46 124c16-28 46-36 72-18-4 34-26 54-54 48-12-3-19-14-18-30Z" fill="#a9d3dc" />
      <path d="M58 136c12 5 26 3 38-6M54 124c14 4 32 1 46-8" fill="none" stroke="#7fb4c0" strokeWidth="4" strokeLinecap="round" />
      <path d="m161 88 36 12-35 15Z" fill="#f2a03d" /><path d="m162 102 35-2-35 15Z" fill="#cf7d1f" />
      <circle cx="136" cy="88" r="9" fill="#0b2831" /><circle cx="139" cy="85" r="3" fill="#fff" />
      <circle cx="124" cy="110" r="8" fill="#f3b6a4" opacity=".7" />
      <path d="M72 58c0-28 20-44 46-44 28 0 46 17 46 44Z" fill="#d93a2b" />
      <path d="M118 14c28 0 46 17 46 44h-20c0-22-8-37-26-44Z" fill="#b32a1c" />
      <path d="M66 54h108c12 0 14 14 2 14H72c-14 0-16-14-6-14Z" fill="#8d1e12" />
      <rect x="104" y="28" width="30" height="20" rx="3" fill="#fff" /><path d="m105 30 14 10 14-10" fill="none" stroke="#d93a2b" strokeWidth="3" />
      <path d="M84 172v18m0 0-9 4m9-4 9 4M112 172v18m0 0-9 4m9-4 9 4" stroke="#cf7d1f" strokeWidth="5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** The landscape, rendered by scripts/scene. `at` picks which part a short strip shows. */
export function Scene({ night = false, wide = false, at = "50% 50%", eager = false }: { night?: boolean; wide?: boolean; at?: string; eager?: boolean }) {
  const name = night ? "night" : wide ? "wide" : "day";
  return (
    <picture>
      <source media="(max-width: 700px)" srcSet={`/scene/${name}-phone.webp`} />
      <img src={`/scene/${name}.webp`} alt="" style={{ objectPosition: at }} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} />
    </picture>
  );
}

let stopCurrent: (() => void) | null = null;

/** Reads text aloud with Deepgram, or with the browser's own voice when Deepgram is not connected. */
export function ReadAloud({ text, viaDeepgram, className = "btn btn-dark", label = "Read it to me", lang = "en" }: { text: string; viaDeepgram: boolean; className?: string; label?: string; lang?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [failed, setFailed] = useState(false);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  async function play() {
    if (state !== "idle") return stop.current();
    stopCurrent?.();
    setFailed(false);
    setState("loading");
    let ended = false;
    let cancel = () => {};
    const finish = () => {
      if (ended) return;
      ended = true;
      cancel();
      setState("idle");
      if (stopCurrent === finish) stopCurrent = null;
    };
    stop.current = stopCurrent = finish;

    if (viaDeepgram) {
      try {
        const response = await fetch("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, language: lang }) });
        if (!response.ok) throw new Error();
        const url = URL.createObjectURL(await response.blob());
        if (ended) return URL.revokeObjectURL(url);
        const audio = new Audio(url);
        cancel = () => { audio.pause(); URL.revokeObjectURL(url); };
        audio.onended = finish;
        await audio.play();
        if (!ended) setState("playing");
        return;
      } catch {
        if (ended) return;
      }
    }
    if (!("speechSynthesis" in window)) { setFailed(true); return finish(); }
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = lang === "fr" ? "fr-FR" : "en-US";
    speech.rate = 0.95;
    speech.onend = finish;
    speech.onerror = () => { if (!ended) setFailed(true); finish(); };
    cancel = () => window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
    setState("playing");
  }

  if (lang !== "en" && lang !== "fr") return <span className="inline-flex min-h-12 items-center text-soft">Postie has no voice for this language yet.</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" className={className} onClick={play}>
        {state === "loading" ? <Loader2 className="animate-spin" size={20} /> : state === "playing" ? <Square size={18} /> : <Volume2 size={20} />}
        {state === "idle" ? label : "Stop"}
      </button>
      {failed && <span role="status" className="text-soft">This browser can't read aloud.</span>}
    </span>
  );
}

export const Problem = ({ children }: { children: string | null }) =>
  children ? <p role="alert" className="rounded-xl bg-[#fbe4df] px-4 py-3 font-medium text-postdark">{children}</p> : null;
