import { ArrowUpRight, Bell, ChevronLeft, ChevronRight, Hourglass, Inbox, MailOpen, Mic, Scale, Search, Siren, Sunrise } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cash, count, daysBetween, get, later, niceDate, part, send, type Category, type Dash, type Overview, type Planned, type Status } from "../api.ts";
import { useNow } from "../festive.ts";
import { Bird, moodOf, Problem, ReadAloud, Stamp } from "../components/ui.tsx";
import { whatNow } from "./Home.tsx";

const RECEIVED = "#c23a1e", SENT = "#0a86a8";
const SUBJECTS: Record<Category, string> = { bill: "Bills and money", appointment: "Appointments", meeting: "Meetings", reservation: "Reservations", delivery: "Deliveries", official: "Official", work: "Work", personal: "Personal", news: "News", other: "Other", scam: "Likely scams" };
const PEOPLE = { everyday: "you", developer: "a developer", manager: "a project manager", founder: "a founder" };

function Stat({ icon, paper, value, label, note, href }: { icon: ReactNode; paper: string; value: string; label: string; note: string; href: string }) {
  return (
    <a href={href} className="card group flex flex-col transition-transform hover:-translate-y-1">
      <span className="flex items-center justify-between"><span className="grid size-11 place-items-center rounded-xl" style={{ background: paper }}>{icon}</span><ArrowUpRight size={20} className="text-soft transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" /></span>
      <span className="mt-4 font-title text-[2.6rem] leading-none tracking-[-0.04em]">{value}</span><span className="mt-1.5 font-semibold">{label}</span><span className="mt-0.5 text-[0.95rem] text-soft">{note}</span>
    </a>
  );
}

