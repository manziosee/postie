import { ArrowUpRight, FileText, Folder, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { count, get, niceDate } from "../api.ts";
import { Section } from "./Boxes.tsx";
import { Problem } from "./ui.tsx";

const QUESTIONS = [["live", "How do I prove where I live?"], ["trip", "When am I going away?"], ["shop", "Is my online shop working?"], ["hired", "Who wants to hire me?"], ["mistake", "Which company got my numbers wrong and paid me back?"]] as const;
interface Found { question: string; ms: number; matches: { title: string; sender: string; explanation: string; score: number }[] }
interface Shelf { folder: string; cases: { name: string; files: { id: string; name: string; size: number; added: string }[] }[] }

const Head = ({ logo, name, text }: { logo: string; name: string; text: string }) => <div className="flex items-center gap-4"><img src={`/logos/${logo}`} alt="" className="size-11 shrink-0 object-contain mix-blend-multiply" /><div><h3 className="text-lg">{name}</h3><p className="leading-snug text-ink/75">{text}</p></div></div>;

function ByMeaning() {
  const [asked, setAsked] = useState<string | null>(null), [found, setFound] = useState<Found | null>(null), [error, setError] = useState<string | null>(null), turn = useRef(0);
  const ask = async (id: string) => {
    const mine = ++turn.current; setAsked(id); setFound(null); setError(null);
    try { const f = await get<Found>(`/api/showcase/pinecone?question=${id}`); if (mine === turn.current) setFound(f); } catch (e) { if (mine === turn.current) setError((e as Error).message); }
  };
  const [best, ...others] = found?.matches ?? [];
  return (
    <div className="box min-w-0 bg-[#e9e4d2]"><Head logo="pinecone.png" name="Pinecone finds it by meaning" text="Choose a question. The letters use different words." />
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Questions">{QUESTIONS.map(([id, q]) => <button key={id} type="button" aria-pressed={asked === id} onClick={() => void ask(id)} className={`min-h-11 rounded-full px-4 py-2 text-left text-[0.875rem] font-medium leading-tight transition-colors ${asked === id ? "bg-ink text-white" : "bg-white hover:bg-[#fffdf6]"}`}>{q}</button>)}</div>
      <div className="mt-5" aria-live="polite">
        {error ? <Problem>{error}</Problem> : !asked ? <p className="flex items-center gap-2.5 text-ink/75"><Search size={18} aria-hidden="true" />The best letter appears here.</p> : !best ? <p className="text-ink/75">Searching…</p>
          : <><article className="drop paper rounded-xl p-4"><p className="text-[0.8125rem] text-soft">Best match, from {best.sender}</p><h4 className="mt-0.5 font-title font-semibold">{best.title}</h4><p className="mt-1.5 leading-snug">{best.explanation}</p></article>
            <p className="mt-3 text-[0.875rem] text-ink/75">Next closest: {others.map((o) => o.title).join(", ")}. Pinecone answered in {found!.ms} ms.</p></>}
      </div></div>
  );
}

function InBox() {
  const [shelf, setShelf] = useState<Shelf | null>(null), [error, setError] = useState<string | null>(null), [open, setOpen] = useState<{ id: string; name: string; text: string | null } | null>(null), wanted = useRef("");
  useEffect(() => { let here = true; get<Shelf>("/api/showcase/box").then((s) => here && setShelf(s), (e: Error) => here && setError(e.message)); return () => { here = false; }; }, []);
  const read = async (id: string, name: string) => {
    wanted.current = id; setOpen({ id, name, text: null }); setError(null);
    try { const { text } = await get<{ text: string }>(`/api/showcase/box/${id}`); if (wanted.current === id) setOpen({ id, name, text }); } catch (e) { if (wanted.current === id) { setOpen(null); setError((e as Error).message); } }
  };
  return (
    <div className="box min-w-0 bg-[#cbdff8]"><Head logo="box.svg" name="Box keeps a folder for each case" text={shelf ? `The folder “${shelf.folder}”, read from a real Box account.` : "Opening the folder in Box…"} />
      {error && <div className="mt-4"><Problem>{error}</Problem></div>}
      {shelf && <ul className="mt-5 grid gap-3">{shelf.cases.map((k) => <li key={k.name}><p className="flex items-center gap-2 font-semibold"><Folder size={18} className="shrink-0 fill-[#0061d5] text-[#0061d5]" aria-hidden="true" /><span className="min-w-0 break-words">{k.name}</span><span className="ml-auto shrink-0 text-[0.8125rem] font-medium text-ink/70">{count(k.files.length, "letter")}</span></p>
        <ul className="mt-1 grid gap-1 pl-3">{k.files.map((f) => <li key={f.id}><button type="button" aria-expanded={open?.id === f.id} onClick={() => open?.id === f.id ? setOpen(null) : void read(f.id, f.name)} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-[0.875rem] transition-colors ${open?.id === f.id ? "bg-white" : "hover:bg-white/60"}`}><FileText size={16} className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{niceDate(f.name.slice(0, 10))}{f.name.slice(10).replace(/\.txt$/, "")}</span>{open?.id === f.id ? <X size={15} className="ml-auto shrink-0" aria-hidden="true" /> : <ArrowUpRight size={15} className="ml-auto shrink-0 opacity-50" aria-hidden="true" />}</button>
          {open?.id === f.id && <pre className="drop paper my-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl p-4 font-type text-[0.95rem] leading-relaxed" tabIndex={0} aria-label={f.name}>{open.text ?? "Fetching it from Box…"}</pre>}</li>)}</ul></li>)}</ul>}</div>
  );
}

/** Box and Pinecone answering live in the open demo, with the invented letters only. */
export const Showcase = () => (
  <Section title={<>See them <em>at work</em></>} text="Real answers from Box and Pinecone, through their connectors. They hold invented letters only. What visitors add or type never goes there.">
    <div className="grid items-start gap-4 lg:grid-cols-2"><ByMeaning /><InBox /></div>
  </Section>
);
