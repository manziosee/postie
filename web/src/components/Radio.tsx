import { Play, Radio as Mast, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fullDate, get, type Overview, type Show, type Status } from "../api.ts";
import { prepare, say } from "../voice.ts";
import { Bird, moodOf, Problem } from "./ui.tsx";

const NAMES: Record<string, string> = { hello: "On air", mail: "Your mail", clash: "Traffic", services: "Services", jobs: "Jobs", money: "Money", tomorrow: "Tomorrow", bye: "Goodbye" };

/** Four notes before the news, played by the browser itself. */
function jingle() {
  try {
    const audio = new AudioContext();
    [523, 659, 784, 1047].forEach((pitch, i) => {
      const note = audio.createOscillator(), loud = audio.createGain(), at = audio.currentTime + i * 0.16;
      note.type = "triangle"; note.frequency.value = pitch;
      loud.gain.setValueAtTime(0.0001, at); loud.gain.exponentialRampToValueAtTime(0.16, at + 0.02); loud.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      note.connect(loud).connect(audio.destination); note.start(at); note.stop(at + 0.55);
    });
    setTimeout(() => void audio.close(), 1500);
  } catch { /* no sound here */ }
}

/** Postie Radio: a minute of news about the reader's own mail. */
export function RadioShow({ data, status, onClose }: { data: Overview; status: Status | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), stop = useRef<() => void>(() => {}), closed = useRef(false);
  const [show, setShow] = useState<Show | null>(null), [state, setState] = useState<"off" | "tuning" | "on">("off"), [part, setPart] = useState(-1), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    closed.current = false; // React opens a component twice while developing
    if (!dialog.current?.open) dialog.current?.showModal();
    get<Show>(`/api/radio?hour=${new Date().getHours()}`).then(setShow, (e: Error) => setError(e.message));
    return () => { closed.current = true; stop.current(); };
  }, []);
  const words = show?.parts.map((p) => p.text).join(" ") ?? "", viaDeepgram = Boolean(status?.canSpeak);
  useEffect(() => { if (words && viaDeepgram) prepare(words); }, [words, viaDeepgram]);
  // The voice doesn't say where it is, so the marked line follows the usual speed of speech.
  useEffect(() => {
    if (state !== "on" || !show) return;
    const sizes = show.parts.map((p) => p.text.length / 15.500 + 0.350), start = Date.now();
    const timer = setInterval(() => { let left = (Date.now() - start) / 1000, i = 0; while (i < sizes.length - 1 && left > sizes[i]!) left -= sizes[i++]!; setPart(i); }, 250);
    return () => clearInterval(timer);
  }, [state, show]);
  const press = () => {
    if (state !== "off") return stop.current();
    if (!show) return;
    setError(null); setState("tuning"); jingle();
    stop.current = say(words, { viaDeepgram, started: () => setState("on"), done: (worked) => { if (closed.current) return; setState("off"); setPart(-1); if (!worked) setError("This browser can't read aloud. You can read the news below."); } });
  };
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="radio-title" className="m-auto w-[min(36rem,calc(100vw-1.5rem))] max-w-none bg-transparent backdrop:bg-deep/85">
      <div className="relative max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-night text-white"><div className="airmail h-2.5" />
        <button type="button" aria-label="Close" className="absolute right-3 top-5 z-10 grid size-11 place-items-center rounded-xl hover:bg-white/15" onClick={() => dialog.current?.close()}><X /></button>
        <div className="p-6 sm:p-8">
          <div className="flex items-end gap-5"><Bird className={`w-28 shrink-0 ${state === "on" ? "hop" : "bob"}`} mood={moodOf(data.cases, 9)} />
            <div className="min-w-0 pb-2"><p className="flex w-fit items-center gap-2 rounded-md px-2 py-0.5 text-[0.8125rem] font-semibold" style={{ background: state === "on" ? "#c23a1e" : "rgb(255 255 255 / 0.14)" }}><Mast size={14} aria-hidden="true" />{state === "on" ? "On air" : state === "tuning" ? "Tuning in…" : "Ready"}</p><h2 id="radio-title" className="mt-2 text-[1.445rem]">Postie Radio</h2><p className="text-[0.9rem] text-[#c3cfcd]">{fullDate(data.today)}</p></div></div>
          <div className="mt-6 flex items-center gap-4 rounded-2xl bg-white/10 p-4">
            <button type="button" autoFocus disabled={!show} onClick={press} aria-label={state === "off" ? "Play the news" : "Stop"} className="grid size-14 shrink-0 place-items-center rounded-full bg-post transition-transform hover:scale-105">{state === "off" ? <Play size={24} fill="currentColor" className="ml-1" /> : <Square size={20} fill="currentColor" />}</button>
            <div aria-hidden="true" className="flex h-11 flex-1 items-center gap-1 overflow-hidden">{Array.from({ length: 34 }, (_, i) => <i key={i} className={`block w-full rounded-full ${state === "on" ? "wave bg-sun" : "bg-white/25"}`} style={{ height: `${26 + ((i * 37) % 70)}%`, animationDelay: `${-(i * 0.137)}s`, transform: state === "on" ? undefined : "scaleY(.35)" }} />)}</div>
            {show && <span className="shrink-0 text-[0.875rem] tabular-nums text-[#c3cfcd]">{Math.round(show.seconds / 5) * 5} s</span>}
          </div>
          {error && <div className="mt-4"><Problem>{error}</Problem></div>}
          {show ? <ol className="mt-5 grid gap-1">{show.parts.map((p, i) => <li key={i} className={`rounded-xl px-3.5 py-2.5 transition-colors ${i === part ? "bg-white/15" : ""}`}><p className="text-[0.8125rem] text-[#f2b65e]">{NAMES[p.kind] ?? "News"}</p><p className="leading-snug">{p.text}</p></li>)}</ol> : !error && <p role="status" className="mt-5 text-[#c3cfcd]">Reading your mail…</p>}
        </div>
      </div>
    </dialog>
  );
}