/** Letters in and out, week by week. */
function Weeks({ weeks }: { weeks: Dash["weeks"] }) {
  const [span, setSpan] = useState(8), [at, setAt] = useState<number | null>(null), [table, setTable] = useState(false);
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(640), id = useId();
  useEffect(() => { const watch = new ResizeObserver(([e]) => setWidth(Math.max(260, e!.contentRect.width))); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, [table]);
  const shown = weeks.slice(-span), H = 236, left = 30, right = 18, top = 14, bottom = 30;
  const peak = Math.max(4, ...shown.flatMap((w) => [w.received, w.sent])), step = Math.ceil(peak / 4), max = step * Math.ceil(peak / step);
  const x = (i: number) => left + (i * (width - left - right)) / Math.max(1, shown.length - 1), y = (n: number) => top + (1 - n / max) * (H - top - bottom);
  const line = (key: "received" | "sent") => shown.map((w, i) => `${i ? "L" : "M"}${x(i)} ${y(w[key])}`).join("");
  const label = (w: Dash["weeks"][number]) => part(w.from, { day: "numeric", month: "short" });
  const over = at !== null ? shown[at] : undefined;
  const point = (clientX: number) => { const r = box.current!.getBoundingClientRect(); setAt(Math.min(shown.length - 1, Math.max(0, Math.round(((clientX - r.left - left) / (width - left - right)) * (shown.length - 1))))); };
  return (
    <section className="card" aria-labelledby={`${id}t`}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id={`${id}t`}>Your post, week by week</h2>
        <div className="flex gap-1 rounded-xl bg-ice p-1" role="group" aria-label="How much to show">{[4, 8].map((n) => <button key={n} type="button" aria-pressed={span === n} onClick={() => { setSpan(n); setAt(null); }} className={`min-h-9 rounded-lg px-3 text-[0.95rem] font-medium ${span === n ? "bg-white shadow-sm" : "text-soft"}`}>{n} weeks</button>)}</div></div>
      <ul className="mt-2 flex gap-5 text-[0.95rem] text-soft">{[["Received", RECEIVED], ["You sent", SENT]].map(([n, c]) => <li key={n} className="flex items-center gap-2"><i className="h-[3px] w-5 rounded" style={{ background: c }} />{n}</li>)}</ul>
      {table ? <table className="mt-4 w-full text-left"><thead><tr className="text-soft"><th className="py-1 font-medium">Week from</th><th className="font-medium">Received</th><th className="font-medium">Sent</th></tr></thead><tbody>{shown.map((w) => <tr key={w.from} className="border-t border-line"><td className="py-1.5">{label(w)}</td><td className="tabular-nums">{w.received}</td><td className="tabular-nums">{w.sent}</td></tr>)}</tbody></table>
        : <div ref={box} className="relative mt-3" onPointerMove={(e) => point(e.clientX)} onPointerDown={(e) => point(e.clientX)} onPointerLeave={() => setAt(null)}>
          <svg width={width} height={H} role="img" tabIndex={0} aria-label={`${count(shown.reduce((s, w) => s + w.received, 0), "letter")} received and ${shown.reduce((s, w) => s + w.sent, 0)} sent in ${shown.length} weeks. Use the arrow keys to read each week.`} className="block rounded-lg"
            onKeyDown={(e) => { const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by) { e.preventDefault(); setAt((n) => Math.min(shown.length - 1, Math.max(0, (n ?? (by > 0 ? -1 : shown.length)) + by))); } }} onBlur={() => setAt(null)}>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={RECEIVED} stopOpacity=".2" /><stop offset="1" stopColor={RECEIVED} stopOpacity="0" /></linearGradient></defs>
            {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((n) => <g key={n}><path d={`M${left} ${y(n)}H${width - right}`} stroke="#e6e8e1" /><text x={left - 10} y={y(n) + 4.5} textAnchor="end" fontSize="13" fill="#57615f">{n}</text></g>)}
            {shown.map((w, i) => (width > 520 || i % 2 === (shown.length - 1) % 2) && <text key={w.from} x={x(i)} y={H - 6} textAnchor={i === shown.length - 1 ? "end" : i ? "middle" : "start"} fontSize="13" fill="#57615f">{label(w)}</text>)}
            <path d={`${line("received")}L${x(shown.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${id})`} />
            {([["received", RECEIVED], ["sent", SENT]] as const).map(([k, c]) => <g key={k}><path d={line(k)} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /><circle cx={x(shown.length - 1)} cy={y(shown.at(-1)![k])} r="4" fill={c} stroke="#fff" strokeWidth="2" /></g>)}
            {over && <><path d={`M${x(at!)} ${top}V${y(0)}`} stroke="#17201f" strokeOpacity=".3" /><circle cx={x(at!)} cy={y(over.received)} r="5" fill={RECEIVED} stroke="#fff" strokeWidth="2" /><circle cx={x(at!)} cy={y(over.sent)} r="5" fill={SENT} stroke="#fff" strokeWidth="2" /></>}
          </svg>
          {over && <div role="status" className="pointer-events-none absolute top-2 z-10 w-44 rounded-xl bg-ink px-3.5 py-2.5 text-[0.95rem] text-white" style={{ left: Math.min(width - 176, Math.max(0, x(at!) + (x(at!) > width / 2 ? -190 : 14))) }}><p className="text-[#c3cfcd]">Week from {label(over)}</p><p className="mt-1 flex items-center gap-2"><i className="h-[3px] w-4 rounded" style={{ background: "#ef7a60" }} /><strong className="tabular-nums">{over.received}</strong> received</p><p className="flex items-center gap-2"><i className="h-[3px] w-4 rounded" style={{ background: "#4fb9d6" }} /><strong className="tabular-nums">{over.sent}</strong> sent</p></div>}
        </div>}
      <button type="button" className="mt-2 min-h-9 text-[0.95rem] text-dusk underline" onClick={() => setTable(!table)}>{table ? "Show the chart" : "Show as a table"}</button>
    </section>
  );
}

