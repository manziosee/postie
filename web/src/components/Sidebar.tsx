import { CalendarDays, CircleHelp, Inbox, LayoutDashboard, LogOut, Mail, MessageCircleQuestion, NotebookPen, Plug, Settings, Store, UserPlus, type LucideIcon } from "lucide-react";
import type { Overview } from "../api.ts";
import { Bird } from "./ui.tsx";

type Item = [id: string, label: string, icon: LucideIcon];
const MAIN: Item[] = [["dashboard", "Dashboard", LayoutDashboard], ["office", "Post office", Store], ["letters", "Letters", Mail], ["dates", "Dates", CalendarDays], ["diary", "Diary", NotebookPen], ["ask", "Ask Postie", MessageCircleQuestion]];
const OTHERS: Item[] = [["connect", "Connect email", Inbox], ["settings", "Settings", Settings], ["connections", "Services", Plug], ["how", "Help", CircleHelp]];

export function Sidebar({ page, data, onLogout }: { page: string; data: Overview | null; onLogout: () => void }) {
  const current = page === "case" ? "office" : page, waiting = data?.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length ?? 0;
  const group = (title: string, items: Item[], last?: React.ReactNode) => (
    <div><p className="px-3.5 pb-1.5 text-[0.9rem] text-soft">{title}</p><ul className="grid gap-0.5">{items.map(([id, label, Icon]) => (
      <li key={id}><a href={`#/${id}`} className="side-link" aria-current={current === id ? "page" : undefined}><Icon size={20} aria-hidden="true" />{label}{id === "office" && waiting > 0 && <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-post px-1.5 text-[0.85rem] font-bold text-white">{waiting}<span className="sr-only"> need you</span></span>}</a></li>))}{last}</ul></div>
  );
  return (
    <aside className="sticky top-0 hidden h-dvh w-[16.5rem] shrink-0 flex-col overflow-y-auto border-r border-line bg-[#f5f6f1] p-4 xl:flex">
      <a href="#/" aria-label="Postie, first page" className="logo flex items-center gap-2.5 px-2 pb-6 pt-2 font-title text-[1.75rem] leading-none tracking-[-0.035em]"><img src="/postie.svg" alt="" className="size-9 rounded-[0.65rem]" />Postie</a>
      <nav aria-label="Your post office" className="grid gap-6">
        {group("Main", MAIN)}
        {group("Others", OTHERS, data?.mode === "account" && <li><button type="button" className="side-link w-full" onClick={onLogout}><LogOut size={20} aria-hidden="true" />Log out</button></li>)}
      </nav>
      {data?.mode === "demo" ? (
        <div className="relative mt-auto shrink-0 [@media(max-height:790px)]:hidden overflow-hidden rounded-2xl bg-night p-4 text-white"><div className="airmail absolute inset-x-0 top-0 h-1.5" />
          <Bird className="mt-2 w-16" /><p className="mt-1 font-title text-[1.35rem] leading-tight">This one is only a demo.</p><p className="mt-1 text-[0.95rem] leading-snug text-[#c3cfcd]">Your own post office is free, and keeps your mail.</p>
          <a href="#/register" className="btn btn-main mt-3 !min-h-11 w-full !px-3"><UserPlus size={18} />Make mine</a></div>
      ) : (
        <div className="mt-auto shrink-0 [@media(max-height:790px)]:hidden rounded-2xl p-4" style={{ background: "#f7dfa8" }}><p className="font-title text-[1.35rem] leading-tight">Tired of adding letters?</p><p className="mt-1 text-[0.95rem] leading-snug text-ink/75">Forward your email and Postie does the rest.</p><a href="#/connect" className="btn btn-dark mt-3 !min-h-11 w-full !px-3">Connect email</a></div>
      )}
    </aside>
  );
}
