import { ArrowLeft, Check, Copy, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { count, daysBetween, fullDate, get, niceDate, send, type Conflict, type Detail, type Draft, type Letter, type Status } from "../api.ts";
import { LanguagePicker, useExplained } from "../components/Language.tsx";
import { SenderForm, signed, useSender } from "../components/Sender.tsx";
import { Problem, ReadAloud, Stamp } from "../components/ui.tsx";

type Act = (work: () => Promise<unknown>) => Promise<boolean>;

export function CasePage({ id, status, version, refresh }: { id: string; status: Status | null; version: number; refresh: () => Promise<void> }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => get<Detail>(`/api/cases/${id}`).then(setDetail, (e: Error) => setError(e.message)), [id]);
  useEffect(() => { void load(); }, [load, version]);

  const act: Act = async (work) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await Promise.all([load(), refresh()]);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!detail) return <div className="wrap min-h-[60vh] py-16">{error ? <><Problem>{error}</Problem><a className="btn btn-dark mt-6" href="#/office">Back to the post office</a></> : <p role="status">Fetching the letters…</p>}</div>;
  const { case: c, letters, draft, conflicts, today } = detail;
  const latest = letters.findLast((l) => l.direction === "in");
  const conflict = conflicts.findLast((x) => !x.settled_by) ?? conflicts.at(-1);
  const suggestion = letters.find((l) => l.suggestedCase);

  return (
    <>
      <section className="rule">
        <div className="frame"><div className="wrap pb-12 pt-7">
          <a href="#/office" className="inline-flex min-h-11 items-center gap-2 text-soft hover:text-ink hover:underline"><ArrowLeft size={20} />All pigeonholes</a>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-6">
            <div className="min-w-0">
              <h1 className="text-[clamp(2.4rem,5vw,4rem)]">{c.title}</h1>
              <p className="mt-3 text-lg text-soft">{c.sender}{c.reference && `, reference ${c.reference}`}</p>
            </div>
            <Stamp state={c.state} size="clamp(1.6rem, 4vw, 2.3rem)" />
          </div>
        </div></div>
      </section>

      <div className="rule"><div className="frame"><div className="wrap grid items-start gap-x-12 gap-y-10 py-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid gap-8 lg:order-2 lg:sticky lg:top-28">
          <Problem>{error}</Problem>
          {suggestion?.suggestedCase && (
            <section className="rounded-2xl bg-ice p-6">
              <h2 className="text-[2rem]">Is this about "{suggestion.suggestedCase.title}"?</h2>
              <p className="mt-2">It's from the same sender, but the reference is different.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="btn btn-dark" disabled={busy} onClick={async () => {
                  setBusy(true);
                  try {
                    const { caseId } = await send<{ caseId: string }>(`/api/letters/${suggestion.id}/belongs`, { yes: true });
                    await refresh();
                    location.hash = `#/case/${caseId}`;
                  } catch (e) { setError((e as Error).message); setBusy(false); }
                }}>Yes, put them together</button>
                <button type="button" className="btn btn-line" disabled={busy} onClick={() => act(() => send(`/api/letters/${suggestion.id}/belongs`, { yes: false }))}>No, keep it apart</button>
              </div>
            </section>
          )}
          {c.state === "scam" && latest ? <Scam letter={latest} status={status} /> : (
            <>
              {draft && <DraftBox key={draft.id} draft={draft} today={today} busy={busy} act={act} />}
              {!draft && c.state !== "solved" && (
                <section className="rounded-2xl bg-ice p-6">
                  <h2 className="text-[2rem]">{c.action ?? (c.replyExpectedBy ? "Nothing to do but wait" : "Nothing to do for now")}</h2>
                  <p className="mt-2 text-lg">
                    {c.respondBy ? (daysBetween(today, c.respondBy) < 0 ? `This was due on ${niceDate(c.respondBy)}. It's still worth doing: contact them today.` : `Do this by ${niceDate(c.respondBy)}. That's ${count(daysBetween(today, c.respondBy), "day")} from now.`)
                      : c.replyExpectedBy ? `They should answer by ${niceDate(c.replyExpectedBy)}. If they don't, Postie will write a follow-up for you.` : c.action ? "There's no fixed date in the letter." : "Postie will keep the letters together and tell you when something changes."}
                  </p>
                  {c.action && c.respondBy && <button type="button" className="btn btn-main mt-5" disabled={busy} onClick={() => act(() => send(`/api/cases/${id}/done`))}><Check size={20} />I've done this</button>}
                </section>
              )}
            </>
          )}
          {conflict && c.state !== "scam" && <Mismatch conflict={conflict} letters={letters} />}
          <div className="flex flex-wrap gap-3">
            {c.state !== "scam" && latest && <Listen letter={latest} canSpeak={status?.canSpeak ?? false} />}
            {c.state === "solved" ? <button type="button" className="btn btn-line" disabled={busy} onClick={() => act(() => send(`/api/cases/${id}/reopen`))}>Open this again</button>
              : c.state !== "scam" && <button type="button" className="btn btn-line" disabled={busy} onClick={() => act(() => send(`/api/cases/${id}/solve`))}><Check size={20} />This is solved</button>}
          </div>
          {status?.canRead && !draft && c.state !== "scam" && c.state !== "solved" && <Write busy={busy} onWrite={(purpose) => act(() => send(`/api/cases/${id}/reply`, { purpose }))} />}
        </div>

        <section aria-labelledby="story" className="lg:order-1">
          <h2 id="story" className="text-[2.1rem]">The story so far</h2>
          <div className="mt-4"><LanguagePicker /></div>
          <Timeline detail={detail} />
        </section>
      </div></div></div>
    </>
  );
}

