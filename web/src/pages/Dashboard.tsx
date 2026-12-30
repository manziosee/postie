import { CalendarClock, Camera, Check, ChevronLeft, ChevronRight, Hourglass, Inbox, MailOpen, Mic, Radio, Scale, Siren, Sunrise } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cash, count, daysBetween, get, later, nextOnes, niceDate, part, REPEATS, type Category, type Dash, type Insights, type MailState, type Overview, type Planned, type Status } from "../api.ts";
import { useAddLetter } from "../components/AddLetter.tsx";
import { Bird, moodOf, Problem, ReadAloud } from "../components/ui.tsx";
import { useNow } from "../festive.ts";
import { useWords } from "../words.ts";
import { Clash, Tiles } from "./Boards.tsx";
import { whatNow } from "./Home.tsx";
import { CaseRows } from "./Office.tsx";

const RECEIVED = "#c23a1e", SENT = "#0a86a8";
const SUBJECTS: Record<Category, string> = { bill: "Bills and money", appointment: "Appointments", meeting: "Meetings", reservation: "Reservations", delivery: "Deliveries", official: "Official", job: "Jobs and offers", work: "Work", report: "Reports", personal: "Personal", news: "News", other: "Other", scam: "Likely scams" };
const WHO = { everyday: "you", developer: "a developer", manager: "a project manager", founder: "a founder" };
const toggle = (on: boolean) => `min-h-8 rounded-md px-2.5 text-[0.8125rem] font-medium ${on ? "bg-white shadow-sm" : "text-soft hover:text-ink"}`;

function Stat({ icon, paper, value, label, note, href }: { icon: ReactNode; paper: string; value: string; label: string; note: string; href: string }) {
  return (
    <a href={href} className="card group">
      <span className="flex items-center justify-between gap-2"><span className="text-[0.875rem] font-medium text-soft">{label}</span><span className="wiggle grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: paper }}>{icon}</span></span>
      <span className="mt-1 block text-[1.488rem] font-semibold font-num leading-none tracking-[-0.03em]">{value}</span><span className="mt-2 block truncate text-[0.8125rem] text-soft">{note}</span>
    </a>
  );
}

