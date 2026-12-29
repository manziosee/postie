import { Mic, Send, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { niceDate, send, transcribe, type Answer, type Overview, type Status } from "../api.ts";
import { listen, say, type Recording } from "../voice.ts";
import { Bird, moodOf, Problem } from "./ui.tsx";

type Stage = "idle" | "listening" | "thinking" | "speaking";
/** Questions about today are answered from the cases themselves, without asking an AI. */
const TODAY = /\b(needs? me|to do|today|this morning|new(s)? (for me|mail|letters?)|what'?s (up|new|happening)|summary|anything (new|urgent|due|for me))\b/i;
const IDEAS = ["What needs me today?", "What did the clinic say about my balance?"];

/** One button: speak, and Postie answers out loud. */
export function Talk({ data, status, onClose }: { data: Overview; status: Status | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), recording = useRef<Recording | null>(null), stop = useRef<() => void>(() => {}), closed = useRef(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState<{ text: string; sources: Answer["sources"] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ears = Boolean(status?.canSpeak);

  useEffect(() => {
    closed.current = false; // React opens a component twice while developing
    if (!dialog.current?.open) dialog.current?.showModal();
    return () => { closed.current = true; recording.current?.cancel(); stop.current(); };
  }, []);

  const speak = (text: string) => {
    setStage("speaking");
    stop.current = say(text, { viaDeepgram: ears, started: () => {}, done: () => { if (!closed.current) setStage("idle"); } });
  };
  async function ask(question: string) {
    if (!question.trim()) return;
    stop.current();
    setHeard(question); setTyped(""); setAnswer(null); setError(null); setStage("thinking");
    try {
      const found = TODAY.test(question) ? { answer: data.briefing, sources: [] } : await send<Answer>("/api/ask", { question });
      if (closed.current) return;
      setAnswer({ text: found.answer, sources: found.sources.slice(0, 2) });
      speak(found.answer);
    } catch (e) { setError((e as Error).message); setStage("idle"); }
  }
  async function press() {
    if (stage === "listening") return recording.current?.stop();
    if (stage === "speaking") return stop.current();
    if (stage !== "idle") return;
    setError(null); setHeard(""); setAnswer(null);
    try {
      const now = await listen({ level: setLevel, done: async (audio) => {
        recording.current = null; setLevel(0); setStage("thinking");
        try {
          const { text } = await transcribe(audio);
          if (closed.current) return;
          if (text.trim()) await ask(text); else { setStage("idle"); setError("Postie didn't hear anything. Please try again."); }
        } catch (e) { setStage("idle"); setError((e as Error).message); }
      } });
      if (closed.current) return now.cancel();
      recording.current = now;
      setStage("listening");
    } catch (e) { setError((e as Error).message); }
  }
  const words = { idle: ears ? "Press, then speak" : "Type your question", listening: "I'm listening. Stop talking when you're done.", thinking: "Let me look…", speaking: "Press to stop" }[stage];

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="talk-title" className="m-auto w-[min(34rem,calc(100vw-1.5rem))] max-w-none bg-transparent backdrop:bg-deep/85">
      <div className="relative max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-night text-center text-white"><div className="airmail h-2.5" />
        <button type="button" aria-label="Close" className="absolute right-3 top-5 grid size-11 place-items-center rounded-xl hover:bg-white/15" onClick={() => dialog.current?.close()}><X /></button>
        <div className="flex flex-col items-center p-6 sm:p-8">
          <Bird className={`w-28 ${stage === "speaking" ? "hop" : "bob"}`} mood={moodOf(data.cases)} />
          <h2 id="talk-title" className="mt-2 text-[1.512rem]">Talk to Postie</h2>
          {ears && <div className="relative mt-7 grid size-28 place-items-center">
            <i aria-hidden="true" className="absolute inset-0 rounded-full bg-post/35 transition-transform duration-100" style={{ transform: `scale(${1 + level * 0.75})` }} />
            <button type="button" autoFocus disabled={stage === "thinking"} aria-label={stage === "listening" ? "Stop recording" : stage === "speaking" ? "Stop speaking" : "Speak to Postie"} onClick={press} className="relative grid size-24 place-items-center rounded-full bg-post transition-transform hover:scale-105">{stage === "listening" || stage === "speaking" ? <Square size={34} fill="currentColor" /> : <Mic size={40} />}</button>
          </div>}
          <p role="status" className="mt-4 text-lg text-[#c3cfcd]">{words}</p>
          {heard && <p className="mt-6 self-end rounded-2xl rounded-br-sm bg-white/15 px-4 py-2.5 text-left">{heard}</p>}
          {answer && <div aria-live="polite" className="mt-3 w-full self-start rounded-2xl rounded-bl-sm bg-[#fffef9] p-4 text-left text-lg text-ink">{answer.text}
            {answer.sources.map((s, i) => <a key={i} href={`#/case/${s.caseId}`} onClick={() => dialog.current?.close()} className="mt-3 block border-t border-line pt-3 text-base"><q className="font-type">{s.quote}</q><span className="mt-1 block text-soft">{s.title}, {niceDate(s.date)}</span></a>)}</div>}
          {error && <div className="mt-5 w-full text-left"><Problem>{error}</Problem></div>}
          {stage === "idle" && !answer && <div className="mt-6 flex flex-wrap justify-center gap-2">{IDEAS.map((q) => <button key={q} type="button" className="btn btn-night !min-h-11 !px-4" onClick={() => void ask(q)}>{q}</button>)}</div>}
          <form className="mt-6 flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); void ask(typed); }}>
            <label htmlFor="talk-text" className="sr-only">Type your question</label><input id="talk-text" className="field min-w-0 flex-1 text-ink" placeholder="Or type it here" maxLength={500} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button className="btn btn-night !px-4" aria-label="Ask" disabled={stage === "thinking" || !typed.trim()}><Send size={20} /></button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
