import { CalendarDays, CircleHelp, FileSearch, Gamepad2, LayoutGrid, LayoutDashboard, LifeBuoy, LogIn, Mail, Menu, MessageCircleQuestion, NotebookPen, Plug, Search, UserPlus, ShieldCheck, ShieldQuestion, Store, X, ZoomIn, type LucideIcon } from "lucide-react";
import type { Mode, Notice } from "../api.ts";
import { Bell } from "./Bell.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Item = { id: string; label: string; hint: string; icon: LucideIcon };
const DEMO: Item = { id: "demo", label: "Demo", hint: "Try it with invented letters", icon: Store };
const OFFICE: Item = { id: "demo", label: "Post office", hint: "Every problem in its pigeonhole", icon: Store };
const LETTERS: Item = { id: "letters", label: "Letters", hint: "Everything you've received and sent", icon: Mail };
const DATES: Item = { id: "dates", label: "Dates", hint: "What's due, and what they owe you", icon: CalendarDays };
const ASK: Item = { id: "ask", label: "Ask Postie", hint: "Find what a letter said", icon: MessageCircleQuestion };
const DIARY: Item = { id: "diary", label: "Diary", hint: "What Postie did while you were away", icon: NotebookPen };
const BOARDS: Item = { id: "boards", label: "Boards", hint: "Jobs, money, services and radio", icon: LayoutGrid };
const GAME: Item = { id: "game", label: "Real or scam?", hint: "A one-minute game", icon: Gamepad2 };
const CHECK: Item = { id: "check", label: "Scam check", hint: "Paste a message that worries you", icon: ShieldQuestion };
const SIGN: Item = { id: "sign", label: "Check before I sign", hint: "The costly sentences in a contract", icon: FileSearch };
const RESCUE: Item = { id: "rescue", label: "I already sent money", hint: "What to do first after a scam", icon: LifeBuoy };
const SIMPLE: Item = { id: "simple", label: "Big and simple", hint: "Large words and three buttons", icon: ZoomIn };
const HOW: Item = { id: "how", label: "How it works", hint: "From envelope to solved", icon: CircleHelp };
const SAFETY: Item = { id: "safety", label: "Safety", hint: "Scams, keys and your privacy", icon: ShieldCheck };
const CONNECTIONS: Item = { id: "connections", label: "Connections", hint: "The services that help", icon: Plug };
const DASHBOARD: Item = { id: "dashboard", label: "Dashboard", hint: "Everything at a glance", icon: LayoutDashboard };
const REGISTER: Item = { id: "register", label: "Make your own", hint: "Your letters, only for you", icon: UserPlus };
const LOGIN: Item = { id: "login", label: "Log in", hint: "Open your own post office", icon: LogIn };

