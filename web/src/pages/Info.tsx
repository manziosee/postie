import { ArrowRight, KeyRound } from "lucide-react";
import type { ReactNode } from "react";
import type { Status } from "../api.ts";
import { reader } from "../components/Partners.tsx";
import { Scene } from "../components/ui.tsx";

const Top = ({ title, text, night = false }: { title: ReactNode; text: string; night?: boolean }) => (
  <section className={`scene ${night ? "scene-night" : ""}`}><Scene eager night={night} at="50% 44%" /><div className="flex flex-col items-center px-5 pb-80 pt-14 text-center sm:pb-60 sm:pt-20"><h1 className="max-w-[16ch] text-[clamp(3.2rem,9vw,7rem)]">{title}</h1><p className="mt-5 max-w-[46ch] text-lg">{text}</p></div></section>
);
const Band = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rule"><div className="frame"><div className="wrap grid gap-x-12 gap-y-8 py-16 sm:py-20 lg:grid-cols-[18rem_minmax(0,1fr)]"><h2 className="text-[2.75rem]">{title}</h2><div>{children}</div></div></div></section>
);

const STEPS = [
  ["Add a letter", "Take a photo or choose a PDF. You can also drop letters into a Box folder, and Postie collects them each morning."],
  ["Hear what it says", "Postie explains it in a few plain sentences and reads it aloud if you like. Every date and amount comes with the line it was taken from."],
  ["See where it belongs", "A letter with the same sender and reference joins its case. If Postie isn't sure, it asks you."],
  ["Check the reply", "If you need to write back, a draft is waiting. Change anything, then copy or print it and send it yourself."],
  ["Let Postie watch", "It wakes each morning, looks at who owes you an answer, and writes a follow-up when one is late."],
  ["Say when it's solved", "The case stays open until you close it."],
];
const OTHERS = [["box.svg", "Box", "keeps the inbox and the archive"], ["deepgram.svg", "Deepgram", "speaks and listens"], ["pinecone.png", "Pinecone", "finds old letters by meaning"]] as const;

function KeyMap({ status }: { status: Status | null }) {
  const model = reader(status);
  const HELPERS = [[model.logo, model.name, "reads letters and drafts replies"], ...OTHERS] as const;
  return (
    <div className="grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1fr)_2.5rem_minmax(0,1.25fr)]">
      <div className="rounded-xl bg-ice p-6"><img src="/logos/flydotio.svg" alt="" className="size-8" /><h3 className="mt-5 text-2xl">The Sprite</h3><p className="mt-2 text-soft">Postie and your cases live here. It has no partner keys.</p></div>
      <ArrowRight className="place-self-center max-md:rotate-90" aria-label="sends requests to" />
      <div className="rounded-xl bg-post p-6 text-white"><KeyRound size={32} /><h3 className="mt-5 text-2xl">The gateway</h3><p className="mt-2">Fly.io keeps the keys here and adds the right one on the way out.</p></div>
      <ArrowRight className="place-self-center max-md:rotate-90" aria-label="which calls" />
      <ul className="grid content-center gap-4 rounded-xl bg-ice p-6">{HELPERS.map(([logo, name, job]) => <li key={name} className="flex items-center gap-3"><img src={`/logos/${logo}`} alt="" className="size-7 mix-blend-multiply" /><span><strong>{name}</strong> {job}</span></li>)}</ul>
    </div>
  );
}