function Listen({ letter, canSpeak }: { letter: Letter; canSpeak: boolean }) {
  const said = useExplained(letter);
  return <ReadAloud className="btn btn-line" viaDeepgram={canSpeak} label="Read the latest letter to me" lang={said.lang} text={said.text} />;
}

function Timeline({ detail: { letters, case: c, today } }: { detail: Detail }) {
  const late = c.state === "overdue" && c.replyExpectedBy ? daysBetween(c.replyExpectedBy, today) : 0;
  return (
    <ol className="thread mt-6">
      {letters.map((l) => <Entry key={l.id} letter={l} />)}
      {late > 0 && (
        <li className="thread-item">
          <span className="thread-dot border-post bg-snow" />
          <div className="rounded-xl border-[3px] border-dashed border-post px-6 py-7">
            <p className="font-title text-4xl text-post">No reply</p>
            <p className="mt-1 text-lg">{c.sender} should have answered by {niceDate(c.replyExpectedBy!)}. It is now {count(late, "day")} late.</p>
          </div>
        </li>
      )}
      {c.state === "waiting" && c.replyExpectedBy && (
        <li className="thread-item">
          <span className="thread-dot border-dusk bg-snow" />
          <div className="rounded-xl border-2 border-dashed border-[#a5ada8] px-6 py-5"><p className="text-lg">Waiting for their answer, due {niceDate(c.replyExpectedBy)}</p></div>
        </li>
      )}
    </ol>
  );
}