function Bars({ dash }: { dash: Dash }) {
  const [tab, setTab] = useState<"about" | "done">("about");
  const { saved: s } = dash, top = Math.max(1, ...dash.categories.map((c) => c.count));
  const done: [string, string][] = [["Asked about", s.questioned.map((q) => cash(q.value, q.currency)).join(" and ") || "nothing yet"], ["Late replies caught", String(s.lateReplies)], ["Likely scams stopped", String(s.scams)], ["Letters explained", String(s.explained)], ["Problems solved", String(s.solved)]];
  return (
    <section className="card" aria-labelledby="about-title">
      <h2 id="about-title">{tab === "about" ? "What it's all about" : "What Postie did"}</h2>
      <div className="mt-3 flex gap-1 rounded-xl bg-ice p-1" role="group" aria-label="Show">{([["about", "Subjects"], ["done", "Postie's work"]] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`min-h-9 flex-1 rounded-lg text-[0.95rem] font-medium ${tab === k ? "bg-white shadow-sm" : "text-soft"}`}>{n}</button>)}</div>
      {tab === "done" ? <dl className="mt-4 divide-y divide-line">{done.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3 py-2.5"><dt>{k}</dt><dd className="font-title text-2xl">{v}</dd></div>)}</dl>
        : dash.categories.length ? <ul className="mt-5 grid gap-3.5">{dash.categories.slice(0, 6).map((c) => <li key={c.category} title={`${SUBJECTS[c.category]}: ${c.count}`}><p className="flex justify-between"><span>{SUBJECTS[c.category]}</span><span className="tabular-nums text-soft">{c.count}</span></p><div className="mt-1 h-2.5 rounded-full bg-ice"><i className="fill block h-full rounded-full" style={{ width: `${(c.count / top) * 100}%`, background: "#c23a1e", animationDuration: "0.8s" }} /></div></li>)}</ul>
          : <p className="mt-5 text-soft">Open a letter and Postie sorts it by subject.</p>}
    </section>
  );
}

const KINDS = { due: ["#f6d3c1", "For you"], reply: ["#cbdff8", "They owe you"], event: ["#c4f0da", "In your diary"] } as const;
function Week({ plan, today }: { plan: Planned[]; today: string }) {
  const [skip, setSkip] = useState(0), days = Array.from({ length: 7 }, (_, i) => later(today, skip * 7 + i)), next = plan.find((p) => p.date > days[6]!);
  return (
    <section className="card" aria-labelledby="week-title">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="week-title">{skip === 0 ? "The next 7 days" : `From ${niceDate(days[0]!)}`}</h2><div className="flex gap-1">
        <button type="button" aria-label="Earlier week" disabled={skip === 0} onClick={() => setSkip(skip - 1)} className="grid size-11 place-items-center rounded-xl hover:bg-ice disabled:opacity-30"><ChevronLeft size={20} /></button><button type="button" aria-label="Later week" onClick={() => setSkip(skip + 1)} className="grid size-11 place-items-center rounded-xl hover:bg-ice"><ChevronRight size={20} /></button></div></div>
      <ol className="mt-3 flex snap-x gap-2 overflow-x-auto pb-2" tabIndex={0} aria-label="Days">{days.map((d) => { const here = plan.filter((p) => p.date === d); return (
        <li key={d} className={`min-w-[8.6rem] flex-1 snap-start rounded-2xl p-2.5 ${d === today ? "bg-night text-white" : "bg-ice"}`}><p className="px-1 text-[0.95rem]"><span className={d === today ? "text-[#c3cfcd]" : "text-soft"}>{d === today ? "Today" : part(d, { weekday: "short" })}</span> <strong>{part(d, { day: "numeric" })}</strong></p>
          <ul className="mt-2 grid min-h-28 content-start gap-1.5">{here.map((p, i) => <li key={i}><a href={`#/case/${p.caseId}`} className="block rounded-lg p-2.5 text-[0.95rem] leading-snug text-ink transition-transform hover:-translate-y-0.5" style={{ background: KINDS[p.kind][0] }}><span className="block text-[0.85rem] text-ink/70">{p.time ?? KINDS[p.kind][1]}</span><strong className="line-clamp-3 font-semibold">{p.what}</strong></a></li>)}</ul></li>); })}</ol>
      {!days.some((d) => plan.some((p) => p.date === d)) && <p className="mt-2 text-soft">{next ? <>Nothing this week. The next date is <button type="button" className="font-semibold text-dusk underline" onClick={() => setSkip(Math.floor(daysBetween(today, next.date) / 7))}>{niceDate(next.date)}</button>.</> : "Nothing planned. Dates in your letters show up here."}</p>}
    </section>
  );
}