/** Letters in and out, week by week. */
function Weeks({ weeks }: { weeks: Dash["weeks"] }) {
  const [span, setSpan] = useState(8), [at, setAt] = useState<number | null>(null), [table, setTable] = useState(false);
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(640), id = useId();
  useEffect(() => { const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e!.contentRect.width))); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, [table]);
  const shown = weeks.slice(-span), H = 212, left = 24, right = 8, top = 12, bottom = 26;
  const peak = Math.max(4, ...shown.flatMap((w) => [w.received, w.sent])), step = Math.ceil(peak / 4), max = step * Math.ceil(peak / step);
  const x = (i: number) => left + (i * (width - left - right)) / Math.max(1, shown.length - 1), y = (n: number) => top + (1 - n / max) * (H - top - bottom);
  const line = (key: "received" | "sent") => shown.map((w, i) => `${i ? "L" : "M"}${x(i)} ${y(w[key])}`).join("");
  const label = (w: Dash["weeks"][number]) => part(w.from, { day: "numeric", month: "short" });
  const over = at !== null ? shown[at] : undefined, total = (k: "received" | "sent") => shown.reduce((s, w) => s + w[k], 0);
  const point = (clientX: number) => { const r = box.current!.getBoundingClientRect(); setAt(Math.min(shown.length - 1, Math.max(0, Math.round(((clientX - r.left - left) / (width - left - right)) * (shown.length - 1))))); };
  return (
    <section className="card" aria-labelledby={`${id}t`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id={`${id}t`}>Letters by week</h2>
        <div className="flex gap-0.5 rounded-lg bg-ice p-1" role="group" aria-label="How much to show">{[4, 8].map((n) => <button key={n} type="button" aria-pressed={span === n} onClick={() => { setSpan(n); setAt(null); }} className={toggle(span === n)}>{n} weeks</button>)}</div></div>
      <ul className="mt-1 flex gap-5 text-[0.8125rem] text-soft">{([["Received", RECEIVED, "received"], ["You sent", SENT, "sent"]] as const).map(([n, c, k]) => <li key={n} className="flex items-center gap-2"><i className="h-[3px] w-4 rounded" style={{ background: c }} />{n} <strong className="font-semibold text-ink">{total(k)}</strong></li>)}</ul>
      {table ? <table className="mt-3 w-full text-left text-[0.875rem]"><thead><tr className="text-soft"><th className="py-1 font-medium">Week from</th><th className="font-medium">Received</th><th className="font-medium">Sent</th></tr></thead><tbody>{shown.map((w) => <tr key={w.from} className="border-t border-line"><td className="py-1">{label(w)}</td><td className="tabular-nums">{w.received}</td><td className="tabular-nums">{w.sent}</td></tr>)}</tbody></table>
        : <div ref={box} className="relative mt-3" onPointerMove={(e) => point(e.clientX)} onPointerDown={(e) => point(e.clientX)} onPointerLeave={() => setAt(null)}>
          <svg width={width} height={H} role="img" tabIndex={0} aria-label={`${count(total("received"), "letter")} received and ${total("sent")} sent in ${shown.length} weeks. Use the arrow keys to read each week.`} className="block rounded-lg"
            onKeyDown={(e) => { const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by) { e.preventDefault(); setAt((n) => Math.min(shown.length - 1, Math.max(0, (n ?? (by > 0 ? -1 : shown.length)) + by))); } }} onBlur={() => setAt(null)}>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={RECEIVED} stopOpacity=".16" /><stop offset="1" stopColor={RECEIVED} stopOpacity="0" /></linearGradient></defs>
            {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((n) => <g key={n}><path d={`M${left} ${y(n)}H${width - right}`} stroke="#e9ebe5" /><text x={left - 9} y={y(n) + 4} textAnchor="end" fontSize="12" fill="#57615f">{n}</text></g>)}
            {shown.map((w, i) => (width > 480 || i % 2 === (shown.length - 1) % 2) && <text key={w.from} x={x(i)} y={H - 5} textAnchor={i === shown.length - 1 ? "end" : i ? "middle" : "start"} fontSize="12" fill="#57615f">{label(w)}</text>)}
            <path d={`${line("received")}L${x(shown.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${id})`} />
            {([["received", RECEIVED], ["sent", SENT]] as const).map(([k, c]) => <g key={k}><path d={line(k)} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /><circle cx={x(shown.length - 1)} cy={y(shown.at(-1)![k])} r="4" fill={c} stroke="#fff" strokeWidth="2" /></g>)}
            {over && <><path d={`M${x(at!)} ${top}V${y(0)}`} stroke="#17201f" strokeOpacity=".3" /><circle cx={x(at!)} cy={y(over.received)} r="4.5" fill={RECEIVED} stroke="#fff" strokeWidth="2" /><circle cx={x(at!)} cy={y(over.sent)} r="4.5" fill={SENT} stroke="#fff" strokeWidth="2" /></>}
          </svg>
          {over && <div role="status" className="pointer-events-none absolute top-1 z-10 w-36 rounded-lg bg-ink px-3 py-2 text-[0.8125rem] text-white" style={{ left: Math.min(width - 144, Math.max(0, x(at!) + (x(at!) > width / 2 ? -156 : 12))) }}><p className="text-[#c3cfcd]">From {label(over)}</p><p className="mt-0.5 flex items-center gap-2"><i className="h-[3px] w-3 rounded" style={{ background: "#ef7a60" }} /><strong className="tabular-nums">{over.received}</strong> received</p><p className="flex items-center gap-2"><i className="h-[3px] w-3 rounded" style={{ background: "#4fb9d6" }} /><strong className="tabular-nums">{over.sent}</strong> sent</p></div>}
        </div>}
      <button type="button" className="mt-1 min-h-8 text-[0.8125rem] text-dusk underline underline-offset-2" onClick={() => setTable(!table)}>{table ? "Show the chart" : "Show as a table"}</button>
    </section>
  );
}

