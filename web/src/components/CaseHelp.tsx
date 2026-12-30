import { Backpack, Check, FileSearch, HandCoins, OctagonAlert, Plus, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cash, count, get, niceDate, send, type Help } from "../api.ts";
import { useWords } from "../words.ts";
import { Problem } from "./ui.tsx";

type Open = "ignore" | "plan" | "bring";
const LOOK: Record<Open, [string, string, LucideIcon, string]> = {
  ignore: ["What if I ignore this?", "", OctagonAlert, "#fbe4df"], plan: ["I can't pay all of this", "", HandCoins, "#f7dfa8"], bring: ["What do I need to bring?", "What do I need to send?", Backpack, "#cbdff8"],
};

/** The questions people ask about a worrying letter. Each opens its answer underneath. */
export function CaseHelp({ id, version, busy, act }: { id: string; version: unknown; busy: boolean; act: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const t = useWords(), [data, setData] = useState<Help | null>(null), [open, setOpen] = useState<Open | null>(null);
  const load = useCallback(() => get<Help>(`/api/cases/${id}/help`).then(setData, () => setData(null)), [id]);
  useEffect(() => { void load(); }, [load, version]);
  if (!data) return null;
  const shown = (["ignore", "plan", "bring"] as const).filter((k) => data[k]);
  if (!shown.length && !data.contract) return null;
  const now = open && data[open] ? open : null, missing = data.bring?.items.filter((i) => !i.done).length ?? 0;
  return (
    <section aria-label="Questions about this letter" className="grid gap-2.5">
      {shown.map((k) => { const [title, sending, Icon, paper] = LOOK[k], name = t(k === "bring" && !data.bring!.going ? sending : title); return (
        <div key={k} className="overflow-hidden rounded-2xl" style={{ background: paper }}>
          <h2 className="!text-[1.1rem]"><button type="button" aria-expanded={now === k} aria-controls={`help-${k}`} onClick={() => setOpen(now === k ? null : k)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/35"><Icon size={22} className="shrink-0" aria-hidden="true" /><span className="flex-1">{name}</span>
            {k === "bring" && <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-sans text-[0.8125rem] font-semibold">{missing ? `${missing} to get` : "Ready"}</span>}<Plus size={20} aria-hidden="true" className={`shrink-0 transition-transform ${now === k ? "rotate-45" : ""}`} /></button></h2>
          {now === k && <div id={`help-${k}`} className="drop px-4 pb-4">{k === "ignore" ? <Ignore data={data.ignore!} /> : k === "plan" ? <Plan id={id} data={data.plan!} busy={busy} act={act} /> : <Bring id={id} data={data.bring!} reload={load} />}</div>}
        </div>); })}
      {data.contract && <a href={`#/sign/${id}`} className="flex min-h-14 items-center gap-3 rounded-2xl bg-[#e2d8f7] px-4 py-2.5 font-title text-[1.1rem] font-medium hover:brightness-[0.97]"><FileSearch size={22} className="shrink-0" aria-hidden="true" />{t("Check before I sign")}</a>}
    </section>
  );
}

const Quoted = ({ children }: { children: string }) => <q className="mt-1.5 block font-type text-[0.95rem] text-ink/75">{children}</q>;

function Ignore({ data }: { data: NonNullable<Help["ignore"]> }) {
  return data.items.length ? (
    <><ul className="grid gap-2">{data.items.map((x) => <li key={x.quote + x.what} className="rounded-xl bg-white/85 p-3.5">{x.date && <p className="text-[0.875rem] font-semibold text-postdark">After {niceDate(x.date)}</p>}<p className="font-semibold">{x.what}</p><Quoted>{x.quote}</Quoted></li>)}</ul>
      <p className="mt-3 text-[0.9rem]">That's all the letter says about it. If you can't do it in time, tell them before that day. It's much easier than after.</p></>
  ) : (
    <div className="rounded-xl bg-white/85 p-3.5"><p className="font-semibold">The letter doesn't say.</p><p className="mt-1">It gives {data.by ? `the date ${niceDate(data.by)}` : "no date"}, but not what happens if you do nothing. That doesn't mean nothing happens. You can ask them: “What happens if I'm late?”</p></div>
  );
}

function Plan({ id, data, busy, act }: { id: string; data: NonNullable<Help["plan"]>; busy: boolean; act: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const [monthly, setMonthly] = useState(""), [first, setFirst] = useState(data.first), [error, setError] = useState<string | null>(null);
  const each = Number(monthly.replace(",", ".")), months = each > 0 ? Math.ceil(data.owed / each - 1e-9) : 0;
  const write = async () => {
    setError(null);
    if (!(await act(async () => { try { await send(`/api/cases/${id}/plan`, { monthly: each, first }); } catch (e) { setError((e as Error).message); throw e; } }))) return;
    setTimeout(() => document.getElementById("draft")?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  return (
    <form className="grid gap-3 rounded-xl bg-white/85 p-3.5" onSubmit={(e) => { e.preventDefault(); void write(); }}>
      <p>They ask for <strong>{cash(data.owed, data.currency)}</strong>. Many companies let you pay in parts if you ask before the date.</p>
      {data.clash && <p className="rounded-lg bg-[#fbe4df] px-3 py-2">Their letters give two amounts, {data.clash.earlier} and {data.clash.later}. Asking why comes first. This request says that you don't agree yet, and it replaces a letter that is still waiting to be sent.</p>}
      <div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="monthly" className="font-semibold">I can pay each month ({data.currency})</label><input id="monthly" className="field mt-1" inputMode="decimal" autoComplete="off" required maxLength={12} value={monthly} onChange={(e) => setMonthly(e.target.value.replace(/[^\d.,]/g, ""))} /></div>
        <div><label htmlFor="first-day" className="font-semibold">Starting on</label><input id="first-day" type="date" className="field mt-1" required value={first} onChange={(e) => setFirst(e.target.value)} /></div></div>
      <p aria-live="polite" className="min-h-6 font-medium">{months > 1 ? `Paid off in ${count(months, "month")}.` : months === 1 ? "That's all of it at once." : ""}</p>
      <Problem>{error}</Problem>
      <button className="btn btn-dark justify-self-start" disabled={busy || months < 2}><HandCoins size={18} />{busy ? "Writing…" : "Write the request"}</button>
      <p className="text-[0.875rem] text-soft">You send it yourself. If nobody answers in 14 days, Postie writes again. Only offer what you can really pay.</p>
    </form>
  );
}

function Bring({ id, data, reload }: { id: string; data: NonNullable<Help["bring"]>; reload: () => Promise<void> }) {
  const [ticks, setTicks] = useState<Record<string, boolean>>({}), [error, setError] = useState<string | null>(null);
  const toggle = async (item: string, done: boolean) => {
    setTicks((x) => ({ ...x, [item]: done })); setError(null);
    try { await send(`/api/cases/${id}/tick`, { item, done }); await reload(); } catch (e) { setError((e as Error).message); }
    setTicks(({ [item]: _, ...rest }) => rest);
  };
  const quotes = [...new Set(data.items.map((i) => i.quote))];
  return (
    <div className="rounded-xl bg-white/85 p-3.5">
      {data.date && <p className="font-semibold">{data.going ? "For" : "They need it by"} {niceDate(data.date)}</p>}
      <ul className="mt-1">{data.items.map((i) => { const done = ticks[i.id] ?? i.done; return <li key={i.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-1 has-focus-visible:outline-3 has-focus-visible:outline-sun"><input type="checkbox" className="sr-only" checked={done} onChange={(e) => void toggle(i.id, e.target.checked)} /><span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 ${done ? "border-leaf bg-leaf text-white" : "border-[#8b948f] bg-white"}`}>{done && <Check size={18} />}</span><span className={done ? "text-soft line-through" : ""}>{i.item}</span></label></li>; })}</ul>
      {quotes.map((q) => <Quoted key={q}>{q}</Quoted>)}<Problem>{error}</Problem>
      <p className="mt-3 text-[0.875rem] text-soft">{data.items.every((i) => i.done) ? "Everything is ready. Take the letter too." : "Tick what you have. Postie reminds you the day before if something is missing."}</p>
    </div>
  );
}
