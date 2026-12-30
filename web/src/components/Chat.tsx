import { ArrowRight, Mic, Send, Square, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { send, transcribe, type Overview, type Said, type Status } from "../api.ts";
import { greets, setGreets } from "../greet.ts";
import { useWords } from "../words.ts";
import { listen, say, type Recording } from "../voice.ts";
import { Bird, moodOf, Problem } from "./ui.tsx";

type Stage = "idle" | "listening" | "thinking" | "speaking";
interface Line { who: "you" | "postie"; text: string; cards?: Said["cards"] }
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

/** Postie in the corner while the chat is closed. One press brings the conversation back. */
export function ChatButton({ data, high, onOpen }: { data: Overview; high: boolean; onOpen: () => void }) {
  const t = useWords();
  return (
    <button id="chat-button" type="button" aria-label={t("Talk to Postie")} title={t("Talk to Postie")} onClick={onOpen} className={`drop group fixed right-4 z-30 grid size-13 place-items-center rounded-full bg-night shadow-[0_0_0_2px_#fffef9,0_14px_30px_-8px_rgb(0_0_0/0.6)] transition-transform hover:scale-107 sm:bottom-5 sm:right-5 ${high ? "bottom-24" : "bottom-4"}`}>
      <Bird className="w-9 transition-transform group-hover:-rotate-6" mood={moodOf(data.cases)} /><span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid size-6 place-items-center rounded-full bg-post text-white"><Mic size={13} /></span></button>
  );
}

/** A conversation with Postie that stays open while you move between pages. It speaks first, asks before it reads, and listens for the answer. */
export function Chat({ data, status, greeting, open, onClose }: { data: Overview; status: Status | null; greeting: boolean; open: boolean; onClose: () => void }) {
  const t = useWords(), [lines, setLines] = useState<Line[]>([]), [chips, setChips] = useState<string[]>([]), [stage, setStage] = useState<Stage>("idle"), [level, setLevel] = useState(0);
  const [typed, setTyped] = useState(""), [error, setError] = useState<string | null>(null), [voice, setVoice] = useState(kept("postie-voice") !== "off"), [silent, setSilent] = useState<string | null>(null), [first, setFirst] = useState(greets());
  const state = useRef<Said["state"] | undefined>(undefined), lineList = useRef<Line[]>([]), recording = useRef<Recording | null>(null), stop = useRef<() => void>(() => {}), gone = useRef(false), started = useRef(false), log = useRef<HTMLOListElement>(null), aloud = useRef(voice), shown = useRef(open);
  // Once someone has answered by voice, Postie listens again after it speaks.
  const hands = useRef(kept("postie-hands") === "on"), turn = useRef(0), ears = Boolean(status?.canSpeak), hears = useRef(ears);
  hears.current = ears; aloud.current = voice; shown.current = open;
  const add = (line: Line) => { lineList.current = [...lineList.current, line]; setLines(lineList.current); };

  const hush = () => { turn.current++; stop.current(); recording.current?.cancel(); recording.current = null; setLevel(0); };
  const speak = useCallback((text: string, thenListen: boolean) => {
    // Closed while the answer was on its way: keep it ready to hear.
    if (!shown.current) { setStage("idle"); if (aloud.current) setSilent(text); return; }
    // A browser stays quiet until someone has pressed something on the page.
    if (!aloud.current || navigator.userActivation?.hasBeenActive === false) { setStage("idle"); if (aloud.current) setSilent(text); return; }
    const mine = ++turn.current;
    setSilent(null); setStage("speaking");
    stop.current = say(text, { viaDeepgram: hears.current, started: () => {}, done: (worked) => {
      if (gone.current || mine !== turn.current) return;
      setStage("idle");
      if (!worked) setSilent(text); else if (thenListen && hands.current && hears.current) void hear(true);
    } });
  }, []);

  const talk = useCallback(async (said: string) => {
    hush();
    const mine = turn.current, before = lineList.current.slice(-6).map(({ who, text }) => ({ who, text: text.slice(0, 400) }));
    setError(null); setTyped(""); setChips([]); setSilent(null); setStage("thinking");
    if (said) add({ who: "you", text: said });
    try {
      const reply = await send<Said>("/api/chat", { said, state: state.current, before, hour: new Date().getHours() });
      if (gone.current || mine !== turn.current) return;
      state.current = reply.state; setChips(reply.chips);
      add({ who: "postie", text: reply.say, cards: reply.cards });
      if (reply.open) location.hash = reply.open;
      speak(reply.say, reply.chips.length > 0);
    } catch (e) { if (gone.current || mine !== turn.current) return; setStage("idle"); setError((e as Error).message); }
  }, [speak]);

  /** `gently`: Postie opened the microphone itself, so it closes quietly when nobody speaks. */
  async function hear(gently = false) {
    setError(null);
    const mine = ++turn.current;
    try {
      const now = await listen({ level: setLevel, patience: gently ? 8_000 : 15_000, done: async (audio, spoke) => {
        recording.current = null; setLevel(0);
        if (gone.current || mine !== turn.current) return;
        if (!spoke) { setStage("idle"); if (!gently) setError("Postie didn't hear anything. Please try again."); return; }
        setStage("thinking");
        try { const { text } = await transcribe(audio); if (gone.current || mine !== turn.current) return; if (text.trim()) await talk(text.trim()); else setStage("idle"); }
        catch (e) { setStage("idle"); setError((e as Error).message); }
      } });
      if (gone.current || mine !== turn.current) return now.cancel();
      recording.current = now; setStage("listening");
    } catch (e) { setStage("idle"); if (!gently) setError((e as Error).message); }
  }
  const press = () => {
    if (stage === "listening") { hands.current = false; keep("postie-hands", "off"); return recording.current?.stop(); }
    if (stage === "speaking") { hush(); return setStage("idle"); }
    if (stage !== "idle") return;
    hands.current = true; keep("postie-hands", "on");
    void hear();
  };

  useEffect(() => {
    gone.current = false;
    if (!started.current) { started.current = true; void talk(""); }
    return () => { gone.current = true; hush(); };
  }, [talk]);
  // Closing keeps the conversation. Only the voice and the microphone stop.
  const now = useRef(stage); now.current = stage;
  useEffect(() => { if (!open && now.current !== "thinking") { hush(); setStage("idle"); } }, [open]);
  useEffect(() => { const box = log.current, last = box?.lastElementChild as HTMLElement | null; if (box && last) box.scrollTop = last.offsetTop - box.offsetTop - 14; }, [lines, stage, open]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose(); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [open, onClose]);
  const words = { idle: ears ? "Press the microphone and speak, or type." : "Type your question.", listening: "I'm listening. Stop talking when you're done.", thinking: "Let me look…", speaking: "Speaking. Press the square to stop." }[stage];

  if (!open) return null;
  return (
    <section role="dialog" tabIndex={-1} aria-labelledby="chat-title" className="chat-dock outline-none drop fixed inset-x-0 bottom-0 z-40 flex h-[min(44rem,88dvh)] flex-col overflow-hidden rounded-t-3xl bg-night text-white shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_30px_60px_-18px_rgb(0_0_0/0.7)] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[min(40rem,calc(100dvh-6.5rem))] sm:w-[25.5rem] sm:rounded-3xl">
      <div className="airmail h-2 shrink-0" />
      <header className="flex shrink-0 items-center gap-3 px-4 py-2.5"><Bird className={`w-13 ${stage === "speaking" ? "hop" : "bob"}`} mood={moodOf(data.cases)} />
        <div className="min-w-0 flex-1 leading-tight"><h2 id="chat-title" className="text-[1.105rem]">{t("Talk to Postie")}</h2><p role="status" className="mt-0.5 text-[0.8125rem] text-[#c3cfcd]">{words}</p></div>
        <button type="button" aria-pressed={voice} aria-label={voice ? "Turn Postie's voice off" : "Turn Postie's voice on"} title={voice ? "Voice on" : "Voice off"} className="grid size-10 place-items-center rounded-lg hover:bg-white/15" onClick={() => { if (voice && stage === "speaking") { hush(); setStage("idle"); } setVoice(!voice); setSilent(null); keep("postie-voice", voice ? "off" : "on"); }}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        <button type="button" aria-label="Close" title="Close. Your conversation stays" className="grid size-10 place-items-center rounded-lg hover:bg-white/15" onClick={onClose}><X size={20} /></button></header>
      <ol ref={log} tabIndex={0} aria-label="What was said" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-deep/40 px-4 py-4">
        {lines.map((l, i) => <li key={i} className={`drop max-w-[90%] ${l.who === "you" ? "self-end" : "self-start"}`}><p className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 leading-snug ${l.who === "you" ? "rounded-br-sm bg-white/15" : "rounded-bl-sm bg-[#fffef9] text-ink"}`}><span className="sr-only">{l.who === "you" ? "You: " : "Postie: "}</span>{l.text}</p>
          {l.cards && l.cards.length > 0 && <ul className="mt-1.5 grid gap-1.5">{l.cards.map((c, n) => <li key={n}><a href={c.href} className="group flex items-center gap-3 rounded-xl bg-white/10 px-3.5 py-2.5 hover:bg-white/20"><span className="min-w-0 flex-1 leading-snug"><strong className="line-clamp-2 font-semibold">{c.title}</strong><span className="block text-[0.8125rem] text-[#c3cfcd]">{c.text}</span></span><ArrowRight size={16} className="shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" /></a></li>)}</ul>}</li>)}
        {stage === "thinking" && <li className="self-start rounded-2xl rounded-bl-sm bg-[#fffef9] px-4 py-3" aria-label="Postie is looking"><span className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="size-2 animate-bounce rounded-full bg-dusk" style={{ animationDelay: `${i * 0.13}s` }} />)}</span></li>}
        {error && <li><Problem>{error}</Problem></li>}
      </ol>
      <div className="shrink-0 border-t border-white/12 p-3.5">
        {(chips.length > 0 || silent) && stage !== "thinking" && <div className="mb-3 flex flex-wrap gap-2">{silent && <button type="button" className="btn btn-main !min-h-10 !px-3.5 text-[0.9rem]" onClick={() => speak(silent, true)}><Volume2 size={16} />{t("Hear it")}</button>}{chips.map((c) => <button key={c} type="button" className="btn btn-night !min-h-10 !px-3.5 text-[0.9rem]" onClick={() => void talk(c)}>{c}</button>)}</div>}
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) void talk(typed.trim()); }}>
          {ears && <span className="relative grid size-13 shrink-0 place-items-center"><i aria-hidden="true" className="absolute inset-0 rounded-full bg-post/40 transition-transform duration-100" style={{ transform: `scale(${1 + level * 0.55})` }} /><button type="button" disabled={stage === "thinking"} aria-label={stage === "listening" ? "Stop recording" : stage === "speaking" ? "Stop speaking" : "Speak to Postie"} onClick={press} className="relative grid size-12 place-items-center rounded-full bg-post transition-transform hover:scale-105">{stage === "listening" || stage === "speaking" ? <Square size={17} fill="currentColor" /> : <Mic size={21} />}</button></span>}
          <label htmlFor="chat-text" className="sr-only">Your message</label><input id="chat-text" autoComplete="off" className="field min-w-0 flex-1 !min-h-12 text-ink" placeholder="Read me the clinic's letter" maxLength={500} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button className="btn btn-night !min-h-12 !px-3.5" aria-label="Send" disabled={stage === "thinking" || !typed.trim()}><Send size={19} /></button></form>
        {greeting && <label className="mt-3 flex min-h-8 items-center gap-2 text-[0.8125rem] text-[#c3cfcd]"><input type="checkbox" className="size-4 accent-[#d9492b]" checked={first} onChange={(e) => { setFirst(e.target.checked); setGreets(e.target.checked); }} />Talk to me first when I log in</label>}
      </div>
    </section>
  );
}