function Bars({ dash }: { dash: Dash }) {
  const [tab, setTab] = useState<"about" | "done">("about");
  const { saved: s } = dash, top = Math.max(1, ...dash.categories.map((c) => c.count));
  const done: [string, string][] = [["Money asked about", s.questioned.map((q) => cash(q.value, q.currency)).join(" and ") || "None"], ["Late replies caught", String(s.lateReplies)], ["Likely scams stopped", String(s.scams)], ["Letters explained", String(s.explained)], ["Problems solved", String(s.solved)]];
  return (
    <section className="card" aria-labelledby="about-title"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="about-title">{tab === "about" ? "Subjects" : "Postie's work"}</h2>
      <div className="flex gap-0.5 rounded-lg bg-ice p-1" role="group" aria-label="Show">{([["about", "Subjects"], ["done", "Results"]] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={toggle(tab === k)}>{n}</button>)}</div></div>
      {tab === "done" ? <dl className="mt-3 divide-y divide-line">{done.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3 py-2"><dt className="text-soft">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>
        : dash.categories.length ? <ul className="mt-4 grid gap-3">{dash.categories.slice(0, 6).map((c) => <li key={c.category} title={`${SUBJECTS[c.category]}: ${c.count}`}><p className="flex justify-between text-[0.875rem]"><span>{SUBJECTS[c.category]}</span><span className="tabular-nums text-soft">{c.count}</span></p><div className="mt-1 h-2 rounded-full bg-ice"><i className="block h-full rounded-full bg-dusk" style={{ width: `${(c.count / top) * 100}%` }} /></div></li>)}</ul>
          : <p className="mt-4 text-soft">Postie sorts your letters by subject here.</p>}
    </section>
  );
}

const KINDS = { due: ["#f6d3c1", "For you"], reply: ["#cbdff8", "They owe you"], event: ["#c4f0da", "Booked"] } as const;
function Week({ plan, today }: { plan: Planned[]; today: string }) {
  const [skip, setSkip] = useState(0), days = Array.from({ length: 7 }, (_, i) => later(today, skip * 7 + i)), next = plan.find((p) => p.date > days[6]!);
  const arrow = "grid size-9 place-items-center rounded-lg hover:bg-ice disabled:opacity-30";
  return (
    <section className="card" aria-labelledby="week-title">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="week-title">{skip === 0 ? "Next 7 days" : `From ${niceDate(days[0]!)}`}</h2>
        <div className="flex items-center gap-4"><ul className="flex gap-3 text-[0.8125rem] text-soft max-sm:hidden">{Object.values(KINDS).map(([c, n]) => <li key={n} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: c }} />{n}</li>)}</ul><div className="flex"><button type="button" aria-label="Earlier week" disabled={skip === 0} onClick={() => setSkip(skip - 1)} className={arrow}><ChevronLeft size={18} /></button><button type="button" aria-label="Later week" onClick={() => setSkip(skip + 1)} className={arrow}><ChevronRight size={18} /></button></div></div></div>
      <ol className="mt-2 flex overflow-x-auto rounded-lg border border-line" tabIndex={0} aria-label="Days">{days.map((d) => { const here = plan.filter((p) => p.date === d); return (
        <li key={d} className={`min-w-[6.4rem] flex-1 border-line p-1.5 not-last:border-r ${d === today ? "bg-[#f4f5f0]" : ""}`}><p className="flex items-center justify-between px-1 text-[0.8125rem] text-soft">{d === today ? "Today" : part(d, { weekday: "short" })}<strong className={d === today ? "grid size-6 place-items-center rounded-full bg-post font-semibold text-white" : "py-0.5 font-semibold text-ink"}>{part(d, { day: "numeric" })}</strong></p>
          <ul className="mt-1.5 grid min-h-20 content-start gap-1">{here.map((p, i) => <li key={i}><a href={`#/case/${p.caseId}`} title={`${p.what}, ${p.sender}`} className="block rounded-md px-2 py-1.5 text-[0.8125rem] leading-snug hover:brightness-95" style={{ background: KINDS[p.kind][0] }}>{p.time && <span className="block font-semibold tabular-nums">{p.time}</span>}<span className="line-clamp-3">{p.what}</span></a></li>)}</ul></li>); })}</ol>
      {!days.some((d) => plan.some((p) => p.date === d)) && <p className="mt-2.5 text-[0.875rem] text-soft">{next ? <>Nothing in these days. The next date is <button type="button" className="font-semibold text-dusk underline" onClick={() => setSkip(Math.floor(daysBetween(today, next.date) / 7))}>{niceDate(next.date)}</button>.</> : "Dates in your letters show up here by themselves."}</p>}
    </section>
  );
}

