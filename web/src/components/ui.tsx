import { useShell } from "../shell.ts";
import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { CaseState, Yarn } from "../api.ts";
import { useFestive, useSweater } from "../festive.ts";
import { hasOwnVoice, say, SPOKEN } from "../voice.ts";

export const STAMPS: Record<CaseState, { label: string; color: string }> = {
  needs_you: { label: "Needs you", color: "#c23a1e" },
  overdue: { label: "Overdue", color: "#9c2a12" },
  waiting: { label: "Waiting", color: "#2c5561" },
  noted: { label: "Noted", color: "#57615f" },
  solved: { label: "Solved", color: "#1f6547" },
  scam: { label: "Likely scam", color: "#17201f" },
};

export function Stamp({ state, size = "1rem" }: { state: CaseState; size?: string }) {
  const { label, color } = STAMPS[state];
  return <span className="stamp justify-self-start" style={{ color, fontSize: size }}>{label}</span>;
}

export type Mood = "calm" | "sleepy" | "worried" | "proud";

/** Late mail worries Postie, a solved case makes it proud, and at night it can hardly keep its eyes open. */
export function moodOf(cases: { state: CaseState }[] | undefined, hour = new Date().getHours()): Mood {
  if (cases?.some((c) => c.state === "overdue")) return "worried";
  if (hour >= 22 || hour < 6) return "sleepy";
  return cases?.some((c) => c.state === "solved") && !cases.some((c) => c.state === "needs_you") ? "proud" : "calm";
}

const LIGHTS = ["#ffd34d", "#ff5fa2", "#5fd0ff", "#a6f04a", "#ff8a3d"];
/** An ugly Christmas sweater. Every bill adds a stripe, every meeting a reindeer, and every solved case a light. */
function Sweater({ yarn: y }: { yarn: Yarn }) {
  const id = useId(), stripes = Math.min(6, y.bills), deer = Math.min(4, y.meetings), lights = Math.min(9, y.solved), stars = Math.min(5, y.jobs);
  return (
    <g>
      <clipPath id={id}><path d="M36 118c0-42 30-70 68-70 36 0 60 26 60 58 0 40-28 68-68 68-36 0-60-20-60-56Z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M30 116q68 22 140-12v76H30Z" fill="#1f7a4d" />
        {Array.from({ length: stripes }, (_, i) => <path key={i} d={`M28 ${168 - i * 8}${"l6-5 6 5".repeat(13)}`} fill="none" stroke={["#e8412c", "#fff6df", "#ffc52e"][i % 3]} strokeWidth="3.4" />)}
        {Array.from({ length: stars }, (_, i) => <path key={i} transform={`translate(${60 + i * 22} ${161 - (i % 2) * 6})`} d="m0-5 1.400 3.200 3.500.300-2.700 2.300.9 3.400L0 2.400l-3.100 1.800.9-3.400-2.700-2.300 3.500-.300Z" fill="#ffc52e" />)}
        <path d="M30 113q68 22 140-12v9Q98 146 30 122Z" fill="#e8412c" /><path d="M34 118q66 22 134-13" fill="none" stroke="#fff6df" strokeWidth="2.500" strokeDasharray="3 4" />
      </g>
      {Array.from({ length: deer }, (_, i) => <g key={i} transform={`translate(${[128, 103, 147, 80][i]} ${[143, 147, 135, 144][i]}) scale(${i ? 1 : 1.3})`}><path d="M-3-6c-1-5-5-4-6-8m3 5-4-1M3-6c1-5 5-4 6-8m-3 5 4-1" fill="none" stroke="#fff6df" strokeWidth="1.700" strokeLinecap="round" /><path d="M-5-4-9-5l2 4Zm10 0 4-1-2 4Z" fill="#a06a3c" /><ellipse cy="1" rx="5.500" ry="7.500" fill="#a06a3c" stroke="#fff6df" strokeWidth=".8" /><circle cx="-2" cy="-1.500" r="1.100" fill="#17201f" /><circle cx="2" cy="-1.500" r="1.100" fill="#17201f" /><circle cy="4.500" r="2.700" fill="#ff2d1f" stroke="#fff6df" strokeWidth=".6" /></g>)}
      {Array.from({ length: lights }, (_, i) => { const p = lights === 1 ? 0.62 : 0.24 + (i / (lights - 1)) * 0.64; return <circle key={i} className="blink" style={{ animationDelay: `${-i * 0.37}s` }} cx={30 + 140 * p} cy={118 + 44 * p * (1 - p) - 12 * p * p} r="4.600" fill={LIGHTS[i % 5]} stroke="#fff" strokeWidth="1" />; })}
      {y.scams > 0 && <g transform="translate(8 12) rotate(-9 96 152)"><rect x="84" y="146" width="27" height="13" rx="2" fill="#17201f" /><text x="97.500" y="155.500" textAnchor="middle" fontSize="8" fontWeight="800" fill="#ffc52e" fontFamily="Arial, sans-serif">NOPE</text></g>}
    </g>
  );
}

