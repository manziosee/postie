import { ArrowRight, Check, LifeBuoy, RotateCcw, Search, Share2, ShieldAlert, ShieldCheck, ShieldQuestion, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { send, type Checked, type Mode, type Status } from "../api.ts";
import { Consent, hasAgreed } from "../components/Consent.tsx";
import { Bird, Problem } from "../components/ui.tsx";
import { ROUNDS } from "../game.ts";
import { useShell } from "../shell.ts";
import { useWords } from "../words.ts";

const useFrame = () => useShell() ? "wrap" : "wrap min-h-[70vh] pb-28 pt-28";

/** Marks the sentences that gave the message away. */
function Marked({ text, quotes, scam }: { text: string; quotes: string[]; scam: boolean }) {
  const spots = quotes.map((q) => [text.indexOf(q), q.length] as const).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = []; let at = 0;
  for (const [i, n] of spots) { if (i < at) continue; out.push(text.slice(at, i), <mark key={i} className={`rounded px-0.5 text-ink ${scam ? "bg-[#ffc9bb]" : "bg-[#b6ecd0]"}`}>{text.slice(i, i + n)}</mark>); at = i + n; }
  return <>{out}{text.slice(at)}</>;
}

const TITLES = ["Everyone starts somewhere", "Everyone starts somewhere", "Not bad, keep your eyes open", "Good nose for trouble", "Nearly nothing gets past you", "Nothing gets past you"];

export function Game() {
  const [round, setRound] = useState(0), [said, setSaid] = useState<boolean[]>([]), [shared, setShared] = useState<string | null>(null), next = useRef<HTMLButtonElement>(null);
  const over = round >= ROUNDS.length, r = ROUNDS[Math.min(round, ROUNDS.length - 1)]!, told = said.length > round, right = said.filter((x, i) => x === ROUNDS[i]!.scam).length;
  useEffect(() => { if (told) next.current?.focus({ preventScroll: true }); }, [told]);
  useEffect(() => { if (round) window.scrollTo({ top: 0, behavior: "instant" }); }, [round]);
  const share = async () => {
    const text = `I got ${right} of ${ROUNDS.length} in Postie's “Real or scam?”. Can you do better?`, url = `${location.origin}/#/game`;
    try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); setShared("Copied. Paste it anywhere."); } }
    catch (e) { if ((e as Error).name !== "AbortError") setShared(`${text} ${url}`); }
  };
  const dots = <ol aria-label="Your answers" className="flex gap-1.5">{ROUNDS.map((x, i) => { const ok = said[i] === x.scam; return <li key={x.from} className={`grid size-7 place-items-center rounded-full text-white ${said.length > i ? ok ? "bg-leaf" : "bg-postdark" : i === round ? "bg-white shadow-[inset_0_0_0_2px_#fff] ring-2 ring-sun" : "bg-white/20"}`}><span className="sr-only">{`Message ${i + 1}: ${said.length > i ? ok ? "right" : "wrong" : "not answered"}`}</span>{said.length > i && (ok ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />)}</li>; })}</ol>;
  return (
    <div className={useFrame()}>
      <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl bg-night text-white"><div className="airmail h-2.5" />
        <div className="p-5 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">Real <em>or scam?</em></h1>{dots}</div>
          {over ? (
            <div className="flex flex-col items-center pt-6 text-center">
              <Bird className="hop w-40" mood={right > 3 ? "proud" : "calm"} />
              <p className="mt-3 font-title text-[2.21rem] leading-none">{right} of {ROUNDS.length}</p><h2 className="mt-3 text-[1.224rem]">{TITLES[right]}</h2>
              <p className="mt-2 max-w-[44ch] text-[#c3cfcd]">Remember one thing: if a message is in a hurry, you don't have to be.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5"><button type="button" autoFocus className="btn btn-main" onClick={() => void share()}><Share2 size={18} />Share my score</button><a href="#/check" className="btn btn-night"><Search size={18} />Check a message of mine</a><button type="button" className="btn btn-night" onClick={() => { setRound(0); setSaid([]); setShared(null); }}><RotateCcw size={18} />Play again</button></div>
              <p role="status" className="mt-3 min-h-6 text-[#c3cfcd]">{shared}</p>
            </div>
          ) : (
            <>
              <div key={round} className="drop paper mt-6 rounded-2xl p-5 text-ink sm:p-7"><p className="flex flex-wrap justify-between gap-x-4 text-[0.9rem] text-soft"><strong className="font-semibold text-ink">{r.from}</strong>{r.kind}</p>
                <p className="mt-3 font-type text-[1.1rem] leading-relaxed">{told ? <Marked text={r.text} quotes={r.clues.map((c) => c.quote)} scam={r.scam} /> : r.text}</p></div>
              <div aria-live="polite">{told && (
                <div className="mt-6"><h2 className="flex items-center gap-2.5 text-[1.224rem]">{r.scam ? <ShieldAlert className="text-[#ff9c85]" aria-hidden="true" /> : <ShieldCheck className="text-[#7fdcae]" aria-hidden="true" />}{said[round] === r.scam ? "Right!" : "Not this time."} {r.verdict}</h2>
                  <ul className="mt-3 grid gap-2.5">{r.clues.map((c) => <li key={c.quote} className="rounded-xl bg-white/10 px-4 py-3"><q className="font-type">{c.quote}</q><span className="mt-0.5 block text-[#d5dedc]">{c.why}</span></li>)}</ul></div>)}</div>
              <div className="mt-6 flex flex-wrap items-center gap-3">{told
                ? <button ref={next} type="button" className="btn btn-main" onClick={() => setRound(round + 1)}>{round === ROUNDS.length - 1 ? "See my score" : "Next message"}<ArrowRight size={18} /></button>
                : <><button type="button" className="btn flex-1 bg-[#b6ecd0] text-ink hover:bg-[#cdf5df]" onClick={() => setSaid([...said, false])}><ShieldCheck size={20} />It's real</button><button type="button" className="btn flex-1 bg-[#ffc9bb] text-ink hover:bg-[#ffdacf]" onClick={() => setSaid([...said, true])}><ShieldAlert size={20} />It's a scam</button></>}</div>
            </>
          )}
          <p className="mt-6 text-[0.875rem] text-[#a9b7b5]">All five are invented, and so are the names. The game runs in your browser and sends nothing.</p>
        </div>
      </div>
    </div>
  );
}

