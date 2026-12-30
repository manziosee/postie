import { Bird as BirdIcon, Briefcase, CalendarDays, CircleHelp, CornerDownLeft, Folder, Gift, Inbox, LayoutDashboard, LayoutGrid, Mail, MessageCircleQuestion, Mic, NotebookPen, Radio, Search as Glass, Server, Settings, ShieldCheck, ShieldQuestion, Store, Sunrise, Gamepad2, AlarmClock, FileSearch, LifeBuoy, ZoomIn, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { get, niceDate, type ListedLetter, type Overview } from "../api.ts";
import { useWords } from "../words.ts";

interface Hit { group: string; title: string; hint: string; icon: LucideIcon; words: string; go: () => void }
const to = (hash: string) => () => { location.hash = hash; };
export const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Ctrl+K: pages, cases, dates and letters in one box. It looks in the browser, so no AI is asked until the last line is chosen. */
export function SearchBox({ data, onClose, onTalk, onRadio, onWatch }: { data: Overview; onClose: () => void; onTalk: () => void; onRadio: () => void; onWatch: () => void }) {
  const t = useWords(), dialog = useRef<HTMLDialogElement>(null), list = useRef<HTMLUListElement>(null);
  const [words, setWords] = useState(""), [at, setAt] = useState(0), [letters, setLetters] = useState<ListedLetter[]>([]), mine = data.mode !== "demo";
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    get<{ letters: ListedLetter[] } | ListedLetter[]>("/api/letters").then((r) => setLetters(Array.isArray(r) ? r : r.letters), () => {});
  }, []);
  const all = useMemo<Hit[]>(() => {
    const page = (title: string, id: string, icon: LucideIcon, more = ""): Hit => ({ group: "Go to", title: t(title), hint: "", icon, words: `${title} ${more}`, go: to(`#/${id}`) });
    const act = (title: string, icon: LucideIcon, go: () => void, more: string): Hit => ({ group: "Do", title: t(title), hint: "", icon, words: `${title} ${more}`, go });
    return [
      act("Talk to Postie", Mic, onTalk, "voice speak ask"), act("Play Postie Radio", Radio, onRadio, "news listen morning show"), act("Watch Postie work", Sunrise, onWatch, "morning round"),
      ...(mine ? [page("Dashboard", "dashboard", LayoutDashboard, "home")] : []), page("Post office", mine ? "office" : "demo", Store, "cases pigeonholes"), page("Letters", "letters", Mail), page("Dates", "dates", CalendarDays, "calendar meetings deadlines"), page("Diary", "diary", NotebookPen),
      page("Boards", "boards", LayoutGrid, "overview new"), page("Jobs", "jobs", Briefcase, "interview offer application"), page("Services", "services", Server, "uptime github down website"), page("Money", "money", Wallet, "bills pay subscription renewal"), page("Sunday letter", "weekly", BirdIcon, "week summary"), page("Ugly sweater", "sweater", Gift, "christmas knit"),
      page("Ask Postie", "ask", MessageCircleQuestion, "question"), ...(mine ? [page("Connect email", "connect", Inbox, "gmail telegram whatsapp"), page("Settings", "settings", Settings, "language account password")] : []), page("How it works", "how", CircleHelp), page("Safety", "safety", ShieldCheck, "privacy scam"), page("Scam check", "check", ShieldQuestion, "fraud suspicious message"), page("Check before I sign", "sign", FileSearch, "contract agreement lease terms"), page("I already sent money", "rescue", LifeBuoy, "scam bank refund help paid"), page("Big and simple", "simple", ZoomIn, "large text old easy accessibility"), page("Real or scam?", "game", Gamepad2, "play quiz"), page("Awake or asleep", "awake", AlarmClock, "wake sprite morning 07:00"),
      ...data.cases.map((c): Hit => ({ group: "Cases", title: c.title, hint: c.sender, icon: Folder, words: `${c.title} ${c.sender} ${c.reference ?? ""} ${c.action ?? ""}`, go: to(`#/case/${c.id}`) })),
      ...data.agenda.map((e): Hit => ({ group: "Dates", title: e.what, hint: [niceDate(e.date), e.time].filter(Boolean).join(", "), icon: CalendarDays, words: `${e.what} ${e.place ?? ""} ${e.sender} ${niceDate(e.date)}`, go: to(`#/case/${e.caseId}`) })),
      ...letters.map((l): Hit => ({ group: "Letters", title: l.title, hint: `${l.sender}, ${niceDate(l.date)}`, icon: Mail, words: `${l.title} ${l.sender} ${l.summary} ${l.body}`, go: to(`#/case/${l.caseId}`) })),
    ];
  }, [data, letters, mine, t, onTalk, onRadio, onWatch]);
  const asked = plain(words.trim()).split(/\s+/).filter(Boolean), seen: Record<string, number> = {};
  const match = all.map((h) => ({ h, title: plain(h.title), words: plain(`${h.title} ${h.words}`) })).filter((x) => asked.every((w) => x.words.includes(w)));
  // A group with the words in a title comes before one where they are only in the text.
  const named = new Set(match.filter((x) => asked.every((w) => x.title.includes(w))).map((x) => x.h.group));
  const found = match.sort((x, y) => Number(named.has(y.h.group)) - Number(named.has(x.h.group)))
    .filter((x) => (seen[x.h.group] = (seen[x.h.group] ?? 0) + 1) <= (asked.length ? 6 : x.h.group === "Go to" ? 8 : x.h.group === "Letters" || x.h.group === "Dates" ? 0 : 4)).map((x) => x.h);
  const hits: Hit[] = words.trim() ? [...found, { group: "Ask", title: `Ask Postie: “${words.trim()}”`, hint: "", icon: MessageCircleQuestion, words: "", go: to(`#/ask/${encodeURIComponent(words.trim())}`) }] : found;
  const here = Math.min(at, hits.length - 1);
  useEffect(() => { list.current?.querySelector(`#hit-${here}`)?.scrollIntoView({ block: "nearest" }); }, [here]);
  const choose = (h: Hit | undefined) => { if (!h) return; dialog.current?.close(); h.go(); };
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={t("Search")} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }} className="mx-auto mb-auto mt-[max(1rem,12dvh)] w-[min(38rem,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-deep/60 backdrop:backdrop-blur-sm">
      <div className="flex items-center gap-3 border-b border-line px-4"><Glass size={19} className="shrink-0 text-soft" aria-hidden="true" />
        <input autoFocus role="combobox" aria-expanded="true" aria-controls="hits" aria-activedescendant={hits.length ? `hit-${here}` : undefined} aria-label="Search pages, cases, dates and letters" placeholder="Search pages, cases, dates and letters" maxLength={300} value={words} className="min-h-14 min-w-0 flex-1 bg-transparent outline-none placeholder:text-soft"
          onChange={(e) => { setWords(e.target.value); setAt(0); }} onKeyDown={(e) => { const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (by) { e.preventDefault(); setAt((here + by + hits.length) % hits.length); } else if (e.key === "Enter") { e.preventDefault(); choose(hits[here]); } }} />
        <button type="button" onClick={() => dialog.current?.close()} className="min-h-9 rounded-md bg-ice px-2.5 text-[0.8125rem] text-soft">Esc</button></div>
      <ul ref={list} id="hits" role="listbox" aria-label="Results" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">{hits.map((h, i) => (
        <li key={`${h.group}${i}`} role="presentation">{h.group !== hits[i - 1]?.group && <p role="presentation" className="px-3 pb-1 pt-2.5 text-[0.8125rem] text-soft">{h.group}</p>}
          <div id={`hit-${i}`} role="option" aria-selected={i === here} onPointerMove={() => setAt(i)} onClick={() => choose(h)} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ${i === here ? "bg-ink text-white" : ""}`}><h.icon size={18} className="shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 truncate font-medium">{h.title}</span>{h.hint && <span className={`max-w-[45%] shrink-0 truncate text-[0.875rem] ${i === here ? "text-[#c3cfcd]" : "text-soft"}`}>{h.hint}</span>}{i === here && <CornerDownLeft size={15} className="shrink-0 opacity-70" aria-hidden="true" />}</div></li>))}</ul>
    </dialog>
  );
}
