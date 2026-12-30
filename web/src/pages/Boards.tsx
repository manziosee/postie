import { ArrowRight, Briefcase, CalendarDays, CalendarX2, Check, CircleAlert, CircleCheck, Download, Gift, Mail, MailPlus, Radio, Repeat2, Server, Share2, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cash, count, daysBetween, get, niceDate, sums, type Carol, type Insights, type JobStage, type MoneyLine, type Status, type Weekly, type Yarn } from "../api.ts";
import { Bird, Problem, ReadAloud } from "../components/ui.tsx";
import { setSweater, useSweater } from "../festive.ts";
import { useShell } from "../shell.ts";
import { useWords } from "../words.ts";

/** Fills the demo's boards with invented emails. Someone's own post office has no such button. */
export interface Fill { show: boolean; busy: boolean; go: () => void }
const FillButton = ({ fill }: { fill: Fill }) => fill.show ? <button type="button" className="btn btn-main" disabled={fill.busy} onClick={fill.go}><MailPlus size={18} />{fill.busy ? "Opening…" : "Open ten sample emails"}</button> : null;

function Page({ title, text, children, action }: { title: string; text: string; children: ReactNode; action?: ReactNode }) {
  const t = useWords();
  return <div className="lively"><div className={`wrap ${useShell() ? "" : "min-h-[70vh] pb-28 pt-8"}`}><div className="flex flex-wrap items-end justify-between gap-3 py-3"><div><h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">{t(title)}</h1><p className="mt-1 max-w-[62ch] text-soft">{text}</p></div>{action}</div><div className="mt-3">{children}</div></div></div>;
}
const Empty = ({ icon: Icon, title, text, fill, how, example }: { icon: LucideIcon; title: string; text: string; fill: Fill; how?: string[]; example?: ReactNode }) => (<>
  <div className="card grid justify-items-center gap-2 !py-14 text-center"><span className="grid size-14 place-items-center rounded-2xl bg-ice"><Icon size={26} className="text-dusk" aria-hidden="true" /></span><h2 className="mt-2">{title}</h2><p className="max-w-[46ch] text-soft">{text}</p>
    <div className="mt-3">{fill.show ? <FillButton fill={fill} /> : <a href="#/connect" className="btn btn-dark">Connect email</a>}</div></div>
  {how && <div className="mt-3 grid gap-3 lg:grid-cols-2"><section className="card"><h2>How this page fills up</h2><ol className="mt-3 grid gap-3">{how.map((x, i) => <li key={x} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[0.875rem] font-semibold text-white">{i + 1}</span><span className="pt-0.5">{x}</span></li>)}</ol></section>
    <section className="card"><h2>What you'll see</h2><p className="mb-3 text-[0.875rem] text-soft">An example, not your mail.</p>{example}</section></div>}
</>);
const Sample = ({ rows }: { rows: [string, string, string, string][] }) => <ul className="grid gap-2">{rows.map(([dot, name, text, value]) => <li key={name} className="flex items-center gap-3 rounded-xl bg-[#f4f5f0] px-3.5 py-2.5"><i className="size-3 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" /><span className="min-w-0 flex-1 leading-snug"><strong className="block font-semibold">{name}</strong><span className="text-[0.875rem] text-soft">{text}</span></span><span className="shrink-0 font-semibold">{value}</span></li>)}</ul>;

const STAGES: [JobStage, string, string, string][] = [["applied", "Applied", "#cbdff8", "Nobody has answered yet"], ["interview", "Interview", "#f7dfa8", "They want to meet you"], ["offer", "Offer", "#c4f0da", "They want you"], ["rejected", "Said no", "#e4e6e0", "Their loss"]];
export function Jobs({ news, fill }: { news: Insights; fill: Fill }) {
  if (!news.jobs.length) return <Page title="Jobs" text="Every application, at the stage its newest email gives."><Empty icon={Briefcase} title="No applications yet" text="When an employer writes to you, Postie puts them on this board and moves them along by itself." fill={fill} /></Page>;
  return (
    <Page title="Jobs" text="Every application, at the stage its newest email gives. The cards move by themselves.">
      <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">{STAGES.map(([stage, name, paper, note]) => { const here = news.jobs.filter((j) => j.stage === stage); return (
        <section key={stage} aria-labelledby={`job-${stage}`} className="rounded-2xl p-2.5" style={{ background: paper }}><div className="flex items-center justify-between px-2 py-1.5"><h2 id={`job-${stage}`} className="!font-sans !text-base !font-semibold !tracking-normal">{name}</h2><span className="grid size-6 place-items-center rounded-full bg-white/70 text-[0.8125rem] font-semibold tabular-nums">{here.length}</span></div>
          {here.length ? <ul className="mt-1 grid gap-2">{here.map((j) => <li key={j.caseId}><a href={`#/case/${j.caseId}`} className="card block !p-3.5"><strong className="block font-semibold leading-snug">{j.company}</strong><span className="block text-[0.875rem] text-soft">{j.title}</span>{j.next && <span className="mt-2 block text-[0.875rem] font-medium">{j.next}{j.by && !j.next.includes(niceDate(j.by)) && `, by ${niceDate(j.by)}`}</span>}<span className="mt-2 block text-[0.8125rem] text-soft">{niceDate(j.date)}</span></a></li>)}</ul> : <p className="px-2 pb-3 pt-1 text-[0.875rem] text-ink/70">{note === "They want you" ? "Not yet" : "Nobody here"}</p>}</section>); })}</div>
    </Page>
  );
}