/** The bar above the website and the open demo. Logged-in pages have their own, in AppBar.tsx. */
export function Header({ page, demo, mode, notices, today, onSearch }: { page: string; demo: boolean; mode: Mode | undefined; notices: Notice[] | null; today: string; onSearch: () => void }) {
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const bar = useRef<HTMLElement>(null), row = useRef<HTMLElement>(null), stripe = useRef<HTMLElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const current = page === "case" || page === "call" ? "demo" : ["jobs", "services", "money", "weekly", "sweater"].includes(page) ? "boards" : page;
  const mine = mode === "account" || mode === "personal";
  const own = mine ? [DASHBOARD] : [LOGIN, REGISTER];
  const links = demo ? [OFFICE, BOARDS, LETTERS, DATES, DIARY, ASK] : [DEMO, GAME, HOW, SAFETY, CONNECTIONS].filter((l) => !mine || l !== DEMO);
  const groups: [string, Item[]][] = demo ? [["The demo", links], ["Postie", [...own, SIMPLE, CHECK, SIGN, RESCUE, GAME, HOW, SAFETY]]] : [["Postie", [...links, SIMPLE]], ["Stay safe", [CHECK, SIGN, RESCUE]], ["Your own post office", own]];

  useEffect(() => setMenu(false), [page]);
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); toggle.current?.focus(); } };
    const away = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) setMenu(false); };
    addEventListener("keydown", key); addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", away); };
  }, [menu]);

  // The highlight slides to the link under the pointer, then back to the current page.
  useLayoutEffect(() => {
    const place = () => { const a = row.current?.querySelector<HTMLElement>(`[data-id="${hover ?? current}"]`); setPill(a?.offsetWidth ? { left: a.offsetLeft, width: a.offsetWidth } : null); };
    place();
    const watch = new ResizeObserver(place);
    if (row.current) watch.observe(row.current);
    return () => watch.disconnect();
  }, [hover, current, demo]);

  // The airmail stripe grows as the page is read.
  useEffect(() => {
    const read = () => { const all = document.documentElement.scrollHeight - innerHeight; if (stripe.current) stripe.current.style.transform = `scaleX(${all > 0 ? Math.min(1, scrollY / all) : 0})`; };
    read();
    addEventListener("scroll", read, { passive: true }); addEventListener("resize", read);
    return () => { removeEventListener("scroll", read); removeEventListener("resize", read); };
  }, [page]);

  return (
    <header ref={bar} className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
      <div className="relative mx-auto max-w-[70rem]">
        <div className="relative flex h-16 items-center gap-2 rounded-2xl bg-[#fffef9]/90 pl-4 pr-2 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_14px_34px_-20px_rgb(23_32_31/0.55)] backdrop-blur-xl sm:pl-5">
          <a href="#/" aria-label="Postie, first page" className="logo flex shrink-0 items-center gap-2.5 font-title text-[1.071rem] leading-none tracking-[-0.035em]"><img src="/postie.svg" alt="" className="size-9 rounded-[0.65rem]" />Postie</a>{demo && <span className="rounded-md bg-[#f7dfa8] px-2 py-0.5 text-[0.8125rem] font-semibold max-sm:hidden">Demo</span>}
          <nav ref={row} aria-label="Main" className="relative ml-4 hidden items-center lg:flex" onPointerLeave={() => setHover(null)}>
            {pill && <i aria-hidden="true" className="absolute inset-y-0 left-0 rounded-xl bg-ink/[0.08] transition-[transform,width] duration-300 ease-out" style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
            {links.map((l) => <a key={l.id} data-id={l.id} href={`#/${l.id}`} aria-current={current === l.id ? "page" : undefined} onPointerEnter={() => setHover(l.id)} className={`relative inline-flex min-h-11 items-center rounded-xl px-3.5 font-medium transition-colors ${current === l.id ? "text-ink" : "text-soft hover:text-ink"}`}>{l.label}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">{demo && <><button type="button" aria-label="Search" aria-keyshortcuts="Control+K Meta+K" title="Search (Ctrl K)" onClick={onSearch} className="grid size-11 place-items-center rounded-lg hover:bg-ink/5"><Search size={19} /></button><Bell notices={notices} today={today} /></>}{mode === "demo" && !demo && <a href="#/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-3.5 font-medium hover:bg-ink/5 max-sm:hidden">Log in</a>}
            {mode && <a href={mine ? "#/dashboard" : "#/register"} className="btn btn-main whitespace-nowrap !rounded-xl !px-4">{mine ? "My dashboard" : demo ? <><span className="sm:hidden">Sign up</span><span className="max-sm:hidden">Make your own</span></> : "Sign up"}</a>}</div>
          <button ref={toggle} type="button" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-ink/5 lg:hidden" aria-expanded={menu} aria-controls="menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
          <i ref={stripe} aria-hidden="true" className="airmail absolute inset-x-3 bottom-0 h-[3px] origin-left rounded-full" style={{ transform: "scaleX(0)" }} />
        </div>
        {menu && (
          <nav id="menu" aria-label="Menu" className="drop absolute inset-x-0 top-[calc(100%+0.5rem)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl bg-[#fffef9] p-3 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_30px_50px_-20px_rgb(23_32_31/0.5)] lg:hidden">
            <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">{groups.map(([title, items]) => (
              <div key={title}><p className="px-3 pb-1 pt-2 text-[0.875rem] text-soft">{title}</p>
                <ul>{items.map((l) => <li key={l.id}><a href={`#/${l.id}`} onClick={() => setMenu(false)} aria-current={current === l.id ? "page" : undefined} className={`flex min-h-14 items-center gap-3.5 rounded-xl px-3 py-1.5 ${current === l.id ? "bg-ink/[0.08]" : "hover:bg-ink/5"}`}><l.icon size={22} className="shrink-0 text-post" aria-hidden="true" /><span className="leading-tight"><strong className="block font-semibold">{l.label}</strong><span className="text-[0.875rem] text-soft">{l.hint}</span></span></a></li>)}</ul></div>
            ))}</div>
          </nav>
        )}
      </div>
    </header>
  );
}
