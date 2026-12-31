import { ArrowUpRight, KeyRound, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { Status } from "../api.ts";
import { Movement, Section } from "../components/Boxes.tsx";
import { isOn, partners } from "../components/Partners.tsx";
import { Showcase } from "../components/Showcase.tsx";
import { Bird } from "../components/ui.tsx";

const READS = { on: "Reads the letters you add and answers questions.", off: "Only sample letters can be opened, and Ask finds matching lines." };
const DETAILS: Record<string, { on: string; off: string }> = {
  anthropic: READS, gemini: READS, groq: READS,
  box: { on: "Collects new letters each morning and files a copy.", off: "Letters stay on the Sprite, with no copy in Box." },
  deepgram: { on: "Reads letters aloud and understands spoken questions.", off: "Your browser's own voice reads aloud instead." },
  pinecone: { on: "Finds old letters by meaning.", off: "Postie looks through your recent letters directly." },
};
/** In the open demo these two hold the invented letters and nothing else. */
const OPEN: Record<string, string> = { box: "Files the invented letters, a folder for each case. Visitors' letters never go there.", pinecone: "Finds the invented letters by meaning. Visitors' letters never go there." };
const WORDS: Record<string, string> = { connected: "Connected", restricted: "Needs access", available: "Ready to set up", none: "Not set up", not_on_sprite: "Needs a Sprite" };
const STEPS = [["Put Postie on a Sprite", "Connectors only answer programs running there."], ["Add the connector", "In the Fly.io dashboard, open Sprites, then Connectors. Enter the key there, never here."], ["Give this Sprite access", "A new connector refuses every Sprite until you name the ones it may serve."], ["Check again", "Come back to this page. The cable lights up."]];

/** Four rows of 8rem with 1rem between them, so each cable meets the middle of its card. */
const ROW = 144, HEIGHT = 560;

export function Connections({ status, recheck }: { status: Status | null; recheck: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const services = partners(status).slice(1).map((p) => {
    const on = isOn(status, p.id), state = status?.connectors.find((c) => c.provider === p.id)?.status;
    const resting = on && p.id === "gemini" && !status?.canRead;
    return { ...p, on, resting, word: !state ? "Checking…" : resting ? "Connected, resting" : WORDS[state] ?? "Not set up", text: resting ? "Kept off in this public demo, so visitors' letters aren't sent to it." : (on && status?.open && OPEN[p.id]) || DETAILS[p.id]![on ? "on" : "off"] };
  });
  return (
    <>
      <section className="relative overflow-hidden bg-night text-white"><div className="wrap pb-24 pt-10 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div><h1 className="text-[clamp(1.596rem,3.36vw,2.57rem)]">Connected, <em>without the keys</em></h1><p className="mt-4 max-w-[52ch] text-lg text-[#c3cfcd]">Every cable runs through Fly.io's gateway. It holds the keys, so Postie never has to.</p></div>
          <button type="button" className="btn btn-night" disabled={busy} onClick={async () => { setBusy(true); await recheck(); setBusy(false); }}><RefreshCw size={18} className={busy ? "animate-spin" : ""} />{busy ? "Checking…" : "Check again"}</button>
        </div>
        <div className="mt-12 grid items-center gap-6 lg:grid-cols-[13rem_minmax(0,1fr)_minmax(0,30rem)] lg:gap-0">
          <div className="rounded-3xl bg-white/[0.08] p-6 text-center max-lg:flex max-lg:items-center max-lg:gap-5 max-lg:text-left"><Bird className="bob w-28 lg:mx-auto lg:w-36" /><div><p className="text-xl font-semibold lg:mt-3">Postie</p><p className="text-[#c3cfcd]">{status ? (status.keysHere ? `${status.keysHere} keys here, for local use` : "No partner keys here") : "Checking for keys…"}</p></div></div>
          <div className="relative max-lg:hidden" style={{ height: HEIGHT }} aria-hidden="true">
            <svg viewBox={`0 0 300 ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full" fill="none" strokeLinecap="round">
              {services.map((s, i) => { const y = 64 + i * ROW, d = `M0 280H110C220 280 170 ${y} 300 ${y}`; return <g key={s.id}><path d={d} stroke={s.on ? s.paper : "#fff"} strokeOpacity={s.on ? 0.5 : 0.18} strokeWidth="4" strokeDasharray={s.on ? undefined : "3 11"} />{s.on && !s.resting && <path d={d} className="pulse" stroke="#fff" strokeWidth="6" style={{ animationDelay: `${-i * 0.6}s` }} />}</g>; })}
            </svg>
            <div className="absolute left-[14%] top-1/2 grid size-20 -translate-y-1/2 place-items-center rounded-2xl bg-post shadow-xl"><KeyRound size={34} className="swing" /></div>
          </div>
          <ul className="grid gap-4">{services.map((s) => (
            <li key={s.id} className={`flex items-center gap-5 rounded-2xl px-5 py-4 text-ink transition-transform duration-300 hover:translate-x-1.5 lg:h-32 ${s.on ? "" : "opacity-80"}`} style={{ background: s.paper }}>
              <img src={`/logos/${s.logo}`} alt="" className="size-12 shrink-0 mix-blend-multiply" />
              <div className="min-w-0"><p className="flex flex-wrap items-center gap-x-3"><strong className="text-xl font-semibold tracking-tight">{s.name}</strong><span className="inline-flex items-center gap-1.5 font-medium"><i className={`size-2.5 rounded-full ${s.on ? "bg-leaf" : "bg-post"}`} />{s.word}</span></p><p className="mt-1 leading-snug">{s.text}</p></div>
            </li>))}</ul>
        </div>
      </div><Movement /></section>
      {status?.open && isOn(status, "box") && isOn(status, "pinecone") && <Showcase />}
      <Section title={<>Setting <em>one up</em></>}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([t, d], i) => <li key={t} className="box flex flex-col bg-ice"><span className="grid size-12 place-items-center rounded-full bg-ink font-num font-semibold text-2xl text-white">{i + 1}</span><h3 className="mt-8 text-lg">{t}</h3><p className="mt-1.5 leading-snug text-soft">{d}</p></li>)}</ol>
        <a className="btn btn-dark mt-8" href="https://docs.fly.io/sprites/concepts/connectors" target="_blank" rel="noreferrer">Read Fly.io's guide<ArrowUpRight size={18} /></a>
      </Section>
    </>
  );
}