export function Services({ news, fill }: { news: Insights; fill: Fill }) {
  const down = news.services.filter((s) => !s.ok).length;
  if (!news.services.length) return <Page title="Services" text="Green and red lights for your websites, builds and tools."><Empty icon={Server} title="No services yet" text="Forward alerts from UptimeRobot, GitHub or your hosting, and each one gets a light here." fill={fill}
    how={["A service you use emails you: “your site is down”, “the build failed” or “you've used 80%”.", "That email reaches Postie, by itself or when you forward it.", "The service gets a red light. When the next email says it works again, the light turns green."]}
    example={<Sample rows={[["#d9492b", "shop.example.com", "UptimeRobot says it stopped answering", "Down"], ["#2fa56f", "website: tests", "GitHub says they passed", "OK"]]} />} /></Page>;
  return (
    <Page title="Services" text="Green and red lights, taken from the last email about each one.">
      <p role="status" className="card flex items-center gap-3 font-semibold" style={{ background: down ? "#fbe4df" : "#d9f2e5" }}>{down ? <CircleAlert size={21} className="text-postdark" aria-hidden="true" /> : <CircleCheck size={21} className="text-leaf" aria-hidden="true" />}{down ? `${count(down, "service")} ${down === 1 ? "has" : "have"} a problem` : "Everything is working"}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{news.services.map((s) => <li key={`${s.caseId}${s.name}`}><a href={`#/case/${s.caseId}`} className="card flex h-full items-start gap-3.5"><span aria-hidden="true" className={`lamp mt-1 ${s.ok ? "bg-[#2fa56f] text-[#2fa56f]" : "lamp-bad bg-post text-post"}`} /><span className="min-w-0"><strong className="block break-words font-semibold leading-snug">{s.name}</strong><span className={`block text-[0.875rem] font-medium ${s.ok ? "text-leaf" : "text-postdark"}`}>{s.ok ? "Working" : "Problem"} since {niceDate(s.since)}</span><span className="mt-1 block text-[0.875rem] text-soft">{s.note}. From {s.source}.</span></span></a></li>)}</ul>
      <p className="mt-4 text-[0.875rem] text-soft">Postie only knows what the emails say. It doesn't visit your websites.</p>
    </Page>
  );
}