function Entry({ letter: l }: { letter: Letter }) {
  const mine = l.direction === "out";
  const said = useExplained(l);
  const doubts = l.facts ? [...l.facts.unreadable, ...l.facts.unverified] : [];
  return (
    <li className="thread-item">
      <span className={`thread-dot ${mine ? "border-dusk bg-dusk" : "border-night bg-white"}`} />
      <article className={`paper overflow-hidden rounded-xl ${mine ? "ml-0 sm:ml-10" : "sm:mr-10"}`}>
        {!mine && <div className="airmail h-1.5" />}
        <div className="p-5 sm:p-6">
          <p className="flex flex-wrap justify-between gap-x-4 text-soft"><span className="font-semibold text-ink">{mine ? l.title : "They wrote"}</span><time dateTime={l.date}>{niceDate(l.date)}</time></p>
          {!mine && <p className="mt-2 text-lg" lang={said.lang}>{said.text}</p>}
          {!mine && said.lang !== "en" && said.nextStep && <p className="mt-2 font-semibold" lang={said.lang}>{said.nextStep}</p>}
          {!mine && said.note && <p role="status" className="mt-1 text-soft">{said.note}</p>}
          {l.facts && !l.facts.scam.likely && l.facts.amounts.length + l.facts.deadlines.length > 0 && (
            <ul className="mt-4 grid gap-3">
              {[...l.facts.deadlines.map((d) => ({ k: niceDate(d.date), t: d.what, q: d.quote })), ...l.facts.amounts.map((a) => ({ k: new Intl.NumberFormat("en-US", { style: "currency", currency: /^[A-Z]{3}$/.test(a.currency) ? a.currency : "USD" }).format(a.value), t: a.label, q: a.quote }))].map((f, i) => (
                <li key={i} className="rounded-lg bg-snow px-4 py-3"><strong>{f.k}</strong> {f.t}<q className="mt-1 block font-type text-[1.08rem] text-soft">{f.q}</q></li>
              ))}
            </ul>
          )}
          {doubts.length > 0 && <p className="mt-4 rounded-lg bg-[#fff0dc] px-4 py-3"><strong>Please check these yourself.</strong> Postie couldn't confirm: {doubts.join("; ")}</p>}
          <details className="mt-3">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-dusk hover:underline">{mine ? "Read your letter" : "Read the full letter"}</summary>
            <p className="whitespace-pre-wrap break-words rounded-lg bg-snow p-5 font-type text-[1.08rem] leading-relaxed">{l.body}</p>
            {l.pages > 0 && <p className="mt-2 flex flex-wrap gap-x-5">{Array.from({ length: l.pages }, (_, i) => <a key={i} className="inline-flex min-h-11 items-center font-semibold text-dusk underline" href={`/api/letters/${l.id}/file?page=${i + 1}`} target="_blank" rel="noreferrer">{l.pages === 1 ? "See the original" : `See page ${i + 1}`}</a>)}</p>}
          </details>
        </div>
      </article>
    </li>
  );
}

function Mismatch({ conflict: x, letters }: { conflict: Conflict; letters: Letter[] }) {
  const date = (id: string) => { const l = letters.find((y) => y.id === id); return l ? niceDate(l.date) : ""; };
  const side = (value: string, quote: string, letter: string) => (
    <div className="paper rounded-lg p-4"><p className="text-soft">{date(letter)}</p><p className="font-title text-5xl tracking-[-0.03em]">{value}</p><q className="mt-2 block font-type text-lg leading-snug">{quote}</q></div>
  );
  return (
    <section>
      <h2 className="text-[2rem]">{x.settled_by ? "The amounts now agree" : "These don't match"}</h2>
      <p className="mt-1 text-soft">{x.settled_by ? `Their letter of ${date(x.settled_by)} goes back to ${x.earlier_value}.` : "There may be a good reason, such as a late fee. It's fair to ask."}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{side(x.earlier_value, x.earlier_quote, x.earlier_letter)}{side(x.later_value, x.later_quote, x.later_letter)}</div>
    </section>
  );
}

function DraftBox({ draft, today, busy, act }: { draft: Draft; today: string; busy: boolean; act: Act }) {
  const sender = useSender();
  const [text, setText] = useState(() => signed(draft.body, sender.name));
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const save = () => { if (text.trim() && text !== draft.body) void send(`/api/drafts/${draft.id}`, { body: text }, "PUT").catch(() => {}); };
  return (
    <section className="rounded-2xl bg-ice p-5 sm:p-6">
      <h2 className="text-[2rem]">{draft.kind === "follow_up" ? "Postie wrote a follow-up" : "Postie wrote this for you"}</h2>
      <p className="mt-1">{draft.reason}</p>
      <label className="sr-only" htmlFor="draft">Your letter</label>
      <textarea id="draft" value={text} maxLength={6000} onChange={(e) => setText(e.target.value)} onBlur={save} rows={14} className="paper mt-4 block w-full resize-y rounded-lg p-5 font-type text-[1.12rem] leading-relaxed" />
      {createPortal(
        <div id="letter-to-print" className="hidden font-type">
          {(sender.name || sender.address) && <p className="whitespace-pre-wrap text-right">{[sender.name, sender.address].filter(Boolean).join("\n")}</p>}
          <p className="my-8">{fullDate(today).replace(/^\w+,? /, "")}</p>
          <div className="whitespace-pre-wrap">{text}</div>
        </div>, document.body)}
      <SenderForm onSave={(s) => setText((t) => signed(sender.name ? t.replaceAll(sender.name, s.name || "[Your name]") : t, s.name))} />
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-line" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}><Copy size={18} />{copied ? "Copied" : "Copy"}</button>
        <button type="button" className="btn btn-line" onClick={() => window.print()}><Printer size={18} />Print</button>
        {!asking && <button type="button" className="btn btn-main" disabled={busy || !text.trim()} onClick={() => setAsking(true)}>I've sent it</button>}
      </div>
      {asking ? (
        <div className="mt-4 rounded-xl bg-white p-4">
          <p>Postie never sends letters itself. Have you posted or emailed this one?</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" autoFocus className="btn btn-main" disabled={busy} onClick={() => act(() => send(`/api/drafts/${draft.id}/sent`, { body: text }))}>Yes, it's sent</button>
            <button type="button" className="btn btn-line" onClick={() => setAsking(false)}>Not yet</button>
          </div>
        </div>
      ) : (
        <button type="button" className="mt-3 min-h-11 text-dusk underline" disabled={busy} onClick={() => act(() => send(`/api/drafts/${draft.id}/dismiss`))}>{draft.kind === "follow_up" ? "They already answered, or I don't need this" : "I don't need this letter"}</button>
      )}
    </section>
  );
}

function Write({ busy, onWrite }: { busy: boolean; onWrite: (purpose: string) => void }) {
  const [purpose, setPurpose] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onWrite(purpose); }}>
      <label className="font-title text-2xl font-medium" htmlFor="purpose">Want to write to them?</label>
      <input id="purpose" className="field mt-3" placeholder="Ask if I can pay in two parts" maxLength={500} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      <button className="btn btn-dark mt-3" disabled={busy || !purpose.trim()}>{busy ? "Writing…" : "Write it for me"}</button>
    </form>
  );
}

