import { Bell, Menu, Mic, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { count, type Overview } from "../api.ts";
import { whatNow } from "../pages/Home.tsx";
import { Sidebar } from "./Sidebar.tsx";

/** The slim bar above every logged-in page: search, what needs you, and a way to talk to Postie. */
export function AppBar({ page, data, onTalk, onLogout }: { page: string; data: Overview; onTalk: () => void; onLogout: () => void }) {
  const [words, setWords] = useState(""), [bell, setBell] = useState(false), drawer = useRef<HTMLDialogElement>(null), box = useRef<HTMLDivElement>(null);
  const urgent = data.cases.filter((c) => c.state === "needs_you" || c.state === "overdue");
  useEffect(() => { drawer.current?.close(); setBell(false); }, [page]);
  useEffect(() => {
    if (!bell) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setBell(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setBell(false); };
    addEventListener("pointerdown", away); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); };
  }, [bell]);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#f4f5f0]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[84rem] items-center gap-2 px-[clamp(1rem,2.4vw,2rem)] sm:gap-2.5">
        <button type="button" aria-label="Open menu" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-ink/5 lg:hidden" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
        <form role="search" className="relative min-w-0 max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); if (words.trim()) { location.hash = `#/ask/${encodeURIComponent(words.trim())}`; setWords(""); } }}><label htmlFor="app-search" className="sr-only">Search your letters</label><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" aria-hidden="true" /><input id="app-search" value={words} maxLength={300} onChange={(e) => setWords(e.target.value)} placeholder="Search your letters" className="field !min-h-11 !rounded-lg !py-1.5 !pl-9.5 text-[0.9rem] !shadow-[inset_0_0_0_1px_#c9cdc3]" /></form>
        <div ref={box} className="relative ml-auto"><button type="button" aria-expanded={bell} aria-label={urgent.length ? `${count(urgent.length, "case")} for you` : "Nothing needs you"} onClick={() => setBell(!bell)} className="relative grid size-11 place-items-center rounded-lg bg-white shadow-[inset_0_0_0_1px_#c9cdc3] hover:bg-ice"><Bell size={18} />{urgent.length > 0 && <i className="absolute right-2.5 top-2.5 size-2 rounded-full bg-post ring-2 ring-white" />}</button>
          {bell && <div className="drop absolute right-0 top-13 z-20 w-[min(19rem,calc(100vw-2rem))] rounded-xl bg-white p-1.5 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_24px_40px_-18px_rgb(23_32_31/0.45)]">{urgent.length ? urgent.map((c) => <a key={c.id} href={`#/case/${c.id}`} className="block rounded-lg px-3 py-2 hover:bg-ice"><strong className="block font-semibold">{c.title}</strong><span className="text-[0.875rem] text-soft">{whatNow(c, data.today)}</span></a>) : <p className="p-3 text-soft">Nothing needs you right now.</p>}</div>}</div>
        <button type="button" aria-label="Talk to Postie" className="btn btn-main shrink-0 !rounded-lg !px-3.5 text-[0.9rem]" onClick={onTalk}><Mic size={17} /><span className="max-sm:hidden">Talk to Postie</span></button>
      </div>
      <dialog ref={drawer} aria-label="Menu" onClick={(e) => { const t = e.target as Element; if (t === drawer.current || t.closest("a")) drawer.current?.close(); }} className="m-0 h-dvh max-h-none w-[17rem] max-w-[85vw] bg-[#fbfbf9] backdrop:bg-deep/60">
        <button type="button" aria-label="Close menu" className="absolute right-2.5 top-3 z-10 grid size-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => drawer.current?.close()}><X size={20} /></button>
        <Sidebar page={page} data={data} onLogout={onLogout} />
      </dialog>
    </header>
  );
}