function Lines({ title, none, lines, when }: { title: string; none: string; lines: MoneyLine[]; when: (l: MoneyLine) => string }) {
  return <section className="card"><h2>{title}</h2>{lines.length ? <ul className="mt-1.5 divide-y divide-line">{lines.slice(0, 12).map((l, i) => <li key={i}><a href={`#/case/${l.caseId}`} className="group flex items-baseline justify-between gap-4 py-2.5"><span className="min-w-0"><strong className="block truncate font-semibold group-hover:underline">{l.title}</strong><span className="block truncate text-[0.875rem] text-soft">{l.sender}{when(l)}</span></span><span className="shrink-0 font-semibold tabular-nums">{cash(l.value, l.currency)}</span></a></li>)}</ul> : <p className="mt-2 text-soft">{none}</p>}</section>;
}
export function Money({ news: { money: m, today }, fill }: { news: Insights; fill: Fill }) {
  if (!m.owe.length && !m.paid.length && !m.back.length && !m.renewals.length) return <Page title="Money" text="What you owe, what you paid and what renews soon."><Empty icon={Wallet} title="No amounts yet" text="Bills, receipts, refunds and renewals from your mail are added up here." fill={fill}
    how={["A bill, a receipt or a renewal notice comes in: a forwarded email, a pasted message or a photo of a letter.", "Postie looks for the amounts and the dates. It only counts an amount it finds word for word.", "To pay, paid, coming back and renewing soon are added up here. Postie never pays anything."]}
    example={<Sample rows={[["#d9492b", "Electricity bill", "To pay by 12 January", "$64"], ["#2fa56f", "Train ticket", "Paid", "$18"], ["#d9a441", "Music subscription", "Renews on 20 January", "$11"]]} />} /></Page>;
  const tiles: [string, string, string, string][] = [["To pay", sums(m.totals.owe) || "Nothing", "#f6d3c1", m.owe[0]?.date ? `First by ${niceDate(m.owe[0].date)}` : count(m.owe.length, "open bill")], ["Coming back to you", sums(m.totals.back) || "Nothing", "#cbdff8", count(m.back.length, "refund")], ["Paid in 90 days", sums(m.totals.paid) || "Nothing", "#c4f0da", count(m.paid.length, "receipt")]];
  return (
    <Page title="Money" text="Added up from amounts that Postie found word for word in your letters. Different currencies stay apart.">
      <dl className="grid gap-3 sm:grid-cols-3">{tiles.map(([k, v, paper, note]) => <div key={k} className="card" style={{ background: paper }}><dt className="text-[0.875rem] font-medium">{k}</dt><dd className="mt-1 break-words font-num text-[1.36rem] font-semibold leading-tight tracking-[-0.03em]">{v}</dd><dd className="mt-1 text-[0.875rem] text-ink/75">{note}</dd></div>)}</dl>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <Lines title="To pay" none="No open bills." lines={m.owe} when={(l) => (l.date ? `, by ${niceDate(l.date)}` : "")} />
        <section className="card"><h2>Renewing soon</h2>{m.renewals.length ? <ul className="mt-1.5 divide-y divide-line">{m.renewals.map((r) => { const left = daysBetween(today, r.date); return <li key={r.caseId}><a href={`#/case/${r.caseId}`} className="group flex items-center gap-3 py-2.5"><Repeat2 size={18} className="shrink-0 text-dusk" aria-hidden="true" /><span className="min-w-0 flex-1"><strong className="block truncate font-semibold group-hover:underline">{r.what}</strong><span className="block text-[0.875rem] text-soft">{left === 0 ? "Today" : `${niceDate(r.date)}, in ${count(left, "day")}`}</span></span>{r.value !== null && r.currency && <span className="font-semibold tabular-nums">{cash(r.value, r.currency)}</span>}</a></li>; })}</ul> : <p className="mt-2 text-soft">No subscriptions renew soon.</p>}</section>
        <Lines title="Paid" none="No receipts in the last 90 days." lines={m.paid} when={(l) => (l.date ? `, ${niceDate(l.date)}` : "")} />
        <Lines title="Coming back to you" none="No refunds on their way." lines={m.back} when={(l) => (l.date ? `, expected by ${niceDate(l.date)}` : "")} />
      </div>
    </Page>
  );
}

export function SundayLetter({ version, status }: { version: number; status: Status | null }) {
  const [letter, setLetter] = useState<Weekly | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { get<Weekly>("/api/weekly").then(setLetter, (e: Error) => setError(e.message)); }, [version]);
  return (
    <Page title="Sunday letter" text="Your week in one short letter. If you connect your email and turn reminders on, it also arrives every Sunday.">
      <Problem>{error}</Problem>
      {letter && <article className="airmail mx-auto max-w-2xl rounded-2xl p-2.5 shadow-[0_30px_50px_-34px_rgb(23_32_31/0.7)]"><div className="relative rounded-lg bg-[#fffdf6] p-6 font-type text-[1.1rem] leading-relaxed sm:p-10">
        <div className="flex items-start justify-between gap-4"><p className="text-soft">{niceDate(letter.from)} to {niceDate(letter.to)}</p><div className="postage-shadow -mt-2 w-24 rotate-3" aria-hidden="true"><div className="postage"><div className="grid h-20 place-items-center bg-[#cbdff8]"><Bird className="w-14" /></div></div></div></div>
        <p className="mt-4">{letter.greeting}</p>{letter.text.map((x) => <p key={x} className="mt-3">{x}</p>)}<p className="mt-5">{letter.closing}</p><p className="mt-1 font-type text-2xl italic">Postie</p>
      </div></article>}
      {letter && <div className="mt-5 text-center"><ReadAloud viaDeepgram={status?.canSpeak ?? false} text={[letter.greeting, ...letter.text, letter.closing].join(" ")} /></div>}
    </Page>
  );
}