function Start({ connected, onAdd, canAdd }: { connected: boolean; onAdd: () => void; canAdd: boolean }) {
  const steps: { title: string; text: string; done: boolean; action?: ReactNode }[] = [
    { title: "Open your post office", text: "You're in. Only you can see this.", done: true },
    { title: "Add your first letter", text: "A photo or a PDF. Postie explains it in seconds.", done: false, action: <button type="button" className="btn btn-main !rounded-lg" disabled={!canAdd} onClick={onAdd}><Camera size={17} />Add a letter</button> },
    { title: "Connect your email", text: "Bills, bookings and meetings then arrive by themselves.", done: connected, action: <a href="#/connect" className="btn btn-line !rounded-lg"><Inbox size={17} />Connect</a> },
  ];
  return (
    <section className="card" aria-labelledby="start"><h2 id="start">Get started</h2><ol className="mt-2 divide-y divide-line">{steps.map((s, i) => (
      <li key={s.title} className="flex flex-wrap items-center gap-3.5 py-3.5"><span className={`grid size-8 shrink-0 place-items-center rounded-full text-[0.875rem] font-semibold ${s.done ? "bg-leaf text-white" : "bg-ice"}`}>{s.done ? <Check size={16} aria-label="Done" /> : i + 1}</span><div className="flex-1 basis-52"><p className="font-semibold">{s.title}</p><p className="text-[0.875rem] text-soft">{s.text}</p></div>{!s.done && s.action}</li>))}</ol></section>
  );
}

/** Meetings, stand-ups, appointments and bookings, whatever someone's job is. */
function Agenda({ data }: { data: Overview }) {
  const t = useWords(), next = nextOnes(data.agenda), today = data.agenda.filter((e) => e.date === data.today).length;
  return (
    <section className="card" aria-labelledby="agenda"><div className="flex items-center justify-between gap-2"><h2 id="agenda">{t("Meetings and bookings")}</h2>{today > 0 && <span className="rounded-full bg-[#c4f0da] px-2.5 py-0.5 text-[0.8125rem] font-medium">{today} today</span>}</div>
      {next.length ? <ul className="mt-1.5 divide-y divide-line">{next.slice(0, 5).map((e, i) => <li key={i}><a href={`#/case/${e.caseId}`} className="group flex gap-3 py-2.5"><span className="grid size-10 shrink-0 content-center rounded-lg bg-[#e3f6ec] text-center text-[0.75rem] leading-none text-[#1f5a40]"><strong className="text-[0.95rem] font-semibold">{part(e.date, { day: "numeric" })}</strong>{part(e.date, { month: "short" })}</span><span className="min-w-0 flex-1 leading-snug"><strong className="block truncate font-semibold group-hover:underline">{e.what}</strong><span className="block truncate text-[0.875rem] text-soft">{[e.date === data.today ? "Today" : part(e.date, { weekday: "long" }), e.time, e.repeats && REPEATS[e.repeats], e.place].filter(Boolean).join(", ")}</span></span></a></li>)}</ul>
        : <p className="mt-1.5 flex gap-2.5 text-[0.9rem] text-soft"><CalendarClock size={18} className="mt-0.5 shrink-0" aria-hidden="true" />Meetings, stand-ups, appointments and bookings from your mail show up here.</p>}
      {next.length > 5 && <a href="#/dates" className="mt-1 inline-flex min-h-9 items-center text-[0.875rem] font-medium text-dusk underline">See all {next.length}</a>}</section>
  );
}

