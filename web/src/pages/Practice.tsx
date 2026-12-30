import { ArrowLeft, CircleCheck, Circle, Lightbulb, Mic, Phone, PhoneOff, RotateCcw, Send, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { send, transcribe, type Call, type Status } from "../api.ts";
import { Problem } from "../components/ui.tsx";
import { useShell } from "../shell.ts";
import { listen, say, type Recording } from "../voice.ts";

type Stage = "off" | "clerk" | "you" | "recording" | "thinking" | "over";

/** A phone call to practise on. Postie plays the clerk; nobody is called. */
export function Practice({ id, status }: { id: string; status: Status | null }) {
  const [call, setCall] = useState<Call | null>(null), [stage, setStage] = useState<Stage>("off"), [level, setLevel] = useState(0), [typed, setTyped] = useState(""), [error, setError] = useState<string | null>(null);
  const said = useRef<string[]>([]), stop = useRef<() => void>(() => {}), recording = useRef<Recording | null>(null), gone = useRef(false), log = useRef<HTMLOListElement>(null), ears = Boolean(status?.canSpeak), shell = useShell();
  useEffect(() => {
    gone.current = false;
    send<Call>(`/api/cases/${id}/call`, { said: [] }).then((c) => { if (!said.current.length) setCall(c); }, (e: Error) => setError(e.message));
    return () => { gone.current = true; stop.current(); recording.current?.cancel(); };
  }, [id]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [call, stage]);

  const clerk = (c: Call) => { setStage("clerk"); stop.current = say(c.lines.at(-1)!.text, { viaDeepgram: ears, who: "clerk", started: () => {}, done: () => { if (!gone.current) setStage(c.over ? "over" : "you"); } }); };
  const start = async () => { stop.current(); said.current = []; setError(null); setStage("thinking"); try { const c = await send<Call>(`/api/cases/${id}/call`, { said: [] }); if (gone.current) return; setCall(c); clerk(c); } catch (e) { setError((e as Error).message); setStage("off"); } };
  const answer = async (words: string) => {
    if (!words.trim()) return;
    stop.current(); setTyped(""); setError(null); setStage("thinking");
    try { const c = await send<Call>(`/api/cases/${id}/call`, { said: [...said.current, words.trim()] }); if (gone.current) return; said.current.push(words.trim()); setCall(c); clerk(c); } catch (e) { setError((e as Error).message); setStage("you"); }
  };
  const press = async () => {
    if (stage === "recording") return recording.current?.stop();
    if (stage === "clerk") return stop.current();
    if (stage !== "you") return;
    setError(null);
    try {
      const now = await listen({ level: setLevel, done: async (audio) => {
        recording.current = null; setLevel(0); setStage("thinking");
        try { const { text } = await transcribe(audio); if (gone.current) return; if (text.trim()) await answer(text); else { setStage("you"); setError("The clerk didn't hear anything. Please try again."); } }
        catch (e) { setStage("you"); setError((e as Error).message); }
      } });
      if (gone.current) return now.cancel();
      recording.current = now; setStage("recording");
    } catch (e) { setError((e as Error).message); }
  };
  const hint = { off: "", clerk: "The clerk is talking. Press to stop.", you: ears ? "Your turn. Press, then speak." : "Your turn. Type what you'd say.", recording: "I'm listening. Stop talking when you're done.", thinking: "One moment…", over: "The call has ended." }[stage], live = stage !== "off" && stage !== "over", icon = "grid size-20 place-items-center rounded-full transition-transform hover:scale-105";
  return (
    <div className={shell ? "wrap" : "wrap min-h-[70vh] pb-28 pt-24"}>
      <a href={`#/case/${id}`} className="inline-flex min-h-11 items-center gap-2 text-soft hover:text-ink"><ArrowLeft size={18} />Back to the case</a>
      <h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">Practise <em>the call</em></h1><p className="mt-1 max-w-[62ch] text-soft">Postie plays the person who picks up at {call?.with ?? "the office"}. Nobody is really called, so you can say it wrong as often as you like.</p>
      <div className="mt-5 grid items-start gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-label="The call" className="overflow-hidden rounded-3xl bg-night text-white"><div className="airmail h-2" />
          <div className="flex items-center gap-3 border-b border-white/12 px-5 py-3.5"><span className={`grid size-10 place-items-center rounded-full ${live ? "bg-leaf" : "bg-white/15"}`}><Phone size={19} aria-hidden="true" /></span><p className="leading-tight"><strong className="block font-semibold">{call?.with ?? "Connecting…"}</strong><span className="text-[0.875rem] text-[#b9c4c2]">{live ? "Practice call" : stage === "over" ? "Call ended" : "Ready when you are"}</span></p></div>
          {stage === "off" ? <div className="grid justify-items-center gap-3 px-5 py-14 text-center"><button type="button" aria-label="Start the practice call" disabled={!call} className={`${icon} bg-leaf`} onClick={() => void start()}><Phone size={32} /></button><p className="text-lg">Start the practice call</p><p className="max-w-[40ch] text-[#b9c4c2]">{ears ? "Turn your sound on. You can speak or type your answers." : "You can type your answers."}</p></div> : (
            <><ol ref={log} tabIndex={0} aria-label="What was said" aria-live="polite" className="grid max-h-[22rem] gap-3 overflow-y-auto p-5">{call?.lines.map((l, i) => <li key={i} className={`drop max-w-[85%] rounded-2xl px-4 py-2.5 ${l.who === "you" ? "justify-self-end rounded-br-sm bg-white/15" : "rounded-bl-sm bg-[#fffef9] text-ink"}`}><span className="sr-only">{l.who === "you" ? "You: " : "Clerk: "}</span>{l.text}</li>)}</ol>
              <div className="grid justify-items-center gap-3 border-t border-white/12 px-5 pb-6 pt-5">
                {stage === "over" ? <button type="button" className="btn btn-main" onClick={() => void start()}><RotateCcw size={18} />Practise again</button> : <>
                  {ears && <div className="flex items-center gap-4"><div className="relative"><i aria-hidden="true" className="absolute inset-0 rounded-full bg-post/35" style={{ transform: `scale(${1 + level * 0.7})` }} /><button type="button" disabled={stage === "thinking"} aria-label={stage === "recording" ? "Stop recording" : stage === "clerk" ? "Stop the clerk's voice" : "Speak"} onClick={() => void press()} className={`relative ${icon} bg-post`}>{stage === "recording" ? <Square size={28} fill="currentColor" /> : stage === "clerk" ? <Volume2 size={32} /> : <Mic size={32} />}</button></div>
                    <button type="button" aria-label="Hang up" className="grid size-12 place-items-center rounded-full bg-white/15 hover:bg-white/25" onClick={() => { recording.current?.cancel(); recording.current = null; stop.current(); setStage("off"); }}><PhoneOff size={20} /></button></div>}
                  <form className="flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); void answer(typed); }}><label htmlFor="line" className="sr-only">What you say</label><input id="line" className="field min-w-0 flex-1 text-ink" maxLength={500} placeholder="Or type what you'd say" value={typed} onChange={(e) => setTyped(e.target.value)} /><button className="btn btn-night !px-4" aria-label="Say it" disabled={!typed.trim() || stage === "thinking" || stage === "recording"}><Send size={20} /></button></form></>}
                <p role="status" className="text-[#c3cfcd]">{hint}</p>
              </div></>)}
        </section>
        <div className="grid gap-3">
          {stage === "over" && call && <section className="rounded-2xl p-5 text-ink" style={{ background: "#f7dfa8" }}><h2 className="flex items-center gap-2.5 text-[1.04rem]"><Lightbulb size={22} aria-hidden="true" />Two tips for the real call</h2><ol className="mt-3 grid gap-2.5">{call.tips.map((x, i) => <li key={x} className="flex gap-3"><strong className="font-num font-semibold text-xl leading-tight">{i + 1}</strong>{x}</li>)}</ol></section>}
          <section className="card"><h2>What a good call has</h2><ul className="mt-2 grid gap-2">{call?.goals.map((g) => <li key={g.id} className="flex gap-3">{g.done ? <CircleCheck size={21} className="mt-0.5 shrink-0 text-leaf" aria-label="Done" /> : <Circle size={21} className="mt-0.5 shrink-0 text-soft" aria-label="Not yet" />}{g.label}</li>)}</ul></section>
          {live && call?.say && <section className="card"><h2>Stuck? Say this</h2><p className="mt-1.5 font-type">{call.say}</p></section>}
          <Problem>{error}</Problem>
          <p className="px-1 text-[0.875rem] text-soft">{ears ? "Deepgram turns your voice into text. " : ""}Fixed rules choose the clerk's answers, and Postie keeps nothing you say.</p>
        </div>
      </div>
    </div>
  );
}
