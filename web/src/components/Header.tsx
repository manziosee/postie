import { CalendarDays, CircleHelp, Inbox, LayoutDashboard, LogIn, Mail, Menu, MessageCircleQuestion, NotebookPen, Plug, Settings, ShieldCheck, Store, X, type LucideIcon } from "lucide-react";
import type { Mode } from "../api.ts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Item = { id: string; label: string; hint: string; icon: LucideIcon };
const OFFICE: Item = { id: "office", label: "Post office", hint: "Every problem in its pigeonhole", icon: Store };
const LETTERS: Item = { id: "letters", label: "Letters", hint: "Everything you've received and sent", icon: Mail };
const DATES: Item = { id: "dates", label: "Dates", hint: "What's due, and what they owe you", icon: CalendarDays };
const ASK: Item = { id: "ask", label: "Ask Postie", hint: "Find what a letter said", icon: MessageCircleQuestion };
const DIARY: Item = { id: "diary", label: "Diary", hint: "What Postie did while you were away", icon: NotebookPen };
const HOW: Item = { id: "how", label: "How it works", hint: "From envelope to solved", icon: CircleHelp };
const SAFETY: Item = { id: "safety", label: "Safety", hint: "Scams, keys and your privacy", icon: ShieldCheck };
const CONNECTIONS: Item = { id: "connections", label: "Connections", hint: "The services that help", icon: Plug };
const DASHBOARD: Item = { id: "dashboard", label: "Dashboard", hint: "Everything at a glance", icon: LayoutDashboard };
const CONNECT: Item = { id: "connect", label: "Connect email", hint: "Gmail, WhatsApp and pasted messages", icon: Inbox };
const SETTINGS: Item = { id: "settings", label: "Settings", hint: "Your name, your work and the look", icon: Settings };
const LOGIN: Item = { id: "login", label: "Log in", hint: "Open your own post office", icon: LogIn };

export function Header({ page, inApp, waiting, mode }: { page: string; inApp: boolean; waiting: number; mode: Mode | undefined }) {
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const bar = useRef<HTMLElement>(null), row = useRef<HTMLElement>(null), stripe = useRef<HTMLElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const current = page === "case" ? "office" : page;
  const mine = mode === "account" || mode === "personal";
  const links = inApp ? [DASHBOARD, OFFICE, LETTERS, DATES, DIARY, ASK] : [OFFICE, HOW, SAFETY, CONNECTIONS, ...(mode === "demo" ? [LOGIN] : [ASK])];
  const groups = [["Your mail", [DASHBOARD, OFFICE, LETTERS, DATES, DIARY, ASK, CONNECT]], ["About Postie", [...(mode === "demo" ? [LOGIN] : []), SETTINGS, HOW, SAFETY, CONNECTIONS]]] as const;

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
  }, [hover, current, inApp]);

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
        <div className="relative flex h-16 items-center gap-2 overflow-hidden rounded-2xl bg-[#fffef9]/90 pl-4 pr-2 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_14px_34px_-20px_rgb(23_32_31/0.55)] backdrop-blur-xl sm:pl-5">
          <a href="#/" aria-label="Postie, first page" className="logo flex items-center gap-2.5 font-title text-[1.75rem] leading-none tracking-[-0.035em]"><img src="/postie.svg" alt="" className="size-9 rounded-[0.65rem]" />Postie</a>
          <nav ref={row} aria-label="Main" className="relative ml-6 hidden items-center lg:flex" onPointerLeave={() => setHover(null)}>
            {pill && <i aria-hidden="true" className="absolute inset-y-0 left-0 rounded-xl bg-ink/[0.08] transition-[transform,width] duration-300 ease-out" style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
            {links.map((l) => <a key={l.id} data-id={l.id} href={`#/${l.id}`} aria-current={current === l.id ? "page" : undefined} onPointerEnter={() => setHover(l.id)} className={`relative inline-flex min-h-11 items-center rounded-xl px-4 font-medium transition-colors ${current === l.id ? "text-ink" : "text-soft hover:text-ink"}`}>{l.label}</a>)}
          </nav>
          <a href={mine && !inApp ? "#/dashboard" : "#/office"} className="btn btn-main ml-auto !min-h-12 whitespace-nowrap !rounded-xl !px-4 sm:!px-5">
            {inApp ? (waiting ? <><span className="grid size-6 place-items-center rounded-full bg-white text-[0.9rem] font-bold text-postdark">{waiting}</span>{waiting === 1 ? "needs you" : "need you"}</> : "All calm") : mine ? "My dashboard" : "Open the mailbag"}
          </a>
          <button ref={toggle} type="button" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-ink/5 lg:hidden" aria-expanded={menu} aria-controls="menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
          <i ref={stripe} aria-hidden="true" className="airmail absolute inset-x-0 bottom-0 h-[3px] origin-left" style={{ transform: "scaleX(0)" }} />
        </div>
        {menu && (
          <nav id="menu" aria-label="Menu" className="drop absolute inset-x-0 top-[calc(100%+0.5rem)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl bg-[#fffef9] p-3 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_30px_50px_-20px_rgb(23_32_31/0.5)] lg:hidden">
            <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">{groups.map(([title, items]) => (
              <div key={title}><p className="px-3 pb-1 pt-2 text-[0.95rem] text-soft">{title}</p>
                <ul>{items.map((l) => <li key={l.id}><a href={`#/${l.id}`} onClick={() => setMenu(false)} aria-current={current === l.id ? "page" : undefined} className={`flex min-h-14 items-center gap-3.5 rounded-xl px-3 py-1.5 ${current === l.id ? "bg-ink/[0.08]" : "hover:bg-ink/5"}`}><l.icon size={22} className="shrink-0 text-post" aria-hidden="true" /><span className="leading-tight"><strong className="block font-semibold">{l.label}</strong><span className="text-[0.95rem] text-soft">{l.hint}</span></span></a></li>)}</ul></div>
            ))}</div>
          </nav>
        )}
      </div>
    </header>
  );
}
