import { ArrowDownLeft, ArrowUpRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { count, get, niceDate, type ListedLetter } from "../api.ts";
import { Problem, Stamp } from "../components/ui.tsx";

const FILTERS = [["all", "All"], ["in", "They wrote"], ["out", "You wrote"]] as const;

export function Letters({ version }: { version: number }) {
  const [letters, setLetters] = useState<ListedLetter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [words, setWords] = useState("");
  useEffect(() => { get<ListedLetter[]>("/api/letters").then(setLetters, (e: Error) => setError(e.message)); }, [version]);
  const q = words.trim().toLowerCase();
  const shown = (letters ?? []).filter((l) => (filter === "all" || l.direction === filter) && (!q || `${l.sender} ${l.caseTitle} ${l.title} ${l.summary} ${l.body}`.toLowerCase().includes(q)));
  const years = [...new Set(shown.map((l) => l.date.slice(0, 7)))];

  return (
    <div className="frame"><div className="wrap min-h-[70vh] pb-24 pt-14 sm:pt-20">
      <h1 className="text-[clamp(1.532rem,3.108vw,2.419rem)]">Every letter, <em>in one place</em></h1>
      <div className="mt-10 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-[1_1_18rem]"><Search size={20} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-soft" /><label htmlFor="find" className="sr-only">Search your letters</label><input id="find" type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search a sender, a word or an amount" className="field !rounded-full !pl-13" /></div>
        <div className="flex rounded-full bg-ice p-1" role="group" aria-label="Show">{FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-11 rounded-full px-4 font-medium ${filter === id ? "bg-white shadow-sm" : "text-soft hover:text-ink"}`}>{label}</button>)}</div>
      </div>
      <Problem>{error}</Problem>
      <p className="mt-6 text-soft" role="status">{letters ? count(shown.length, "letter") : error ? "" : "Fetching the letters…"}</p>
      {letters && !shown.length && <p className="mt-6 rounded-2xl bg-ice px-7 py-12 text-lg">{letters.length ? "No letter matches that. Try fewer words." : "No letters yet. Add one in the post office."}</p>}
      {years.map((month) => (
        <section key={month} className="mt-10 grid gap-x-10 gap-y-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <h2 className="text-3xl lg:sticky lg:top-28 lg:self-start">{new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <ul className="sheet divide-y divide-line border-y border-line">
            {shown.filter((l) => l.date.startsWith(month)).map((l) => (
              <li key={l.id}><a href={`#/case/${l.caseId}`} className="group -mx-4 grid items-center gap-x-5 gap-y-3 rounded-xl px-4 py-5 transition-colors hover:bg-ice sm:grid-cols-[2.75rem_minmax(0,1fr)_auto]">
                <span className={`grid size-11 place-items-center rounded-full max-sm:hidden ${l.direction === "in" ? "bg-ice group-hover:bg-white" : "bg-ink text-white"}`}>{l.direction === "in" ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}</span>
                <span className="min-w-0"><span className="flex flex-wrap items-baseline gap-x-3"><strong className="text-lg font-semibold tracking-tight">{l.direction === "in" ? l.sender : `You, to ${l.sender}`}</strong><span className="text-soft">{niceDate(l.date)}</span></span><span className="line-clamp-2 text-soft">{l.summary}</span></span>
                <Stamp state={l.state} size="0.72rem" />
              </a></li>
            ))}
          </ul>
        </section>
      ))}
    </div></div>
  );
}
