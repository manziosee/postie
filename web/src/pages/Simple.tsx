import { ArrowLeft, Camera, ChevronRight, HandCoins, LifeBuoy, Loader2, Mic, ShieldQuestion, Square, UserRound, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Overview, type Status } from "../api.ts";
import { useAddLetter } from "../components/AddLetter.tsx";
import { Bird, moodOf, Problem } from "../components/ui.tsx";
import { say } from "../voice.ts";
import { useWords } from "../words.ts";
import { ORDER, whatNow } from "./Home.tsx";

/** Big and simple: three buttons, and the one thing that comes first. */
export function Simple({ data, status, onFiles, onTalk, incoming, onIncoming }: { incoming: File[] | null; onIncoming: () => void; data: Overview; status: Status | null; onFiles: (files: File[]) => void; onTalk: () => void }) {
  const t = useWords(), [help, setHelp] = useState(false), [voice, setVoice] = useState<"idle" | "loading" | "playing" | "none">("idle"), stop = useRef<() => void>(() => {}), title = useRef<HTMLHeadingElement>(null);
  const { begin, opening, wrong, canRead, windows } = useAddLetter({ mode: data.mode, status, onFiles, incoming, onIncoming });
  useEffect(() => () => stop.current(), []);
  const listen = () => {
    if (voice === "loading" || voice === "playing") return stop.current();
    setVoice("loading");
    stop.current = say(data.briefing, { viaDeepgram: status?.canSpeak ?? false, started: () => setVoice("playing"), done: (worked) => setVoice(worked ? "idle" : "none") });
  };
  const show = (next: boolean) => { stop.current(); setHelp(next); setTimeout(() => title.current?.focus()); };
  const first = data.cases.filter((c) => c.state === "overdue" || c.state === "needs_you").sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.respondBy ?? "9").localeCompare(b.respondBy ?? "9"))[0];
  const HELP = [[UserRound, "Ask someone I trust", first ? `#/case/${first.id}` : "#/helper"], [ShieldQuestion, "Is this message a scam?", "#/check"], [HandCoins, "I already sent money", "#/rescue"]] as const;
  const big = "flex min-h-24 w-full items-center gap-5 rounded-3xl px-6 py-5 text-left font-title text-[1.6rem] font-medium leading-tight transition-transform hover:-translate-y-0.5 disabled:opacity-60";
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4 px-4 pb-16 pt-6">
      {help ? <>
        <button type="button" onClick={() => show(false)} className="inline-flex min-h-12 items-center gap-2 justify-self-start font-semibold"><ArrowLeft aria-hidden="true" />{t("Back")}</button>
        <h1 ref={title} tabIndex={-1} className="text-[2rem] outline-none">{t("Get help")}</h1>
        {HELP.map(([Icon, label, href]) => <a key={label} href={href} className={`${big} bg-white shadow-[inset_0_0_0_2px_#c9cdc3]`}><Icon size={34} className="shrink-0" aria-hidden="true" />{t(label)}</a>)}
        <button type="button" onClick={onTalk} className={`${big} bg-white shadow-[inset_0_0_0_2px_#c9cdc3]`}><Mic size={34} className="shrink-0" aria-hidden="true" />{t("Ask Postie")}</button>
      </> : <>
        <div className="flex items-center gap-4"><Bird className="w-24 shrink-0" mood={moodOf(data.cases)} /><h1 ref={title} tabIndex={-1} className="text-[2rem] leading-tight outline-none">{t("What can I do for you?")}</h1></div>
        <button type="button" disabled={!canRead || opening} onClick={() => begin()} className={`${big} bg-post text-white`}><Camera size={38} className="shrink-0" aria-hidden="true" />{opening ? "Opening…" : t("Add a letter")}</button>
        <button type="button" onClick={listen} className={`${big} bg-night text-white`}>{voice === "loading" ? <Loader2 size={38} className="shrink-0 animate-spin" aria-hidden="true" /> : voice === "playing" ? <Square size={34} className="shrink-0" aria-hidden="true" /> : <Volume2 size={38} className="shrink-0" aria-hidden="true" />}{voice === "loading" || voice === "playing" ? t("Stop") : t("Listen")}</button>
        <button type="button" onClick={() => show(true)} className={`${big} bg-[#f7dfa8]`}><LifeBuoy size={38} className="shrink-0" aria-hidden="true" />{t("Get help")}</button>
        {status && !canRead && <p>Postie can't read new letters right now.</p>}<Problem>{wrong}</Problem>{voice === "none" && <p role="status">This browser can't read aloud.</p>}
        {(voice === "playing" || voice === "loading") && <p className="rounded-2xl bg-white p-5">{data.briefing}</p>}
        {first && <a href={`#/case/${first.id}`} className="mt-2 flex items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-[inset_0_0_0_1px_var(--color-line)]"><span><span className="block text-soft">{t("First")}</span><strong className="block font-semibold">{first.title}</strong><span className="block">{whatNow(first, data.today)}</span></span><ChevronRight className="shrink-0" aria-hidden="true" /></a>}
        {data.mode === "demo" && <p className="text-soft">These letters are invented. <a href="#/login" className="font-semibold underline">Log in</a> to see your own.</p>}
      </>}
      {windows}
    </div>
  );
}