export function Dashboard({ data, status, version, onTalk, onWatch, refresh }: { data: Overview; status: Status | null; version: number; onTalk: () => void; onWatch: () => void; refresh: () => Promise<void> }) {
  const now = useNow(), hour = now.getHours();
  const [dash, setDash] = useState<Dash | null>(null), [error, setError] = useState<string | null>(null), [search, setSearch] = useState(""), [bell, setBell] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { get<Dash>("/api/dashboard").then(setDash, (e: Error) => setError(e.message)); }, [version, data]);
  // New email arrives while the page is open.
  useEffect(() => { if (data.mode === "demo") return; const t = setInterval(() => { if (!document.hidden) void refresh(); }, 60_000); return () => clearInterval(t); }, [data.mode, refresh]);
  const first = data.account?.name.split(" ")[0], hello = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`;
  const urgent = data.cases.filter((c) => c.state === "needs_you" || c.state === "overdue"), waiting = data.cases.filter((c) => c.state === "waiting");
  const openAll = async () => { setBusy(true); try { for (const t of data.tray) await send(`/api/samples/${t.id}/open`); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const money = dash?.saved.questioned ?? [];
  return (
    <div className="px-4 pb-28 pt-6 sm:px-6 xl:pt-6">
      <div className="mx-auto max-w-[88rem]">
        <header className="flex flex-wrap items-center gap-3 pt-3">
          <div className="mr-auto"><h1 className="text-[clamp(2rem,3.4vw,2.75rem)]">{hello}</h1><p className="mt-1 text-soft">{part(data.today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}{data.skipped ? " on the demo clock" : ""}</p></div>
          <form className="relative order-last w-full sm:order-none sm:w-64" onSubmit={(e) => { e.preventDefault(); if (search.trim()) location.hash = `#/ask/${encodeURIComponent(search.trim())}`; }}><label htmlFor="dash-search" className="sr-only">Search your letters</label><Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" aria-hidden="true" /><input id="dash-search" value={search} maxLength={300} onChange={(e) => setSearch(e.target.value)} placeholder="Search your letters" className="field !rounded-xl !py-2.5 !pl-11" /></form>
          <div className="relative"><button type="button" aria-expanded={bell} aria-label={urgent.length ? `${count(urgent.length, "case")} for you` : "Nothing needs you"} onClick={() => setBell(!bell)} onKeyDown={(e) => e.key === "Escape" && setBell(false)} className="relative grid size-12 place-items-center rounded-xl bg-white shadow-[inset_0_0_0_1.5px_#a5ada8] hover:bg-ice"><Bell size={20} />{urgent.length > 0 && <i className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-post ring-2 ring-white" />}</button>
            {bell && <div className="drop absolute left-0 top-14 z-20 w-[min(20rem,calc(100vw-2rem))] rounded-2xl bg-white p-2 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_30px_50px_-20px_rgb(23_32_31/0.5)] sm:left-auto sm:right-0">{urgent.length ? urgent.map((c) => <a key={c.id} href={`#/case/${c.id}`} className="block rounded-xl px-3 py-2.5 hover:bg-ice"><strong className="block font-semibold">{c.title}</strong><span className="text-soft">{whatNow(c, data.today)}</span></a>) : <p className="p-3 text-soft">Nothing needs you right now.</p>}</div>}</div>
          <button type="button" className="btn btn-main !rounded-xl" onClick={onTalk}><Mic size={19} />Talk to Postie</button>
          <a href="#/settings" aria-label="Settings" className="hidden size-12 place-items-center rounded-full bg-dusk font-semibold text-white sm:grid">{first ? first[0]!.toUpperCase() : <Bird className="w-8" />}</a>
        </header>
        <Problem>{error}</Problem>

        {data.mode === "demo" && data.tray.length > 0 && <div className="scene mt-6 flex flex-wrap items-center gap-5 rounded-3xl !bg-night p-6 text-white sm:p-8"><Bird className="bob w-24" /><div className="flex-1 basis-64"><p className="font-title text-3xl leading-tight">{count(data.tray.length, "letter")} in the mailbag, and nobody has dared to look.</p></div><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={busy} onClick={openAll}>{busy ? "Opening…" : "Open them all"}</button><a href="#/office" className="btn btn-night">One at a time</a></div></div>}
        {data.mode !== "demo" && data.cases.length === 0 && <div className="mt-6 flex flex-wrap items-center gap-5 rounded-3xl bg-night p-6 text-white sm:p-8"><Bird className="bob w-24" /><div className="flex-1 basis-64"><p className="font-title text-3xl leading-tight">Your post office is open. Where's the first letter?</p></div><div className="flex flex-wrap gap-2"><a href="#/office" className="btn btn-main">Add a letter</a><a href="#/connect" className="btn btn-night"><Inbox size={18} />Connect email</a></div></div>}

        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
            <div className="grid grid-cols-1 gap-4 min-[430px]:grid-cols-2 lg:grid-cols-4">
              <Stat icon={<Siren size={21} />} paper="#f6d3c1" value={String(urgent.length)} label="Need you" note={urgent.length ? whatNow(urgent[0]!, data.today) : "All calm"} href="#/office" />
              <Stat icon={<Hourglass size={21} />} paper="#cbdff8" value={String(waiting.length)} label="Waiting for them" note={waiting[0]?.replyExpectedBy ? `Next by ${niceDate(waiting[0].replyExpectedBy)}` : "Nobody owes you a reply"} href="#/dates" />
              <Stat icon={<MailOpen size={21} />} paper="#c4f0da" value={String(dash?.saved.explained ?? "–")} label="Letters explained" note={dash ? `${count(dash.saved.scams, "likely scam")} stopped` : ""} href="#/letters" />
              <Stat icon={<Scale size={21} />} paper="#f7dfa8" value={money.length ? cash(money[0]!.value, money[0]!.currency) : "–"} label="Being questioned" note={dash?.saved.lateReplies ? `${count(dash.saved.lateReplies, "late reply").replace("replys", "replies")} caught` : money.length ? "Letters that don't match" : "No amounts disagree"} href="#/office" />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">{dash && <><Weeks weeks={dash.weeks} /><Bars dash={dash} /></>}</div>
            {dash && <Week plan={dash.plan} today={data.today} />}
          </div>
          <aside className="grid gap-4 md:grid-cols-2 xl:grid-cols-1" aria-label="From Postie">
            <section className="card !bg-night text-white"><div className="flex items-end justify-between"><h2>From Postie</h2><Bird className="w-16" mood={moodOf(data.cases, hour)} /></div><p className="mt-3 leading-relaxed text-[#e6eae6]">{data.briefing}</p>
              <div className="mt-4 grid gap-2"><ReadAloud className="btn btn-night w-full" viaDeepgram={status?.canSpeak ?? false} label="Hear it" text={`${hello}. ${data.briefing}`} /><button type="button" data-tour="watch" className="btn btn-night w-full" onClick={onWatch}><Sunrise size={19} />Watch Postie work</button></div></section>
            <section className="card"><h2>What matters to {PEOPLE[data.account?.role ?? "everyday"]}</h2>
              {dash?.matters.length ? <ul className="mt-3 grid gap-2">{dash.matters.map((m, i) => <li key={i}><a href={`#/case/${m.caseId}`} className="block rounded-xl bg-ice p-3 hover:bg-line"><strong className="block font-semibold leading-snug">{m.title}</strong><span className="mt-0.5 block text-[0.95rem] leading-snug text-soft">{m.why}</span></a></li>)}</ul>
                : urgent.length ? <ul className="mt-3 grid gap-2">{urgent.slice(0, 3).map((c) => <li key={c.id}><a href={`#/case/${c.id}`} className="block rounded-xl bg-ice p-3 hover:bg-line"><Stamp state={c.state} size="0.8rem" /><strong className="mt-2 block font-semibold leading-snug">{c.title}</strong></a></li>)}</ul>
                  : <p className="mt-2 text-soft">Nothing stands out. {data.mode === "account" && <a className="underline" href="#/settings">Change what Postie looks for</a>}</p>}</section>
            {data.mode !== "demo" && dash && <section className="card"><h2>Email</h2>{dash.mail.read + dash.mail.setAside + dash.mail.waiting ? <p className="mt-2 text-soft">{dash.mail.read} read, {dash.mail.setAside} set aside, {dash.mail.waiting} waiting.</p> : <p className="mt-2 text-soft">No email has come in yet.</p>}<a href="#/connect" className="btn btn-line mt-4 w-full">See the inbox</a></section>}
          </aside>
        </div>
      </div>
    </div>
  );
}
