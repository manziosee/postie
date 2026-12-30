import { ArrowUpRight, Snowflake } from "lucide-react";
import type { Status } from "../api.ts";
import { setFestive, useFestive, useNow } from "../festive.ts";
import { Movement } from "./Boxes.tsx";
import { partners } from "./Partners.tsx";
import { Bird, Scene } from "./ui.tsx";

const COLUMNS = [
  ["Post office", [["#/demo", "Try the demo"], ["#/register", "Make your own"], ["#/login", "Log in"], ["#/dashboard", "Dashboard"], ["#/connect", "Connect email"]]],
  ["Try it", [["#/game", "Real or scam?"], ["#/check", "Scam check"], ["#/sign", "Before I sign"], ["#/rescue", "I already sent money"], ["#/simple", "Big and simple"], ["#/sweater", "Ugly sweater"], ["#/awake", "Awake or asleep"]]],
  ["About", [["#/", "Meet Postie"], ["#/how", "How it works"], ["#/safety", "Safety"], ["#/connections", "Connections"], ["#/api", "API"]]],
] as const;
const SITES: Record<string, string> = { sprite: "https://fly.io/sprites", gemini: "https://ai.google.dev", groq: "https://groq.com", anthropic: "https://claude.com", box: "https://box.com", deepgram: "https://deepgram.com", pinecone: "https://pinecone.io" };

/** A postcard from Postie, standing in the night landscape. */
const Postcard = ({ now }: { now: Date }) => (
  <div className="airmail mx-auto w-full max-w-4xl -rotate-1 rounded-xl p-2.5 text-ink shadow-[0_40px_60px_-30px_rgb(0_0_0/0.8)]">
    <div className="grid rounded-md bg-[#fffdf6] sm:grid-cols-[1.25fr_1fr]">
      <div className="flex flex-col items-start p-7 sm:p-10">
        <p className="font-type text-[clamp(1.021rem,1.739vw,1.331rem)] leading-[1.12] tracking-[-0.025em]">Dear you,<br />that envelope won't open itself. Shall we look at it <em>together?</em></p>
        <a href="#/demo" className="btn btn-main mt-8">Try the demo</a>
      </div>
      <div className="relative m-7 mt-0 flex flex-col border-line max-sm:border-t max-sm:pt-6 sm:my-9 sm:ml-0 sm:mr-9 sm:border-l sm:pl-8" aria-hidden="true">
        <div className="postage-shadow absolute right-0 top-4 w-28 rotate-3 sm:top-0"><div className="postage"><div className="grid h-24 place-items-center bg-[#cbdff8]"><Bird className="w-16" /></div></div></div>
        <svg viewBox="0 0 150 84" className="absolute right-14 top-12 w-32 -rotate-12 opacity-75" fill="none" stroke="#17201f" strokeWidth="2"><circle cx="42" cy="42" r="36" /><circle cx="42" cy="42" r="27" strokeWidth="1.2" /><text x="42" y="40" textAnchor="middle" fill="#17201f" stroke="none" fontSize="10.5" fontWeight="700">{now.toLocaleDateString("en-GB", { day: "numeric", month: "short" }).toUpperCase()}<tspan x="42" dy="12">{now.getFullYear()}</tspan></text>{[22, 34, 46, 58].map((y) => <path key={y} d={`M80 ${y}c10-7 16 7 26 0s16 7 26 0 12 3 16 1`} />)}</svg>
        <ul className="mt-32 grid gap-1 font-type text-[1.02rem] italic sm:mt-auto sm:pt-36">{["You", "The kitchen table", "Under all that mail"].map((x) => <li key={x} className="border-b border-ink/25 pb-1">{x}</li>)}</ul>
      </div>
    </div>
  </div>
);

const STARTED = 2026;
/** Today's date and the copyright year, both read from the clock. */
const Small = ({ now }: { now: Date }) => <><span>© {now.getFullYear() > STARTED ? `${STARTED}–${now.getFullYear()}` : STARTED} Postie</span><time dateTime={now.toLocaleDateString("en-CA")}>{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</time></>;

export function Footer({ status, slim }: { status: Status | null; slim: boolean }) {
  const now = useNow(), festive = useFestive();
  if (slim) return <footer className="mt-auto border-t border-line px-[clamp(1rem,2.4vw,2rem)] py-4 pr-20 text-[0.8125rem] text-soft sm:pl-6 sm:pr-24"><div className="flex flex-wrap items-center gap-x-6 gap-y-2"><Small now={now} /><span className="sm:ml-auto">Postie can be wrong. Check important dates and amounts.</span><a className="underline" href="#/safety">Safety</a><a className="underline" href="#/api">API</a></div></footer>;
  return (
    <footer className="bg-deep text-white">
      <div className="scene scene-night"><Scene night at="50% 100%" />
        <div className="px-4 pb-28 pt-20 sm:pb-36 sm:pt-28"><Postcard now={now} /></div>
        <div className="walk" aria-hidden="true"><Bird className="hop w-16" /></div>
      </div>
      <div className="wrap pb-28 pt-14 sm:pt-16">
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_2.4fr]">
          {COLUMNS.map(([title, links]) => (
            <div key={title}><h2 className="!font-sans text-base !font-medium !tracking-normal text-[#a9b7b5]">{title}</h2>
              <ul className="mt-2">{links.map(([href, label]) => <li key={href}><a href={href} className="group inline-flex min-h-11 items-center text-[1rem]"><span className="bg-gradient-to-r from-post to-post bg-[length:0_2px] bg-[0_100%] bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_2px]">{label}</span></a></li>)}</ul></div>
          ))}
          <div className="col-span-2 sm:col-span-3 lg:col-span-1"><h2 className="!font-sans text-base !font-medium !tracking-normal text-[#a9b7b5]">Built with</h2>
            <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">{partners(status).map((p, i) => <li key={p.id} className={i ? "" : "col-span-2"}><a href={SITES[p.id]} target="_blank" rel="noreferrer" className="group flex min-h-16 items-center gap-3 rounded-xl px-3.5 font-medium leading-tight transition-transform hover:-translate-y-1" style={{ background: p.paper, color: p.ink }}><img src={`/logos/${p.logo}`} alt="" className="size-7 shrink-0 object-contain mix-blend-multiply" />{p.name}<ArrowUpRight size={16} className="ml-auto shrink-0 opacity-60 group-hover:opacity-100" aria-hidden="true" /></a></li>)}</ul></div>
        </nav>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t border-white/15 pt-7">
          <a href="#/" aria-label="Postie, first page" className="logo flex items-center gap-2.5 font-title text-[1.071rem] leading-none tracking-[-0.035em]"><img src="/postie.svg" alt="" className="size-9 rounded-[0.65rem] ring-1 ring-white/20" />Postie</a>
          <p className="max-w-[68ch] flex-[1_1_20rem] text-[0.875rem] text-[#a9b7b5]">Postie can be wrong, so check important dates and amounts. It doesn't give legal, medical or financial advice, and it never sends or pays anything for you.</p>
          <div className="flex flex-wrap gap-2.5"><button type="button" aria-pressed={festive} className="btn btn-night" onClick={() => setFestive(!festive)}><Snowflake size={17} />{festive ? "Stop the snow" : "Let it snow"}</button><Movement className="btn btn-night" /></div>
        </div>
        <p className="mt-7 flex flex-wrap justify-between gap-x-8 gap-y-1 text-[0.875rem] text-[#a9b7b5]"><Small now={now} /></p>
      </div>
    </footer>
  );
}
