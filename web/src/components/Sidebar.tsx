import { ArrowUpRight, Bird, Briefcase, CalendarDays, CircleHelp, FileSearch, Gift, Inbox, LayoutDashboard, LifeBuoy, LogOut, Mail, MessageCircleQuestion, NotebookPen, PanelLeftClose, PanelLeftOpen, Server, Settings, ShieldCheck, ShieldQuestion, Store, Wallet, ZoomIn, type LucideIcon } from "lucide-react";
import type { Overview } from "../api.ts";
import { useWords } from "../words.ts";

type Item = [id: string, label: string, icon: LucideIcon];
const MAIN: Item[] = [["dashboard", "Dashboard", LayoutDashboard], ["office", "Post office", Store], ["letters", "Letters", Mail], ["dates", "Dates", CalendarDays], ["diary", "Diary", NotebookPen], ["ask", "Ask Postie", MessageCircleQuestion]];
const SAFE: Item[] = [["check", "Scam check", ShieldQuestion], ["sign", "Check before I sign", FileSearch], ["rescue", "I already sent money", LifeBuoy]];
const BOARDS: Item[] = [["jobs", "Jobs", Briefcase], ["services", "Services", Server], ["money", "Money", Wallet], ["weekly", "Sunday letter", Bird], ["sweater", "Ugly sweater", Gift]];
const MANAGE: Item[] = [["connect", "Connect email", Inbox], ["settings", "Settings", Settings], ["simple", "Big and simple", ZoomIn]];
const SITE: Item[] = [["how", "How it works", CircleHelp], ["safety", "Safety", ShieldCheck]];

/** The menu of a logged-in post office: always there on a computer, in a drawer on a phone. Folded, it shows only its icons. */
export function Sidebar({ page, data, onLogout, narrow = false, onFold }: { page: string; data: Overview; onLogout: () => void; narrow?: boolean; onFold?: () => void }) {
  const t = useWords(), current = page === "case" || page === "call" ? "office" : page, waiting = data.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length;
  const group = (title: string, items: Item[], away = false) => (
    <div className={narrow ? "border-t border-line pt-2 first:border-0 first:pt-0" : ""}><p className={narrow ? "sr-only" : "px-3 pb-1 text-[0.8125rem] text-soft"}>{t(title)}</p><ul className="grid gap-0.5">{items.map(([id, label, Icon]) => (
      <li key={id}><a href={`#/${id}`} title={narrow ? t(label) : undefined} className={`side-link ${narrow ? "relative justify-center !px-0" : ""}`} aria-current={current === id ? "page" : undefined}><Icon size={narrow ? 20 : 18} className="shrink-0" aria-hidden="true" /><span className={narrow ? "sr-only" : "whitespace-nowrap"}>{t(label)}</span>
        {id === "office" && waiting > 0 && <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-post px-1.5 font-num text-[0.7rem] font-bold text-white ${narrow ? "absolute right-0 top-0" : "ml-auto"}`}>{waiting}<span className="sr-only"> need you</span></span>}{away && !narrow && <ArrowUpRight size={15} className="ml-auto opacity-60" aria-hidden="true" />}</a></li>))}</ul></div>
  );
  return (
    <div className={`flex h-full flex-col overflow-y-auto overflow-x-hidden ${narrow ? "px-2.5 py-3.5" : "p-3.5"}`}>
      <div className={`flex items-center gap-1 pb-4 ${narrow ? "flex-col" : "justify-between"}`}><a href="#/dashboard" aria-label="Postie, your dashboard" className="logo flex items-center gap-2 px-2 py-1.5 font-title text-[1.19rem] leading-none tracking-[-0.03em]"><img src="/postie.svg" alt="" className="size-8 rounded-[0.55rem]" />{!narrow && "Postie"}</a>
        {onFold && <button type="button" aria-expanded={!narrow} aria-label={narrow ? "Unfold the menu" : "Fold the menu"} title={narrow ? "Unfold the menu" : "Fold the menu"} onClick={onFold} className="grid size-10 shrink-0 place-items-center rounded-lg text-soft hover:bg-ink/5 hover:text-ink">{narrow ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>}</div>
      <nav aria-label="Your post office" className={`grid ${narrow ? "gap-2" : "gap-5"}`}>{group("Your mail", MAIN)}{group("Stay safe", SAFE)}{group("Boards", BOARDS)}{group("Manage", MANAGE)}{group("Website", SITE, true)}</nav>
      <div className="mt-auto pt-5">
        <div className={`flex items-center gap-2.5 border-t border-line pt-3.5 ${narrow ? "flex-col" : "px-1.5"}`}><span title={narrow ? data.account?.name ?? "Private Postie" : undefined} className="grid size-9 shrink-0 place-items-center rounded-full bg-dusk text-[0.9rem] font-semibold text-white">{(data.account?.name ?? "P")[0]!.toUpperCase()}</span>
          <p className={narrow ? "sr-only" : "min-w-0 flex-1 text-[0.875rem] leading-tight"}><strong className="block truncate font-semibold">{data.account?.name ?? "Private Postie"}</strong><span className="block truncate text-[0.8125rem] text-soft">{data.account?.email ?? "Only you can open this"}</span></p>
          {data.mode === "account" && <button type="button" aria-label="Log out" title="Log out" onClick={onLogout} className="grid size-10 shrink-0 place-items-center rounded-lg text-soft hover:bg-ink/5 hover:text-ink"><LogOut size={18} /></button>}</div>
      </div>
    </div>
  );
}