const KNIT: [keyof Yarn, string, string, number][] = [["bills", "bill", "a stripe", 6], ["meetings", "meeting", "a reindeer", 4], ["jobs", "job email", "a star", 5], ["solved", "solved case", "a flashing light", 9], ["trips", "trip", "a pom-pom", 1], ["scams", "stopped scam", "a NOPE patch", 1]];
async function picture(svg: SVGSVGElement): Promise<Blob> {
  const copy = svg.cloneNode(true) as SVGSVGElement; copy.setAttribute("width", "880"); copy.setAttribute("height", "800"); copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const image = new Image(); image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1080; const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#16372c"; pen.fillRect(0, 0, 1080, 1080);
  for (let i = 0; i < 70; i++) { pen.fillStyle = "rgb(255 255 255 / 0.5)"; pen.beginPath(); pen.arc((i * 397) % 1080, (i * 233) % 1080, 2 + (i % 5), 0, 7); pen.fill(); }
  pen.drawImage(image, 100, 60, 880, 800); pen.fillStyle = "#fff6df"; pen.textAlign = "center"; pen.font = "italic 62px Georgia, serif"; pen.fillText("My mail knitted this.", 540, 950); pen.font = "32px Arial, sans-serif"; pen.fillText("Postie, the ugly sweater edition", 540, 1010);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error())), "image/png"));
}
/** A silly song about the reader's own mail, read aloud in the voice it deserves. */
function Song({ version, status }: { version: number; status: Status | null }) {
  const [song, setSong] = useState<Carol | null>(null);
  useEffect(() => { get<Carol>("/api/carol").then(setSong, () => {}); }, [version]);
  if (!song) return null;
  return (
    <section className="knit mt-3 rounded-3xl p-6 text-[#fff6df] sm:p-10"><div className="flex flex-wrap items-center justify-between gap-4"><div><p>Postie's terrible carol</p><h2 className="text-[1.469rem]">{song.title}</h2></div><ReadAloud text={song.verses.map((v) => v.join(" ")).join("\n\n")} viaDeepgram={status?.canSpeak ?? false} label="Perform it" className="btn bg-[#fff6df] text-ink hover:bg-white" /></div>
      <div className="mt-6 grid gap-x-10 gap-y-5 font-type text-[1.02rem] italic leading-snug sm:grid-cols-2">{song.verses.map((v) => <p key={v[0]}>{v[0]}<br />{v[1]}</p>)}</div></section>
  );
}

export function UglySweater({ news, fill, status, version }: { news: Insights; fill: Fill; status: Status | null; version: number }) {
  const y = news.sweater, worn = useSweater(), box = useRef<HTMLDivElement>(null), [error, setError] = useState<string | null>(null);
  const plain = !KNIT.some(([k]) => y[k] > 0), can = typeof navigator.canShare === "function";
  const give = async (share: boolean) => {
    setError(null);
    try {
      const blob = await picture(box.current!.querySelector("svg")!), file = new File([blob], "ugly-sweater.png", { type: "image/png" });
      if (share && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: "My mail knitted this. #hackmas" });
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { if ((e as Error).name !== "AbortError") setError("The picture couldn't be made in this browser."); }
  };
  return (
    <Page title="Ugly sweater" text="Knitted from your own mail. The more life throws at you, the uglier it gets.">
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div ref={box} className="knit relative overflow-hidden rounded-3xl p-6 sm:p-10"><Bird className="bob mx-auto w-full max-w-md" yarn={y} mood="proud" /><p className="text-center font-type text-2xl italic text-[#fff6df]">{plain ? "Still just green wool." : "It's hideous. I love it."}</p></div>
        <section className="card"><h2>What's in the wool</h2><ul className="mt-2 divide-y divide-line">{KNIT.map(([k, one, adds, most]) => <li key={k} className="flex items-center justify-between gap-3 py-2.5"><span>Every {one} adds {adds}{most === 1 && ", once"}</span><strong className="tabular-nums">{y[k]}</strong></li>)}</ul>
          <Problem>{error}</Problem>
          <div className="mt-4 flex flex-wrap gap-2.5"><button type="button" aria-pressed={Boolean(worn)} className="btn btn-main" onClick={() => setSweater(worn ? null : y)}>{worn ? <Check size={18} /> : <Gift size={18} />}{worn ? "Take it off" : "Wear it on every page"}</button><button type="button" className="btn btn-line" onClick={() => void give(false)}><Download size={18} />Save picture</button>{can && <button type="button" className="btn btn-line" onClick={() => void give(true)}><Share2 size={18} />Share</button>}</div>
          {plain && fill.show && <div className="mt-3"><FillButton fill={fill} /></div>}
          <p className="mt-3 text-[0.875rem] text-soft">The picture holds only the pattern. No names, amounts or words from your letters.</p></section>
      </div>
      <Song version={version} status={status} />
    </Page>
  );
}

