import { AlarmClock, Bell as BellIcon, Briefcase, CalendarClock, CalendarX2, CircleAlert, CircleCheck, Hourglass, Mail, Repeat2, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { count, niceDate, type Notice } from "../api.ts";
import { useShell } from "../shell.ts";
import { useWords } from "../words.ts";

const LOOK: Record<Notice["kind"], [LucideIcon, string]> = {
  late: [Hourglass, "#fbe4df"], due: [AlarmClock, "#f7dfa8"], clash: [CalendarX2, "#fbe4df"], down: [CircleAlert, "#fbe4df"], up: [CircleCheck, "#c4f0da"],
  job: [Briefcase, "#e2d8f7"], today: [CalendarClock, "#cbdff8"], renewal: [Repeat2, "#f7dfa8"], letter: [Mail, "#eeefe9"],
};
const KEY = "postie-seen";
const kept = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as string[] | null; } catch { return null; } };

const Line = ({ n, fresh, today }: { n: Notice; fresh: boolean; today: string }) => {
  const [Icon, paper] = LOOK[n.kind];
  return <><span className="grid size-9 shrink-0 place-items-center rounded-lg" style={{ background: paper }}><Icon size={17} aria-hidden="true" /></span>
    <span className="min-w-0 flex-1 leading-snug"><strong className="block break-words font-semibold">{n.title}</strong><span className="block text-[0.875rem] text-soft">{n.text}{n.date !== today && ` ${niceDate(n.date)}.`}</span></span>
    {fresh && <i className="mt-2 size-2 shrink-0 rounded-full bg-post"><span className="sr-only">New</span></i>}</>;
};

/** What changed since the reader last looked. Read marks stay in this browser. */
export function Bell({ notices, today }: { notices: Notice[] | null; today: string }) {
  const t = useWords(), shell = useShell(), [open, setOpen] = useState(false), [seen, setSeen] = useState<Set<string>>(() => new Set(kept())), [toast, setToast] = useState<Notice | null>(null);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), known = useRef<Set<string> | null>(null);
  const list = notices ?? [], fresh = list.filter((n) => !seen.has(n.id));
  const see = useCallback((ids: string[]) => setSeen((old) => {
    const next = new Set([...old, ...ids]);
    try { localStorage.setItem(KEY, JSON.stringify([...next].slice(-300))); } catch { /* private window */ }
    return next;
  }), []);
  // Only something that arrives while the page is open slides in. The first list is just news to read.
  useEffect(() => {
    if (!notices) return;
    const arrived = known.current && notices.find((n) => !known.current!.has(n.id) && !seen.has(n.id));
    known.current = new Set(notices.map((n) => n.id));
    if (arrived) setToast(arrived);
  }, [notices, seen]);
  useEffect(() => { if (!toast) return; const wait = setTimeout(() => setToast(null), 8000); return () => clearTimeout(wait); }, [toast]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    addEventListener("pointerdown", away); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-label={fresh.length ? `${t("Notifications")}, ${fresh.length} new` : t("Notifications")} onClick={() => { setOpen(!open); setToast(null); }} className="group relative grid size-11 place-items-center rounded-lg bg-white shadow-[inset_0_0_0_1px_#c9cdc3] hover:bg-ice">
        <BellIcon key={fresh.length} size={18} className={fresh.length ? "ring-bell" : "group-hover:rotate-12 transition-transform"} />
        {fresh.length > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-post px-1 text-[0.7rem] font-bold text-white ring-2 ring-[#f4f5f0]">{fresh.length > 9 ? "9+" : fresh.length}</span>}
      </button>
      {open && <section aria-label={t("Notifications")} className="drop fixed inset-x-3 top-[4.75rem] z-40 rounded-2xl bg-white text-ink shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_24px_40px_-18px_rgb(23_32_31/0.45)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-13 sm:w-96">
        <div className="flex min-h-13 items-center justify-between gap-3 border-b border-line px-4"><p className="font-semibold">{t("Notifications")}</p>{fresh.length > 0 && <button type="button" className="min-h-10 text-[0.875rem] font-medium text-dusk underline" onClick={() => see(list.map((n) => n.id))}>{t("Mark all as read")}</button>}</div>
        {list.length ? <ul className="max-h-[min(28rem,65dvh)] overflow-y-auto p-1.5">{list.map((n) => <li key={n.id}><a href={n.href} onClick={() => { see([n.id]); setOpen(false); }} className={`flex items-start gap-3 rounded-xl px-2.5 py-2.5 hover:bg-ice ${seen.has(n.id) ? "" : "bg-[#fbf7ee]"}`}><Line n={n} fresh={!seen.has(n.id)} today={today} /></a></li>)}</ul>
          : <p className="px-4 py-8 text-center text-soft">{t("Nothing new. Enjoy the quiet.")}</p>}
        {list.length > 0 && <p className="border-t border-line px-4 py-2.5 text-[0.8125rem] text-soft">{count(list.length, "notice")}</p>}{shell && <p className="border-t border-line px-4 py-1.5 text-[0.875rem]"><a href="#/settings" onClick={() => setOpen(false)} className="inline-flex min-h-10 items-center font-medium text-dusk underline">Get alerts on this device</a></p>}
      </section>}
      {createPortal(<div role="status">{toast && !open && <div className="drop fixed bottom-5 right-3 z-50 flex w-[min(23rem,calc(100vw-1.5rem))] items-start gap-3 rounded-2xl bg-white p-3.5 text-ink shadow-[0_0_0_1px_rgb(23_32_31/0.12),0_26px_44px_-16px_rgb(23_32_31/0.55)] sm:right-5">
        <a href={toast.href} onClick={() => { see([toast.id]); setToast(null); }} className="flex min-w-0 flex-1 items-start gap-3"><Line n={toast} fresh={false} today={today} /></a><button type="button" aria-label="Close" className="-m-1 grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ink/5" onClick={() => setToast(null)}><X size={17} /></button></div>}</div>, document.body)}
    </div>
  );
}
