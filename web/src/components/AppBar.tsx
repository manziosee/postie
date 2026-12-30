import { Menu, Mic, Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Notice, Overview } from "../api.ts";
import { useWords } from "../words.ts";
import { Bell } from "./Bell.tsx";
import { isMac } from "./Search.tsx";
import { Sidebar } from "./Sidebar.tsx";
import { UserMenu } from "./UserMenu.tsx";

/** The slim bar above every logged-in page: search, what needs you, and a way to talk to Postie. */
export function AppBar({ page, data, notices, onSearch, onTalk, onLogout, refresh }: { page: string; data: Overview; notices: Notice[] | null; onSearch: () => void; onTalk: () => void; onLogout: () => void; refresh: () => Promise<void> }) {
  const t = useWords(), drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => { drawer.current?.close(); }, [page]);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#f4f5f0]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[84rem] items-center gap-2 px-[clamp(1rem,2.4vw,2rem)] sm:gap-2.5">
        <button type="button" aria-label="Open menu" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-ink/5 lg:hidden" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
        <button type="button" aria-keyshortcuts="Control+K Meta+K" onClick={onSearch} className="flex min-h-11 min-w-0 max-w-md flex-1 items-center gap-2.5 rounded-lg bg-white px-3 text-left text-[0.9rem] text-soft shadow-[inset_0_0_0_1px_#c9cdc3] transition-shadow hover:shadow-[inset_0_0_0_1.5px_#57615f]"><Search size={17} className="shrink-0" aria-hidden="true" /><span className="truncate">{t("Search")}</span><kbd className="ml-auto shrink-0 rounded-md bg-ice px-2 py-0.5 font-sans text-[0.75rem] max-sm:hidden">{isMac ? "⌘ K" : "Ctrl K"}</kbd></button>
        <div className="ml-auto"><Bell notices={notices} today={data.today} /></div>
        <button type="button" aria-label={t("Talk to Postie")} className="btn btn-main shrink-0 !rounded-lg !px-3.5 text-[0.9rem]" onClick={onTalk}><Mic size={17} /><span className="max-sm:hidden">{t("Talk to Postie")}</span></button>
        <UserMenu data={data} refresh={refresh} onLogout={onLogout} />
      </div>
      <dialog ref={drawer} aria-label="Menu" onClick={(e) => { const t = e.target as Element; if (t === drawer.current || t.closest("a")) drawer.current?.close(); }} className="m-0 h-dvh max-h-none w-[17rem] max-w-[85vw] bg-[#fbfbf9] backdrop:bg-deep/60">
        <button type="button" aria-label="Close menu" className="absolute right-2.5 top-3 z-10 grid size-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => drawer.current?.close()}><X size={20} /></button>
        <Sidebar page={page} data={data} onLogout={onLogout} />
      </dialog>
    </header>
  );
}
