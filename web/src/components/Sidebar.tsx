import { ArrowUpRight, Bird, Briefcase, CalendarDays, CircleHelp, FileSearch, Gift, Inbox, LayoutDashboard, LifeBuoy, LogOut, Mail, MessageCircleQuestion, NotebookPen, Server, Settings, ShieldCheck, ShieldQuestion, Store, Wallet, ZoomIn, type LucideIcon } from "lucide-react";
import type { Overview } from "../api.ts";
import { useWords } from "../words.ts";

type Item = [id: string, label: string, icon: LucideIcon];
const MAIN: Item[] = [["dashboard", "Dashboard", LayoutDashboard], ["office", "Post office", Store], ["letters", "Letters", Mail], ["dates", "Dates", CalendarDays], ["diary", "Diary", NotebookPen], ["ask", "Ask Postie", MessageCircleQuestion]];
const SAFE: Item[] = [["check", "Scam check", ShieldQuestion], ["sign", "Check before I sign", FileSearch], ["rescue", "I already sent money", LifeBuoy]];
const BOARDS: Item[] = [["jobs", "Jobs", Briefcase], ["services", "Services", Server], ["money", "Money", Wallet], ["weekly", "Sunday letter", Bird], ["sweater", "Ugly sweater", Gift]];
const MANAGE: Item[] = [["connect", "Connect email", Inbox], ["settings", "Settings", Settings], ["simple", "Big and simple", ZoomIn]];
const SITE: Item[] = [["how", "How it works", CircleHelp], ["safety", "Safety", ShieldCheck]];

/** The menu of a logged-in post office: always there on a computer, in a drawer on a phone. */
export function Sidebar({ page, data, onLogout }: { page: string; data: Overview; onLogout: () => void }) {
  const t = useWords(), current = page === "case" || page === "call" ? "office" : page, waiting = data.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length;
  const group = (title: string, items: Item[], away = false) => (
    <div><p className="px-3 pb-1 text-[0.8125rem] text-soft">{t(title)}</p><ul className="grid gap-0.5">{items.map(([id, label, Icon]) => (
      <li key={id}><a href={`#/${id}`} className="side-link" aria-current={current === id ? "page" : undefined}><Icon size={18} aria-hidden="true" />{t(label)}
        {id === "office" && waiting > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-post px-1.5 text-[0.75rem] font-bold text-white">{waiting}<span className="sr-only"> need you</span></span>}{away && <ArrowUpRight size={15} className="ml-auto opacity-60" aria-hidden="true" />}</a></li>))}</ul></div>
  );
  return (
    <div className="flex h-full flex-col overflow-y-auto p-3.5">
      <a href="#/dashboard" aria-label="Postie, your dashboard" className="logo flex items-center gap-2 px-2 pb-5 pt-1.5 font-title text-[1.4rem] leading-none tracking-[-0.03em]"><img src="/postie.svg" alt="" className="size-8 rounded-[0.55rem]" />Postie</a>
      <nav aria-label="Your post office" className="grid gap-5">{group("Your mail", MAIN)}{group("Stay safe", SAFE)}{group("Boards", BOARDS)}{group("Manage", MANAGE)}{group("Website", SITE, true)}</nav>
      <div className="mt-auto pt-5">
        <div className="flex items-center gap-2.5 border-t border-line px-1.5 pt-3.5"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-dusk text-[0.9rem] font-semibold text-white">{(data.account?.name ?? "P")[0]!.toUpperCase()}</span>
          <p className="min-w-0 flex-1 text-[0.875rem] leading-tight"><strong className="block truncate font-semibold">{data.account?.name ?? "Private Postie"}</strong><span className="block truncate text-[0.8125rem] text-soft">{data.account?.email ?? "Only you can open this"}</span></p>
          {data.mode === "account" && <button type="button" aria-label="Log out" title="Log out" onClick={onLogout} className="grid size-10 shrink-0 place-items-center rounded-lg text-soft hover:bg-ink/5 hover:text-ink"><LogOut size={18} /></button>}</div>
      </div>
    </div>
  );
}