const SHOW = {
  scam: { icon: ShieldAlert, title: "This looks like a scam", text: "Don't answer, don't pay, and don't open the link.", paper: "#fbe4df" },
  careful: { icon: ShieldQuestion, title: "Be careful with this one", text: "Something is odd. Check it another way before you do anything.", paper: "#f7dfa8" },
  unknown: { icon: Search, title: "Postie found no warning signs", text: "That doesn't prove it's safe. If you're not sure, call the sender on a number you already have.", paper: "#e4e6e0" },
} as const;

/** Paste one message. The first answer comes from rules; an AI looks only if the reader asks for it. */
export function ScamCheck({ mode, status }: { mode: Mode; status: Status | null }) {
  const t = useWords(), [text, setText] = useState(""), [found, setFound] = useState<Checked | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [asking, setAsking] = useState(false), result = useRef<HTMLElement>(null);
  const look = async (closer = false) => {
    if (!text.trim() || busy) return;
    setBusy(true); setError(null);
    try { setFound(await send<Checked>("/api/check", closer ? { text, closer, consent: "yes" } : { text })); setTimeout(() => result.current?.focus({ preventScroll: false })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const s = found && SHOW[found.verdict];
  return (
    <div className={`lively ${useFrame()}`}>
      <h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">{t("Scam check")}</h1><p className="mt-1 max-w-[62ch] text-soft">Paste a message that worries you. Postie looks for the usual tricks and shows you each one.</p>
      <div className="mt-4 grid items-start gap-3 lg:grid-cols-2">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void look(); }}>
          <label htmlFor="suspect" className="font-semibold">The message</label>
          <textarea id="suspect" className="field mt-2 min-h-44 resize-y" maxLength={5000} value={text} placeholder="Paste the text message, email or letter here" onChange={(e) => { setText(e.target.value); setFound(null); }} />
          <div className="mt-3 flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={busy || !text.trim()}><Search size={18} />{busy ? "Looking…" : "Check it"}</button><button type="button" className="btn btn-line" onClick={() => { setText(ROUNDS[2]!.text); setFound(null); }}>Try an example</button></div>
          <Problem>{error}</Problem>
          <p className="mt-3 text-[0.875rem] text-soft">Postie's own computer checks it with fixed rules, and doesn't keep it. It knows English messages best.</p>
        </form>
        {found && s ? (
          <section ref={result} tabIndex={-1} aria-live="polite" className="rounded-2xl p-5 text-ink outline-none" style={{ background: s.paper }}>
            <h2 className="flex items-center gap-2.5 text-[1.224rem]"><s.icon className="shrink-0" aria-hidden="true" />{s.title}</h2><p className="mt-1.5">{s.text}</p>
            {found.clues.length > 0 && <ul className="mt-4 grid gap-2">{found.clues.map((c) => <li key={c.reason} className="rounded-xl bg-white/85 px-4 py-3"><strong className="block font-semibold">{c.reason}</strong><q className="mt-1 block break-words font-type text-[0.95rem]">{c.quote}</q></li>)}</ul>}
            {found.verdict !== "unknown" && <a href="#/rescue" className="btn btn-dark mt-4"><LifeBuoy size={18} />I already sent money or a code</a>}
            {found.by === "ai" ? <p className="mt-4 text-[0.875rem]">An AI looked closer. It can be wrong too.</p>
              : status?.canRead && <button type="button" className="btn btn-line mt-4" disabled={busy} onClick={() => hasAgreed(mode) ? void look(true) : setAsking(true)}><Sparkles size={18} />Ask the AI to look closer</button>}
          </section>
        ) : (
          <section className="card grid justify-items-center gap-1 !py-8 text-center"><Bird className="bob w-32" /><h2>Three questions that stop most scams</h2>
            <ol className="mt-2 grid gap-1.5 text-left">{["Does it want money, a code or a password?", "Does it hurry you, or ask you to keep a secret?", "Can you check it on a number you already had?"].map((x, i) => <li key={x} className="flex gap-3"><strong className="font-num font-semibold text-post">{i + 1}</strong>{x}</li>)}</ol>
            <a href="#/game" className="btn btn-line mt-4">Play “Real or scam?”</a></section>
        )}
      </div>
      {asking && <Consent mode={mode} reader={status?.brain ?? null} message onClose={() => setAsking(false)} onAgree={() => { setAsking(false); void look(true); }} />}
    </div>
  );
}
