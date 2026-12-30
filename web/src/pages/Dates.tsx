import { CalendarPlus } from "lucide-react";
import { count, daysBetween, nextOnes, REPEATS, type CaseCard, type Coming, type Overview } from "../api.ts";
import { Scene, Stamp } from "../components/ui.tsx";

interface Item { c: CaseCard; date: string; mine: boolean; left: number }

const escape = (s: string) => s.replace(/[\\;,]/g, (x) => `\\${x}`).replace(/\r?\n/g, "\\n");

function saveToCalendar({ c, date, mine }: Item) {
  const day = date.replaceAll("-", "");
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Postie//EN", "BEGIN:VEVENT", `UID:${c.id}-${day}@postie`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${escape(mine ? `${c.title}: ${c.action ?? "act today"}` : `${c.sender} should have answered`)}`, "END:VEVENT", "END:VCALENDAR"];
  download(lines, c.title);
}

function download(lines: string[], name: string) {
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveMeeting(e: Coming) {
  const day = e.date.replaceAll("-", ""), next = new Date(Date.parse(`${e.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
  const rule = e.repeats && { daily: "FREQ=DAILY", weekdays: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", weekly: "FREQ=WEEKLY", fortnightly: "FREQ=WEEKLY;INTERVAL=2", monthly: "FREQ=MONTHLY" }[e.repeats];
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Postie//EN", "BEGIN:VEVENT", `UID:${e.caseId}-${day}${e.time?.replace(":", "") ?? ""}@postie`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    ...(e.time ? [`DTSTART:${day}T${e.time.replace(":", "")}00`, "DURATION:PT1H"] : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`]), ...(rule ? [`RRULE:${rule}`] : []), `SUMMARY:${escape(e.what)}`, ...(e.place ? [`LOCATION:${escape(e.place)}`] : []), "END:VEVENT", "END:VCALENDAR"];
  download(lines, e.what);
}

export function Dates({ data }: { data: Overview }) {
  const items = data.cases.filter((c) => c.state !== "solved" && c.state !== "scam").flatMap((c): Item[] => {
    const date = c.replyExpectedBy ?? c.respondBy;
    return date ? [{ c, date, mine: !c.replyExpectedBy, left: daysBetween(data.today, date) }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const groups = [["Late", items.filter((i) => i.left < 0)], ["In the next 7 days", items.filter((i) => i.left >= 0 && i.left <= 7)], ["Later", items.filter((i) => i.left > 7)]] as const;
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
  const next = items.find((i) => i.left >= 0), meetings = nextOnes(data.agenda), soon = meetings[0] && (!next || meetings[0].date <= next.date) ? meetings[0] : undefined;

  return (
    <>
      <section className="scene"><Scene wide eager at="100% 100%" /><div className="frame !border-transparent"><div className="wrap pb-44 pt-12 sm:pb-52 sm:pt-16"><h1 className="max-w-[16ch] text-[clamp(1.596rem,3.234vw,2.48rem)]">{soon ? (soon.date === data.today ? `${soon.what} is today` : `${soon.what} is in ${count(daysBetween(data.today, soon.date), "day")}`) : next ? (next.left === 0 ? "One date is today" : `Next date in ${count(next.left, "day")}`) : items.length ? `${count(items.length, "date")} ${items.length === 1 ? "has" : "have"} passed` : "No dates coming up"}</h1><p className="mt-4 max-w-[46ch] text-lg">Dates you have to meet, and dates other people promised you.</p></div></div></section>
      {items.length + meetings.length === 0 && <div className="rule"><div className="frame"><div className="wrap min-h-60 py-10 text-soft"><p className="max-w-[60ch]">Postie fills this page by itself when it reads a letter or an email. It looks for:</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">{[["Meetings and bookings", "“Your interview is on 7 January at 14:00.” It stays until the day, even after the case is solved."], ["Things you must do", "“Please pay by 15 January.” It leaves when you've done it."], ["Answers they owe you", "“We will reply within 14 days.” It turns late if nobody answers."]].map(([title, text]) => <li key={title} className="card"><strong className="block font-semibold text-ink">{title}</strong><span className="mt-1 block">{text}</span></li>)}</ul>
        <a href={data.mode === "demo" ? "#/demo" : "#/connect"} className="btn btn-dark mt-6">{data.mode === "demo" ? "Open a sample letter" : "Connect email"}</a></div></div></div>}
      {meetings.length > 0 && <section className="rule"><div className="frame"><div className="wrap grid gap-x-10 gap-y-6 py-12 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <h2 className="text-3xl">Meetings and bookings</h2>
        <ul className="sheet divide-y divide-line">{meetings.slice(0, 20).map((e, i) => (
          <li key={i} className="grid items-center gap-x-7 gap-y-3 py-4 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]">
            <p className="flex items-baseline gap-2 sm:block"><span className="font-num font-semibold text-4xl leading-none tabular-nums">{part(e.date, { day: "numeric" })}</span><span className="block text-soft">{part(e.date, { month: "long" })}</span></p>
            <div className="min-w-0"><a href={`#/case/${e.caseId}`} className="font-semibold underline-offset-4 hover:underline">{e.what}</a><p className="mt-0.5 break-words text-soft">{[part(e.date, { weekday: "long" }), e.time, e.repeats && REPEATS[e.repeats], e.place].filter(Boolean).join(", ")}</p></div>
            <button type="button" className="btn btn-line justify-self-start" onClick={() => saveMeeting(e)}><CalendarPlus size={18} />Add to calendar</button>
          </li>))}</ul>
      </div></div></section>}
      {groups.filter(([, list]) => list.length).map(([name, list]) => (
        <section key={name} className="rule"><div className="frame"><div className="wrap grid gap-x-10 gap-y-6 py-12 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <h2 className={`text-3xl ${name === "Late" ? "text-post" : ""}`}>{name}</h2>
          <ul className="sheet divide-y divide-line">
            {list.map((i) => (
              <li key={i.c.id} className="grid items-center gap-x-7 gap-y-3 py-5 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]">
                <p className="flex items-baseline gap-2 sm:block"><span className="font-num font-semibold text-6xl leading-none tracking-[-0.04em] tabular-nums">{part(i.date, { day: "numeric" })}</span><span className="block text-soft">{part(i.date, { month: "long" })}</span></p>
                <div><a href={`#/case/${i.c.id}`} className="text-xl font-semibold tracking-tight underline-offset-4 hover:underline">{i.mine ? (i.c.action ?? i.c.title) : `${i.c.sender} should answer`}</a><p className="mt-1 text-soft">{i.c.title}, {i.left < 0 ? `${count(-i.left, "day")} late` : i.left === 0 ? "today" : `${count(i.left, "day")} left`}</p></div>
                <div className="flex flex-wrap items-center gap-4"><Stamp state={i.c.state} size="0.76rem" />{i.left >= 0 && <button type="button" className="btn btn-line" onClick={() => saveToCalendar(i)}><CalendarPlus size={18} />Add to calendar</button>}</div>
              </li>
            ))}
          </ul>
        </div></div></section>
      ))}
    </>
  );
}