const TABS = [["you", "Need you"], ["them", "Waiting"], ["all", "All open"]] as const;
export function Dashboard({ data, status, version, onTalk, onWatch, onFiles, news, onRadio }: { news: Insights | null; onRadio: () => void; data: Overview; status: Status | null; version: number; onTalk: () => void; onWatch: () => void; onFiles: (files: File[]) => void }) {
  const t = useWords(), hour = useNow().getHours();
  const [dash, setDash] = useState<Dash | null>(null), [mail, setMail] = useState<MailState | null>(null), [error, setError] = useState<string | null>(null);
  const urgent = data.cases.filter((c) => c.state === "needs_you" || c.state === "overdue"), waiting = data.cases.filter((c) => c.state === "waiting"), open = data.cases.filter((c) => c.state !== "solved" && c.state !== "scam");
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(urgent.length ? "you" : "all"), add = useAddLetter({ mode: data.mode, status, onFiles });
  useEffect(() => { get<Dash>("/api/dashboard").then(setDash, (e: Error) => setError(e.message)); get<MailState>("/api/mail").then(setMail, () => {}); }, [version, data]);
  const first = data.account?.name.split(" ")[0], hello = `${t(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening")}${first ? `, ${first}` : ""}`;
  const money = dash?.saved.questioned ?? [], shown = tab === "you" ? urgent : tab === "them" ? waiting : open, late = dash?.saved.lateReplies ?? 0;
  return (
    <div className="wrap lively">
      <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div><h1>{hello}</h1><p className="mt-0.5 text-soft">{part(data.today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn !rounded-lg bg-white shadow-[inset_0_0_0_1px_#c9cdc3] hover:bg-ice" onClick={onWatch}><Sunrise size={17} />{t("Run the morning round")}</button><button type="button" className="btn !rounded-lg bg-white shadow-[inset_0_0_0_1px_#c9cdc3] hover:bg-ice" onClick={onRadio}><Radio size={17} />Postie Radio</button><button type="button" className="btn btn-dark !rounded-lg" disabled={!add.canRead || add.opening} onClick={() => add.begin()}><Camera size={17} />{add.opening ? "Opening…" : t("Add a letter")}</button></div></div>
      <Problem>{error ?? add.wrong}</Problem>

      <div className="mt-2 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<Siren size={17} />} paper="#f6d3c1" value={String(urgent.length)} label={t("Need you")} note={urgent.length ? whatNow(urgent[0]!, data.today) : "All calm"} href="#/office" />
        <Stat icon={<Hourglass size={17} />} paper="#cbdff8" value={String(waiting.length)} label={t("Waiting for them")} note={waiting[0]?.replyExpectedBy ? `Next by ${niceDate(waiting[0].replyExpectedBy)}` : "Nobody owes you a reply"} href="#/dates" />
        <Stat icon={<MailOpen size={17} />} paper="#c4f0da" value={String(dash?.saved.explained ?? 0)} label={t("Letters explained")} note={dash?.saved.scams ? `${count(dash.saved.scams, "likely scam")} stopped` : "No scams found"} href="#/letters" />
        <Stat icon={<Scale size={17} />} paper="#f7dfa8" value={money.length ? cash(money[0]!.value, money[0]!.currency) : "0"} label={t("Money questioned")} note={late ? `${late} late ${late === 1 ? "reply" : "replies"} caught` : money.length ? "Letters that don't match" : "No amounts disagree"} href="#/office" />
      </div>

      {news && <div className="mt-3 grid gap-3"><Clash news={news} /><Tiles news={news} onRadio={onRadio} /></div>}

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          {data.cases.length === 0 ? <Start connected={Boolean(mail?.links.some((l) => l.verified))} onAdd={() => add.begin()} canAdd={add.canRead && !add.opening} />
            : <section className="card" aria-labelledby="todo"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="todo">{t("Your cases")}</h2>
              <div className="flex gap-0.5 rounded-lg bg-ice p-1" role="group" aria-label="Show">{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={toggle(tab === id)}>{t(name)} <span className="tabular-nums">{(id === "you" ? urgent : id === "them" ? waiting : open).length}</span></button>)}</div></div>
              <div className="mt-1.5">{shown.length ? <CaseRows cases={shown.slice(0, 5)} today={data.today} /> : <p className="py-8 text-center text-soft">{tab === "you" ? "Nothing needs you. Enjoy the quiet." : tab === "them" ? "Nobody owes you an answer." : "No open cases."}</p>}</div>
              {shown.length > 5 && <a href="#/office" className="mt-1 inline-flex min-h-9 items-center text-[0.875rem] font-medium text-dusk underline">See all {shown.length}</a>}</section>}
          {dash && data.cases.length > 0 && <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"><Weeks weeks={dash.weeks} /><Bars dash={dash} /></div>}
          {dash && data.cases.length > 0 && <Week plan={dash.plan} today={data.today} />}
        </div>
        <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 md:max-xl:grid-cols-[repeat(2,minmax(0,1fr))]" aria-label="From Postie">
          <section className="card !bg-night text-white md:max-xl:col-span-2"><div className="flex items-center gap-3"><Bird className="w-12 shrink-0" mood={moodOf(data.cases, hour)} /><h2>{t("Postie's note")}</h2></div><p className="mt-2.5 text-[0.9rem] leading-relaxed text-[#e6eae6]">{data.briefing}</p>
            <div className="mt-3.5 flex flex-wrap gap-2"><button type="button" className="btn btn-night !min-h-10 !rounded-lg !px-3 text-[0.875rem]" onClick={onTalk}><Mic size={16} />{t("Ask")}</button><ReadAloud className="btn btn-night !min-h-10 !rounded-lg !px-3 text-[0.875rem]" viaDeepgram={status?.canSpeak ?? false} label={t("Hear it")} text={`${hello}. ${data.briefing}`} /></div></section>
          <Agenda data={data} />
          <section className="card"><h2>What matters to {WHO[data.account?.role ?? "everyday"]}</h2>
            {dash?.matters.length ? <ul className="mt-1.5 divide-y divide-line">{dash.matters.map((m, i) => <li key={i}><a href={`#/case/${m.caseId}`} className="block py-2.5 hover:underline"><strong className="block font-semibold leading-snug">{m.title}</strong><span className="block text-[0.875rem] leading-snug text-soft">{m.why}</span></a></li>)}</ul>
              : <p className="mt-1.5 text-[0.9rem] text-soft">Nothing stands out yet.{data.mode === "account" && <> <a className="text-dusk underline" href="#/settings">Change what Postie looks for</a></>}</p>}</section>
          <section className="card"><div className="flex items-center justify-between gap-2"><h2>{t("Email")}</h2>{mail && <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-soft"><i className={`size-2 rounded-full ${mail.links.some((l) => l.verified) ? "bg-leaf" : "bg-[#a5ada8]"}`} />{mail.links.some((l) => l.verified) ? count(mail.links.filter((l) => l.verified).length, "address").replace("addresss", "addresses") : "Not connected"}</span>}</div>
            {mail?.links.some((l) => l.verified) ? <dl className="mt-3 grid grid-cols-3 gap-2 text-center">{([["Read", mail.read], ["Set aside", mail.setAside], ["Waiting", mail.waiting]] as const).map(([k, n]) => <div key={k} className="flex flex-col-reverse rounded-lg bg-[#f4f5f0] py-2"><dt className="text-[0.8125rem] text-soft">{k}</dt><dd className="font-semibold tabular-nums">{n}</dd></div>)}</dl> : <p className="mt-1.5 text-[0.9rem] text-soft">Connect it once, and Postie sorts your mail as it arrives.</p>}
            <a href="#/connect" className="mt-2 inline-flex min-h-9 items-center text-[0.875rem] font-medium text-dusk underline underline-offset-2">{mail?.links.some((l) => l.verified) ? "See the inbox" : "Connect email"}</a></section>
        </aside>
      </div>
      {add.windows}
    </div>
  );
}