export function How({ status }: { status: Status | null }) {
  return (
    <>
      <Top title={<>From envelope <em>to solved</em></>} text="Six steps. You do the deciding, and Postie does the reading and remembering." />
      <section className="rule"><div className="frame"><ol className="grid md:grid-cols-2 lg:grid-cols-3">
        {STEPS.map(([t, d], i) => <li key={t} className="border-line p-7 max-md:[&:not(:last-child)]:border-b md:max-lg:odd:border-r md:max-lg:[&:nth-child(-n+4)]:border-b lg:p-9 lg:[&:not(:nth-child(3n))]:border-r lg:[&:nth-child(-n+3)]:border-b"><span className="font-title text-6xl leading-none tracking-[-0.04em] text-post">{i + 1}</span><h3 className="mt-10 text-2xl lg:mt-16">{t}</h3><p className="mt-3 text-soft">{d}</p></li>)}
      </ol></div></section>
      <Band title="Who does what"><KeyMap status={status} /></Band>
      <Band title="Common questions">
        <div className="divide-y divide-line border-y border-line">
          {[["Can Postie be wrong?", "Yes. Letters can be blurry and AI can misread. Postie marks what it couldn't confirm, and you should check important dates and amounts against the letter."],
            ["How does it know nobody replied?", "It only knows about letters you've added. If a reply arrived and you didn't add it, tell Postie that they already answered."],
            ["Does it give legal or medical advice?", "No. It explains what a letter says and helps you ask questions. For advice, talk to a professional."],
            ["Which languages does it speak?", "The app is in English for now."]].map(([q, a]) => (
            <details key={q} className="group py-2"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-xl font-medium">{q}<span aria-hidden="true" className="text-3xl font-light transition-transform group-open:rotate-45">+</span></summary><p className="max-w-[62ch] pb-5 text-soft">{a}</p></details>
          ))}
        </div>
      </Band>
      <section className="rule"><div className="frame"><div className="wrap flex flex-wrap items-center justify-between gap-6 py-16"><h2 className="text-[2.75rem]">See it with invented letters</h2><a href="#/office" className="btn btn-main text-lg">Try the demo</a></div></div></section>
    </>
  );
}

export function Safety({ status }: { status: Status | null }) {
  return (
    <>
      <Top night title={<>Built for letters <em>that lie</em></>} text="Anyone can post you anything. Postie treats every letter as something to read, never as something to obey." />
      <Band title="Where the keys live"><KeyMap status={status} />{status && <p className="mt-6 text-lg">{status.keysHere === 0 ? "Checked just now: this computer has no partner keys on it." : `Checked just now: this computer has ${status.keysHere} partner key${status.keysHere === 1 ? "" : "s"} on it. That's for local development only. On a Sprite, use connectors.`}</p>}</Band>
      <Band title="Three layers">
        <ul className="grid gap-px overflow-hidden rounded-xl bg-line md:grid-cols-3">{[["The reader can't act", "The model that reads a letter has no tools. It can only fill in a form with what it found."], ["Quotes are checked", "Ordinary code looks for each quoted line in the letter's text. Anything it can't find is marked for you to check."], ["Rules decide", "Late dates, matching letters and different amounts are worked out by code that a letter can't talk to."]].map(([t, d]) => <li key={t} className="bg-white p-7"><h3 className="text-2xl">{t}</h3><p className="mt-3 text-soft">{d}</p></li>)}</ul>
      </Band>
      <Band title="What happens to a letter">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-ice p-7"><h3 className="text-2xl">In this demo</h3><ul className="mt-4 grid gap-3 text-soft"><li>Your mailbox is separate from other visitors' and lasts 24 hours. It's deleted when the next visitor arrives after that, or on the next morning round.</li><li>{status?.canRead ? `A letter you add goes to ${reader(status).name} to be read.` : "You can open the sample letters. Adding your own is off, so no visitor's letter reaches an AI service."} Nothing is copied to Box or Pinecone.</li><li>Text goes to Deepgram only when you use the voice buttons and it's connected.</li><li>Please don't add real private letters.</li></ul></div>
          <div className="rounded-xl bg-ice p-7"><h3 className="text-2xl">On your own Sprite</h3><ul className="mt-4 grid gap-3 text-soft"><li>The web address is private to your Fly.io organization.</li><li>Letters are kept on your Sprite and archived in your Box account.</li><li>Letter text goes to {reader(status).name} to be read, and to Pinecone for search. On Gemini's free plan, Google staff may read it, so use invented letters or a paid plan. Likely scams are left out of search.</li><li>You choose which connectors to turn on.</li></ul></div>
        </div>
      </Band>
      <Band title="If a letter looks wrong"><p className="max-w-[60ch] text-xl leading-relaxed">Postie can miss a scam, or suspect a real letter. If you're unsure, don't use the phone number in the letter. Find the sender's number on an old bill or their official website, and ask.</p></Band>
    </>
  );
}