export function Bird({ className = "", mood = "calm", yarn }: { className?: string; mood?: Mood; yarn?: Yarn | null }) {
  const worn = useSweater(), wool = yarn === undefined ? worn : yarn, festive = useFestive() && !wool;
  return (
    <svg viewBox="0 0 220 200" className={className} aria-hidden="true">
      <path d="M58 150c-22 6-38 5-50-2 14-3 26-11 37-24Z" fill="#7fb4c0" />
      <path d="M36 118c0-42 30-70 68-70 36 0 60 26 60 58 0 40-28 68-68 68-36 0-60-20-60-56Z" fill="#fff" />
      <path d="M96 174c40 0 68-28 68-68 0-8-1-15-4-22 0 46-34 74-78 74-14 0-26-2-36-7 10 15 28 23 50 23Z" fill="#cfe7ec" />
      {wool && <Sweater yarn={wool} />}
      <path d="M46 124c16-28 46-36 72-18-4 34-26 54-54 48-12-3-19-14-18-30Z" fill={wool ? "#a62f17" : "#a9d3dc"} transform={wool ? "translate(-13 -9) scale(.9)" : undefined} />
      <path d="M58 136c12 5 26 3 38-6M54 124c14 4 32 1 46-8" fill="none" stroke={wool ? "#ffc52e" : "#7fb4c0"} strokeWidth="4" strokeLinecap="round" strokeDasharray={wool ? "1 7" : undefined} transform={wool ? "translate(-13 -9) scale(.9)" : undefined} />
      <path d="m161 88 36 12-35 15Z" fill="#f2a03d" /><path d="m162 102 35-2-35 15Z" fill="#cf7d1f" />
      {mood === "sleepy" ? <path d="M126 89c6 6 14 6 20 0" fill="none" stroke="#0b2831" strokeWidth="4.5" strokeLinecap="round" />
        : mood === "proud" ? <path d="M126 92c5-9 15-9 20 0" fill="none" stroke="#0b2831" strokeWidth="4.5" strokeLinecap="round" />
        : <><circle cx="136" cy="88" r="9" fill="#0b2831" /><circle cx="139" cy="85" r="3" fill="#fff" /></>}
      {mood === "worried" && <><path d="m124 77 17-6" stroke="#0b2831" strokeWidth="4" strokeLinecap="round" /><path d="M168 66c6 9 7 13 1 16-6-1-7-6-1-16Z" fill="#6bb6cf" /></>}
      {mood === "sleepy" && <g fill="#fffef9" stroke="#17201f" strokeWidth=".8" fontFamily="Newsreader Variable, serif" fontStyle="italic" fontWeight="700"><text x="178" y="66" fontSize="26">z</text><text x="195" y="44" fontSize="34">z</text></g>}
      {festive && <><path d="M50 122c22 17 74 23 110 0l3 15c-34 24-92 22-117 1Z" fill="#c23a1e" /><path d="m66 131-3 13m25-6-2 14m26-13 1 14m24-19 5 13" stroke="#fffef9" strokeWidth="6" /><path d="m64 138 21 6-7 41-21-7Z" fill="#a62f17" /><path d="m59 164 21 6" stroke="#fffef9" strokeWidth="6" /></>}
      {mood === "proud" && !wool && <><path d="m121 140-6 18 11-5 8 9 3-19Z" fill="#2f7f95" /><circle cx="129" cy="139" r="11" fill="#f0b429" stroke="#c98a10" strokeWidth="2.5" /><path d="m124 139 4 4 7-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></>}
      <circle cx="124" cy="110" r="8" fill="#f3b6a4" opacity=".7" />
      <path d="M72 58c0-28 20-44 46-44 28 0 46 17 46 44Z" fill="#d93a2b" />
      <path d="M118 14c28 0 46 17 46 44h-20c0-22-8-37-26-44Z" fill="#b32a1c" />
      <path d="M66 54h108c12 0 14 14 2 14H72c-14 0-16-14-6-14Z" fill="#8d1e12" />
      {wool && wool.trips > 0 && <g><circle cx="118" cy="13" r="10" fill="#fff6df" /><circle cx="114" cy="10" r="4" fill="#fff" /></g>}
      <rect x="104" y="28" width="30" height="20" rx="3" fill="#fff" /><path d="m105 30 14 10 14-10" fill="none" stroke="#d93a2b" strokeWidth="3" />
      <path d="M84 172v18m0 0-9 4m9-4 9 4M112 172v18m0 0-9 4m9-4 9 4" stroke="#cf7d1f" strokeWidth="5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Snow falls only over the painted scenes, where white can be seen. */
const FLAKES = Array.from({ length: 34 }, (_, i) => ({ left: (i * 37.7) % 100, size: 3 + ((i * 7) % 6), time: 9 + ((i * 5) % 11), delay: -((i * 2.9) % 20), drift: ((i % 5) - 2) * 14 }));
const Snow = () => <div className="snow motion-reduce:hidden" aria-hidden="true">{FLAKES.map((f, i) => <i key={i} style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.time}s`, animationDelay: `${f.delay}s`, "--drift": `${f.drift}px` } as CSSProperties} />)}</div>;

/** The landscape, rendered by scripts/scene. `at` picks which part a short strip shows. */
export function Scene({ night = false, wide = false, at = "50% 50%", eager = false }: { night?: boolean; wide?: boolean; at?: string; eager?: boolean }) {
  const name = night ? "night" : wide ? "wide" : "day";
  const festive = useFestive();
  if (useShell()) return null; // The logged-in pages stay plain.
  return (<>
    <picture>
      <source media="(max-width: 700px)" srcSet={`/scene/${name}-phone.webp`} />
      <img src={`/scene/${name}.webp`} alt="" style={{ objectPosition: at }} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} />
    </picture>
    {festive && <Snow />}
  </>);
}

/** Reads text aloud with Deepgram, or with the browser's own voice when Deepgram is not connected. */
export function ReadAloud({ text, viaDeepgram, className = "btn btn-dark", label = "Read it to me", lang = "en", auto = false }: { auto?: boolean; text: string; viaDeepgram: boolean; className?: string; label?: string; lang?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [failed, setFailed] = useState(false);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  // Asked aloud, answered aloud.
  useEffect(() => { if (auto) play(); }, [auto, text]);
  const play = () => {
    if (state !== "idle") return stop.current();
    setFailed(false);
    setState("loading");
    stop.current = say(text, { viaDeepgram: viaDeepgram && !own, lang, started: () => setState("playing"), done: (worked) => { setState("idle"); setFailed(!worked); } });
  };

  const own = !SPOKEN.includes(lang);
  if (own && !hasOwnVoice(lang)) return <span className="inline-flex min-h-12 items-center text-soft">Postie has no voice for this language yet.</span>;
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
