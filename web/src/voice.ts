/** Playing and recording, shared by every button that speaks or listens. */
let stopCurrent: (() => void) | null = null;

const ready = new Map<string, Promise<Blob>>();
const fetchVoice = async (text: string, language: string, voice?: "clerk") => {
  const response = await fetch("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 2500), language, voice }) });
  if (!response.ok) throw new Error();
  return response.blob();
};
/** Fetches the voice before Play is pressed, so that it starts at once. */
export const prepare = (text: string) => { if (ready.has(text)) return; const voice = fetchVoice(text, "en"); ready.clear(); ready.set(text, voice); voice.catch(() => ready.delete(text)); };

/** Reads text aloud with Deepgram, or with the browser's own voice. Returns a way to stop. `done(false)` means nothing could be said. */
export function say(text: string, { viaDeepgram, lang = "en", who, started, done }: { viaDeepgram: boolean; lang?: string; who?: "clerk"; started: () => void; done: (worked: boolean) => void }) {
  stopCurrent?.();
  let ended = false, cancel = () => {};
  const finish = (worked = true) => {
    if (ended) return;
    ended = true;
    cancel();
    if (stopCurrent === stop) stopCurrent = null;
    done(worked);
  };
  const stop = () => finish();
  stopCurrent = stop;
  const browserVoice = () => {
    if (!("speechSynthesis" in window)) return finish(false);
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = ({ fr: "fr-FR", es: "es-ES", pt: "pt-BR", id: "id-ID" } as Record<string, string>)[lang] ?? "en-US";
    speech.rate = 0.95;
    speech.onend = () => finish();
    speech.onerror = () => finish(false);
    cancel = () => window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
    started();
  };
  void (async () => {
    if (!viaDeepgram) return browserVoice();
    try {
      const url = URL.createObjectURL(await ((lang === "en" && !who && ready.get(text)) || fetchVoice(text, lang, who)));
      if (ended) return URL.revokeObjectURL(url);
      const audio = new Audio(url);
      cancel = () => { audio.pause(); URL.revokeObjectURL(url); };
      audio.onended = () => finish();
      await audio.play();
      if (!ended) started();
    } catch { if (!ended) browserVoice(); }
  })();
  return stop;
}

export interface Recording { stop: () => void; cancel: () => void }

/** Languages Deepgram can speak. For the others, a phone or computer may have a voice of its own. */
export const SPOKEN = ["en", "fr", "es"];
export const hasOwnVoice = (lang: string) => "speechSynthesis" in window && speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang));

/** Records until `stop`, 30 seconds, a pause after someone has spoken, or `patience` without a word. `level` gives the loudness, from 0 to 1. */
export async function listen({ level, patience = 30_000, done }: { level?: (n: number) => void; patience?: number; done: (audio: Blob, spoke: boolean) => void }): Promise<Recording> {
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { throw new Error("Postie can't use the microphone. Allow it in your browser, or type your question."); }
  const parts: Blob[] = [], recorder = new MediaRecorder(stream);
  let dropped = false;
  const context = new AudioContext(), meter = context.createAnalyser(), wave = new Uint8Array(1024);
  context.createMediaStreamSource(stream).connect(meter);
  const start = Date.now();
  let heard = 0, quietSince = start;
  const watch = setInterval(() => {
    meter.getByteTimeDomainData(wave);
    const loud = Math.sqrt(wave.reduce((sum, v) => sum + (v - 128) ** 2, 0) / wave.length) / 128, now = Date.now();
    level?.(Math.min(1, loud * 6));
    if (loud > 0.03) { heard++; quietSince = now; }
    if ((heard > 3 && now - quietSince > 1600) || (heard <= 3 && now - start > patience) || now - start > 30_000) end();
  }, 80);
  const end = () => { if (recorder.state === "recording") recorder.stop(); };
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.onstop = () => {
    clearInterval(watch);
    void context.close();
    stream.getTracks().forEach((t) => t.stop());
    if (!dropped) done(new Blob(parts, { type: recorder.mimeType.split(";")[0] }), heard > 3);
  };
  recorder.start();
  return { stop: end, cancel: () => { dropped = true; end(); } };
}
