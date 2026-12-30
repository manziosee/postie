import { useEffect, useState } from "react";
import { get, niceDate, type SharedCase } from "../api.ts";
import { Problem, Stamp } from "../components/ui.tsx";

/** One case, opened by someone its owner trusts. Nothing can be changed here. */
export function Shared({ token }: { token: string }) {
  const [data, setData] = useState<SharedCase | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { get<SharedCase>(`/api/shared/${encodeURIComponent(token)}`).then(setData, () => setError("This link has ended, or it was taken back.")); }, [token]);
  if (!data) return <div><div className="wrap min-h-[60vh] py-16">{error ? <Problem>{error}</Problem> : <p role="status">Fetching the letters…</p>}</div></div>;
  const c = data.case;
  return (
    <div><div className="mx-auto max-w-3xl px-4 pb-24 pt-8 sm:px-6"><p className="rounded-xl bg-[#cbdff8] px-4 py-3">Someone shared this case with you so you can help. You can read it, but not change it.</p>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-5"><div><h1 className="text-[clamp(1.404rem,3.108vw,2.056rem)]">{c.title}</h1><p className="mt-2 text-lg text-soft">{c.sender}{c.reference && `, reference ${c.reference}`}</p></div><Stamp state={c.state} size="1.3rem" /></div>
      <ol className="thread mt-8">{data.letters.map((l, i) => <li key={i} className="thread-item"><span className={`thread-dot ${l.direction === "out" ? "border-dusk bg-dusk" : "border-night bg-white"}`} /><article className="paper rounded-xl p-5"><p className="flex flex-wrap justify-between gap-3"><strong>{l.direction === "in" ? "They wrote" : "Sent"}: {l.title}</strong><time className="text-soft" dateTime={l.date}>{niceDate(l.date)}</time></p><p className="mt-2 whitespace-pre-wrap">{l.text}</p></article></li>)}
        {data.draft && <li className="thread-item"><span className="thread-dot border-post bg-snow" /><article className="rounded-xl border-2 border-dashed border-post p-5"><strong>A letter ready to be checked</strong><p className="mt-2 whitespace-pre-wrap font-type text-lg">{data.draft}</p></article></li>}</ol>
    </div></div>
  );
}
