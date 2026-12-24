import { Mic, Search, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { count, get, niceDate, send, transcribe, type Answer, type ListedLetter, type Status } from "../api.ts";
import { Envelope, Movement, PAPER } from "../components/Boxes.tsx";
import { Bird, Problem, ReadAloud, Scene } from "../components/ui.tsx";

const IDEAS = [["Money", "What did the clinic say about my balance?", PAPER.lilac], ["Dates", "When will they decide about my deposit?", PAPER.sky], ["Papers", "What proof of address do I need?", PAPER.sand]] as const;

/** The letters Postie can look through, passing by like post on a belt. */
function Belt({ letters }: { letters: ListedLetter[] }) {
  const long = Array.from({ length: Math.ceil(8 / letters.length) }, () => letters).flat();
  const row = (copy: boolean) => long.map((l, i) => { const again = copy || i >= letters.length; return (
    <li key={i} aria-hidden={again || undefined} className="mr-4 w-64 shrink-0"><a tabIndex={again ? -1 : undefined} href={`#/case/${l.caseId}`} className="paper block h-full rounded-xl p-4 transition-transform hover:-translate-y-1.5"><span className="block text-soft">{niceDate(l.date)}</span><strong className="mt-1 block truncate font-semibold">{l.direction === "in" ? l.sender : `You, to ${l.sender}`}</strong><span className="mt-1 line-clamp-2 leading-snug text-soft">{l.summary}</span></a></li>); });
  return <div className="-mx-1 overflow-hidden px-1 py-3 motion-reduce:overflow-x-auto"><ul className="strip">{row(false)}{row(true)}</ul></div>;
}

export function Ask({ status, version }: { status: Status | null; version: number }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [letters, setLetters] = useState<ListedLetter[]>([]);
  useEffect(() => { get<ListedLetter[]>("/api/letters").then(setLetters, () => {}); }, [version]);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => () => recorder.current?.stop(), []);

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    setQuestion(q);
    setBusy(true);
    setError(null);
    setAnswer(null);
    try { setAnswer(await send<Answer>("/api/ask", { question: q })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function record() {
    if (recording) return recorder.current?.stop();
    setError(null);
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return setError("Postie can't use the microphone. Allow it in your browser, or type your question."); }
    const parts: Blob[] = [];
    const rec = (recorder.current = new MediaRecorder(stream));
    const limit = setTimeout(() => rec.state === "recording" && rec.stop(), 30_000);
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = async () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      try {
        const { text } = await transcribe(new Blob(parts, { type: rec.mimeType.split(";")[0] }));
        if (text) await ask(text); else setError("Postie didn't hear anything. Please try again.");
      } catch (e) { setError((e as Error).message); }
    };
    rec.start();
    setRecording(true);
  }

  return (
    <>
      <section className="scene">
        <Scene eager at="50% 62%" />
        <div className="wrap flex flex-col items-center pb-28 pt-10 text-center sm:pt-14">
          <h1 className="text-[clamp(2.5rem,5.4vw,4.25rem)]">Ask about <em>your letters</em></h1>
          <p className="mt-3 max-w-[46ch] text-lg">{status?.canRead ? "Postie answers only from your letters, and shows you the line it used." : "In this demo, Postie finds the lines in your letters that match."}</p>
          <div className="relative mt-24 w-full max-w-3xl">
            <Bird className="bob absolute -top-[5.6rem] left-2 w-28 sm:left-8" />
            <p className="bubble absolute -top-[4.2rem] left-32 whitespace-nowrap text-left max-sm:px-3 sm:left-40" role="status">{recording ? "I'm listening…" : busy ? "Let me look…" : answer ? "Here's what I found." : letters.length ? `I have ${count(letters.length, "letter")} here.` : "What shall I find?"}</p>
            <form className="relative flex w-full flex-wrap gap-2 rounded-[1.75rem] bg-[#fffef9] p-2.5 shadow-[0_30px_50px_-28px_rgb(40_30_10/0.8)]" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
              <label htmlFor="question" className="sr-only">Your question</label>
              <input id="question" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} placeholder="What did the clinic say?" className="min-h-12 min-w-0 flex-[1_1_16rem] rounded-full bg-transparent px-4 text-lg text-ink" />
              {status?.canSpeak && <button type="button" className={`btn text-lg ${recording ? "btn-main" : "btn-line"}`} disabled={busy} onClick={record}>{recording ? <Square size={18} /> : <Mic size={20} />}{recording ? "Stop" : "Speak"}</button>}
              <button className="btn btn-main text-lg" disabled={busy || !question.trim()}><Search size={20} />{busy ? "Looking…" : "Ask"}</button>
            </form>
          </div>
        </div>
        <Movement />
      </section>
      <div className="rule"><div className="frame"><div className="wrap py-12 sm:py-14">
        <div aria-live="polite">
          <Problem>{error}</Problem>
          {busy && <div className="flex justify-center py-14" aria-hidden="true">{[0, 1, 2].map((i) => <Envelope key={i} className={`shuffle w-28 ${i ? "-ml-14" : ""}`} />)}</div>}
          {answer && (
            <div className="mb-14 grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
              <div className="rounded-3xl bg-night p-7 text-white sm:p-8"><p className="font-title text-[clamp(1.5rem,2.6vw,2rem)] leading-tight tracking-[-0.02em]">{answer.answer}</p>
                {answer.mode === "answer" && <div className="mt-7"><ReadAloud className="btn btn-night" viaDeepgram={status?.canSpeak ?? false} text={answer.answer} /></div>}</div>
              <ul className="grid gap-3">{answer.sources.map((s, i) => (
                <li key={i}><a href={`#/case/${s.caseId}`} className="paper block rounded-2xl p-5 transition-transform hover:-translate-y-1"><q className="font-type text-lg leading-snug">{s.quote}</q><span className="mt-2 block text-soft">{s.title}, {niceDate(s.date)}</span></a></li>
              ))}</ul>
            </div>
          )}
        </div>
        {!busy && <><h2 className="text-[2rem]">{answer ? "Ask something else" : "Try one of these"}</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">{IDEAS.map(([kind, q, paper]) => <li key={q} className="grid"><button type="button" className="box flex min-h-40 flex-col items-start text-left" style={{ background: paper }} onClick={() => ask(q)}><span className="font-title text-xl italic">{kind}</span><span className="mt-auto pt-8 text-xl font-semibold leading-tight tracking-tight">{q}</span></button></li>)}</ul></>}
        {letters.length > 0 && <div className="mt-14"><h2 className="text-[2rem]">What Postie can see</h2><div className="mt-3"><Belt letters={letters} /></div></div>}
      </div></div></div>
    </>
  );
}
