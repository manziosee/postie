import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { Status } from "../api.ts";
import { isOn, partners, Stamps } from "../components/Partners.tsx";

const DETAILS: Record<string, { on: string; off: string }> = {
  anthropic: { on: "You can add your own letters and ask questions.", off: "Only the sample letters can be opened. Ask Postie finds matching lines but doesn't answer." },
  box: { on: "New letters in the Postie inbox folder are collected each morning.", off: "Letters stay on the Sprite and aren't archived in Box." },
  deepgram: { on: "Letters are read in Deepgram's voice, and you can ask by speaking.", off: "Your browser's own voice reads aloud. Asking by voice is hidden." },
  pinecone: { on: "Old letters are found by meaning.", off: "Postie looks through your recent letters directly." },
};
DETAILS.gemini = DETAILS.anthropic!;
const WORDS: Record<string, string> = { connected: "Connected", restricted: "Needs access", available: "Ready to set up", none: "Not set up", not_on_sprite: "Needs a Sprite" };

export function Connections({ status, demo, recheck }: { status: Status | null; demo: boolean; recheck: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="frame"><div className="wrap pb-16 pt-14 sm:pt-20">
        <h1 className="max-w-[13ch] text-[clamp(3rem,8vw,6rem)]">Connected, <em>without the keys</em></h1>
        <p className="mt-6 max-w-[54ch] text-lg text-soft">Each service is reached through a Fly.io connector, which holds the key so Postie never has to. A stamp gets its postmark once the service is in use.</p>
        <div className="mt-14"><Stamps status={status} /></div>
      </div></div>
      <section className="rule"><div className="frame"><div className="wrap py-16 sm:py-20">
        <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-[clamp(2.4rem,5vw,3.75rem)]">What works now</h2>
          <button type="button" className="btn btn-line" disabled={busy} onClick={async () => { setBusy(true); await recheck(); setBusy(false); }}><RefreshCw size={18} className={busy ? "animate-spin" : ""} />{busy ? "Checking…" : "Check again"}</button></div>
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {partners(status).slice(1).map((p) => {
            const on = isOn(status, p.id), state = status?.connectors.find((c) => c.provider === p.id)?.status;
            return <li key={p.id} className="grid items-center gap-x-6 gap-y-2 py-6 sm:grid-cols-[3rem_9rem_minmax(0,1fr)_auto]"><img src={`/logos/${p.logo}`} alt="" className="size-9 mix-blend-multiply" /><h3 className="text-xl">{p.name}</h3><p className="text-soft">{DETAILS[p.id]![on && (p.id !== "gemini" || status?.canRead) ? "on" : "off"]}{on && p.id === "gemini" && !status?.canRead && " In this public demo it stays off, so visitors' letters never reach an AI service."}{on && demo && (p.id === "box" || p.id === "pinecone") && " Switched off in this demo, so visitors' letters aren't copied."}</p><span className="inline-flex items-center gap-2 font-medium"><i className={`size-2.5 rounded-full ${on ? "bg-leaf" : "bg-sun"}`} />{state ? WORDS[state] ?? "Not set up" : "Checking…"}</span></li>;
          })}
        </ul>
      </div></div></section>
      <section className="rule"><div className="frame"><div className="wrap grid gap-10 py-16 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <h2 className="text-[clamp(2.4rem,5vw,3.75rem)]">Setting one up</h2>
        <div><ol className="grid gap-7">{[["Put Postie on a Sprite", "Connectors only answer programs running on a Sprite, so they stay off on your own computer."], ["Add the connector", "In the Fly.io dashboard, open Sprites, then Connectors, and choose the service. Enter its key there, never here."], ["Give this Sprite access", "A new connector refuses every Sprite until you name the ones it may serve."], ["Check again", "Come back to this page. The stamp gets its postmark."]].map(([t, d], i) => <li key={t} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4"><span className="font-title text-4xl leading-none text-post">{i + 1}</span><div><h3 className="text-xl">{t}</h3><p className="mt-1 text-soft">{d}</p></div></li>)}</ol>
          <a className="btn btn-dark mt-9" href="https://docs.fly.io/sprites/concepts/connectors" target="_blank" rel="noreferrer">Read Fly.io's guide<ArrowUpRight size={18} /></a></div>
      </div></div></section>
    </>
  );
}