/** One tile for each board, with its newest fact. */
export function Tiles({ news, onRadio }: { news: Insights; onRadio: () => void }) {
  const t = useWords(), down = news.services.filter((s) => !s.ok), job = news.jobs.find((j) => j.stage === "offer" || j.stage === "interview") ?? news.jobs[0], m = news.money;
  const look = "card group flex h-full w-full flex-col items-start text-left", face = (Icon: LucideIcon, paper: string) => <span className="wiggle grid size-10 place-items-center rounded-xl" style={{ background: paper }}><Icon size={20} aria-hidden="true" /></span>;
  const body = (title: string, fact: string) => <><span className="mt-3 flex w-full items-center justify-between gap-2 font-semibold">{t(title)}<ArrowRight size={16} className="shrink-0 text-soft transition-transform group-hover:translate-x-1" aria-hidden="true" /></span><span className="mt-0.5 text-[0.875rem] leading-snug text-soft">{fact}</span></>;
  return (
    <ul className="lively grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
      <li><button type="button" className={look} onClick={onRadio}>{face(Radio, "#f6d3c1")}{body("Postie Radio", "Your news in a minute")}</button></li>
      <li><a href="#/jobs" className={look}>{face(Briefcase, "#e2d8f7")}{body("Jobs", job ? `${job.company}: ${job.stage === "rejected" ? "said no" : job.stage}` : "Applications to offers")}</a></li>
      <li><a href="#/services" className={look}>{face(Server, down.length ? "#fbe4df" : "#c4f0da")}{body("Services", down.length ? `${down[0]!.name} has a problem` : news.services.length ? "All working" : "Lights for your websites")}</a></li>
      <li><a href="#/money" className={look}>{face(Wallet, "#f7dfa8")}{body("Money", m.owe.length ? `${sums(m.totals.owe)} to pay` : m.renewals[0] ? `${m.renewals[0].what} renews ${niceDate(m.renewals[0].date)}` : "Bills and renewals")}</a></li>
      <li><a href="#/weekly" className={look}>{face(Mail, "#cbdff8")}{body("Sunday letter", "Your week on one page")}</a></li>
      <li><a href="#/sweater" className={look}><Bird className="wiggle -my-1 h-12" yarn={news.sweater} />{body("Ugly sweater", "Knitted from your mail")}</a></li>
    </ul>
  );
}

export const Clash = ({ news }: { news: Insights }) => news.clashes.length ? (
  <section aria-label="Two things at once" className="rounded-2xl bg-[#fbe4df] p-4 text-ink">{news.clashes.map((c) => <div key={c.text} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1"><CalendarX2 size={20} className="shrink-0 text-postdark" aria-hidden="true" /><p className="min-w-0 flex-[1_1_18rem]"><strong className="font-semibold">Two things at once?</strong> {c.text}</p><span className="flex gap-4">{c.cases.map((id, i) => <a key={id} className="inline-flex min-h-9 items-center font-medium text-dusk underline" href={`#/case/${id}`}>{i ? "Second" : "First"}</a>)}</span></div>)}</section>
) : null;

export function Boards({ news, fill, onRadio }: { news: Insights; fill: Fill; onRadio: () => void }) {
  return (
    <Page title="Boards" text="The same mail, seen from different sides. Everything here is counted from letters Postie has read." action={<FillButton fill={fill} />}>
      <div className="grid gap-3"><Clash news={news} /><Tiles news={news} onRadio={onRadio} />
        <section className="card"><h2>What's new</h2>{news.notices.length ? <ul className="mt-1.5 divide-y divide-line">{news.notices.slice(0, 8).map((n) => <li key={n.id}><a href={n.href} className="group flex items-baseline justify-between gap-4 py-2.5"><span className="min-w-0"><strong className="font-semibold group-hover:underline">{n.title}</strong><span className="block text-[0.9rem] text-soft">{n.text}</span></span><span className="shrink-0 text-[0.875rem] text-soft">{niceDate(n.date)}</span></a></li>)}</ul> : <p className="mt-2 text-soft">Nothing new.</p>}<a href="#/dates" className="mt-2 inline-flex min-h-10 items-center gap-2 font-medium text-dusk underline"><CalendarDays size={17} aria-hidden="true" />See all dates</a></section></div>
    </Page>
  );
}