function Scam({ letter, status }: { letter: Letter; status: Status | null }) {
  const facts = letter.facts!;
  return (
    <>
      <section className="rounded-2xl bg-[#f8e6df] p-6">
        <h2 className="text-[2rem]">Why this looks like a scam</h2>
        <ul className="mt-4 grid gap-4">{facts.scam.reasons.map((r) => <li key={r.quote}><strong>{r.reason}</strong><q className="block font-type text-soft">{r.quote}</q></li>)}</ul>
        <p className="mt-5">Not sure? Find the sender's number yourself, on an old bill or their official website. Don't use the one in this letter.</p>
      </section>
      {facts.orders_to_ai.length > 0 && (
        <section className="rounded-2xl bg-deep p-6 text-white">
          <h2 className="text-[2rem]">It tried to give Postie orders</h2>
          {facts.orders_to_ai.map((o) => <q key={o} className="mt-3 block font-type text-[#d9dbd3]">{o}</q>)}
          <p className="mt-4 text-lg">{status?.keysHere === 0
            ? "Nice try. There are no partner keys on this computer to hand over. When services are connected, the Sprites gateway holds the keys."
            : "Postie ignored it. On a Sprite, connectors hold the keys, so they are never on the same computer as the letter."}</p>
        </section>
      )}
    </>
  );
}
