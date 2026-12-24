import { Mic, Search, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { niceDate, send, transcribe, type Answer, type Status } from "../api.ts";
import { Problem, ReadAloud, Scene } from "../components/ui.tsx";

const IDEAS = ["What did the clinic say about my balance?", "When will they decide about my deposit?", "What proof of address do I need?"];

export function Ask({ status }: { status: Status | null }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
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
        <Scene eager at="50% 66%" />
        <div className="wrap flex flex-col items-center pb-36 pt-14 text-center sm:pb-44 sm:pt-20">
          <h1 className="text-[clamp(3.1rem,8vw,6rem)]">Ask about <em>your letters</em></h1>
          <p className="mt-4 max-w-[46ch] text-lg">{status?.canRead ? "Postie answers only from your letters, and shows you the line it used." : "Claude isn't connected, so for now this finds matching lines in your letters."}</p>
          <form className="glass mt-8 flex w-full max-w-3xl flex-wrap gap-2.5 rounded-[1.9rem] p-2.5" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
            <label htmlFor="question" className="sr-only">Your question</label>
            <input id="question" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} placeholder="What did the clinic say?" className="field min-w-0 flex-[1_1_16rem] !rounded-full !px-5 text-lg text-ink" />
            <button className="btn btn-main text-lg" disabled={busy || !question.trim()}><Search size={20} />{busy ? "Looking…" : "Ask"}</button>
            {status?.canSpeak && <button type="button" className="btn btn-dark text-lg" disabled={busy} onClick={record}>{recording ? <Square size={18} /> : <Mic size={20} />}{recording ? "Stop" : "Speak"}</button>}
          </form>
        </div>
      </section>
      <div className="rule"><div className="frame"><div className="wrap min-h-[42vh] py-14" aria-live="polite">
        <Problem>{error}</Problem>
        {answer ? (
          <div className="max-w-3xl">
            <p className="font-title text-[clamp(1.9rem,4vw,2.9rem)] leading-tight tracking-[-0.02em]">{answer.answer}</p>
            {answer.mode === "answer" && <div className="mt-5"><ReadAloud viaDeepgram={status?.canSpeak ?? false} text={answer.answer} /></div>}
            <ul className="mt-8 grid gap-4">
              {answer.sources.map((s, i) => (
                <li key={i}><a href={`#/case/${s.caseId}`} className="paper block rounded-xl p-5 hover:bg-ice"><q className="font-type text-lg">{s.quote}</q><span className="mt-2 block text-soft">{s.title}, {niceDate(s.date)}</span></a></li>
              ))}
            </ul>
          </div>
        ) : !busy && !error && (
          <div><h2 className="text-[2rem]">Try one of these</h2>
            <ul className="mt-4 flex flex-wrap gap-3">{IDEAS.map((i) => <li key={i}><button type="button" className="btn btn-line text-left" onClick={() => ask(i)}>{i}</button></li>)}</ul></div>
        )}
      </div></div></div>
    </>
  );
}
