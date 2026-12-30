import { CircleHelp, FileSearch, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { count, get, send, type ContractCheck, type Detail, type Mode, type Status } from "../api.ts";
import { Consent, hasAgreed } from "../components/Consent.tsx";
import { Bird, Problem } from "../components/ui.tsx";
import { CONTRACT } from "../contract.ts";
import { useShell } from "../shell.ts";
import { useWords } from "../words.ts";

/** "Check before I sign": rules point at the sentences that surprise people later. An AI looks only if the reader asks. */
export function Sign({ id, mode, status }: { id: string; mode: Mode; status: Status | null }) {
  const t = useWords(), shell = useShell(), [text, setText] = useState(""), [found, setFound] = useState<ContractCheck | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [asking, setAsking] = useState(false), result = useRef<HTMLElement>(null);
  const look = async (closer = false, given = text) => {
    if (!given.trim() || busy) return;
    setBusy(true); setError(null);
    try { setFound(await send<ContractCheck>("/api/contract", closer ? { text: given, closer, consent: "yes" } : { text: given })); setTimeout(() => result.current?.focus()); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { if (id) get<Detail>(`/api/cases/${id}`).then(({ letters }) => { const body = letters.findLast((l) => l.direction === "in")?.body ?? ""; setText(body); void look(false, body); }, (e: Error) => setError(e.message)); }, [id]);
  return (
    <div className={`lively ${shell ? "wrap" : "wrap min-h-[70vh] pb-28 pt-28"}`}>
      <h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">{t("Check before I sign")}</h1><p className="mt-1 max-w-[62ch] text-soft">Paste a contract. Postie points at the sentences that cost people money later, and says what they mean.</p>
      <div className="mt-4 grid items-start gap-3 lg:grid-cols-2">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void look(); }}>
          <label htmlFor="contract" className="font-semibold">The contract</label>
          <textarea id="contract" className="field mt-2 min-h-72 resize-y" maxLength={20000} value={text} placeholder="Paste a phone plan, gym, rent or job contract here" onChange={(e) => { setText(e.target.value); setFound(null); }} />
          <div className="mt-3 flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={busy || !text.trim()}><FileSearch size={18} />{busy ? "Looking…" : "Check it"}</button><button type="button" className="btn btn-line" onClick={() => { setText(CONTRACT); setFound(null); }}>Try an example</button></div>
          <Problem>{error}</Problem>
          <p className="mt-3 text-[0.875rem] text-soft">Postie's own computer checks it with fixed rules, and doesn't keep it. It knows English contracts best. On paper? <a className="underline" href={mode === "demo" ? "#/demo" : "#/office"}>Add photos as a letter</a> first.</p>
        </form>
        {found ? (
          <section ref={result} tabIndex={-1} aria-live="polite" className="rounded-2xl bg-[#e2d8f7] p-5 outline-none">
            <h2 className="text-[1.224rem]">{found.clues.length ? `${count(found.clues.length, "thing")} to know before you sign` : "Postie found none of the usual traps"}</h2>
            <p className="mt-1.5">{found.clues.length ? "None of these is forbidden. But ask about them first." : "That doesn't prove it's a good contract. Read it slowly, and ask about anything you don't understand."}</p>
            {found.clues.length > 0 && <ol className="mt-4 grid gap-2">{found.clues.map((c) => <li key={c.id} className="rounded-xl bg-white/85 px-4 py-3"><strong className="block font-semibold">{c.title}</strong><span className="block">{c.means}</span><q className="mt-1.5 block break-words font-type text-[0.95rem] text-ink/75">{c.quote}</q><span className="mt-2 flex items-start gap-2 text-[0.9rem] font-medium"><CircleHelp size={18} className="mt-0.5 shrink-0 text-dusk" aria-hidden="true" /><span>Ask: “{c.ask}”</span></span></li>)}</ol>}
            {found.missing.length > 0 && <div className="mt-3 rounded-xl bg-white/85 px-4 py-3"><strong className="font-semibold">Postie couldn't find</strong><ul className="list-disc pl-5">{found.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
            <p className="mt-4 text-[0.875rem]">{found.by === "ai" ? "An AI looked closer. It can miss things or be wrong. " : ""}This isn't legal advice. For a home, a loan or a job, let someone who knows contracts read it too.</p>
            {found.by === "rules" && status?.canRead && <button type="button" className="btn btn-line mt-3" disabled={busy} onClick={() => hasAgreed(mode) ? void look(true) : setAsking(true)}><Sparkles size={18} />Ask the AI to look closer</button>}
          </section>
        ) : (
          <section className="card grid justify-items-center gap-1 !py-8 text-center"><Bird className="bob w-32" /><h2>You're allowed to take it home</h2><p className="max-w-[40ch] text-soft">If someone says you must sign right now, that is a reason to wait.</p></section>
        )}
      </div>
      {asking && <Consent mode={mode} reader={status?.brain ?? null} message onClose={() => setAsking(false)} onAgree={() => { setAsking(false); void look(true); }} />}
    </div>
  );
}
