import { useEffect, useState, useSyncExternalStore } from "react";
import { send, type Letter } from "../api.ts";

export const LANGUAGES = [["en", "English"], ["fr", "Français"], ["es", "Español"], ["pt", "Português"], ["id", "Bahasa Indonesia"], ["sw", "Kiswahili"], ["rw", "Ikinyarwanda"]] as const;
export type Lang = (typeof LANGUAGES)[number][0];

const KEY = "postie-language";
let chosen: Lang = LANGUAGES.find(([id]) => { try { return localStorage.getItem(KEY) === id; } catch { return false; } })?.[0] ?? "en";
const choose = (lang: Lang) => { chosen = lang; try { localStorage.setItem(KEY, lang); } catch { /* private window */ } dispatchEvent(new Event("language")); };
export const useLanguage = () => useSyncExternalStore((tell) => { addEventListener("language", tell); return () => removeEventListener("language", tell); }, () => chosen);

export function LanguagePicker() {
  const lang = useLanguage();
  return (
    <div>
      <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-2xl bg-ice p-1" role="group" aria-label="Explain letters in">
        {LANGUAGES.map(([id, name]) => <button key={id} type="button" lang={id} aria-pressed={lang === id} onClick={() => choose(id)} className={`min-h-11 rounded-xl px-3.5 font-medium transition-colors ${lang === id ? "bg-night text-white" : "text-soft hover:text-ink"}`}>{name}</button>)}
      </div>
      {lang !== "en" && <p className="mt-2 text-[0.875rem] text-soft">This translation hasn't been checked by a native speaker yet. Compare important details with the English.</p>}
    </div>
  );
}

const cache = new Map<string, { explanation: string; nextStep: string | null }>();

/** A letter's explanation in the chosen language. Shows the English until the translation arrives. */
export function useExplained(letter: Pick<Letter, "id" | "direction" | "explanation" | "facts"> | undefined) {
  const lang = useLanguage(), key = `${letter?.id}:${lang}`;
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const needed = lang !== "en" && letter?.direction === "in";
  useEffect(() => {
    if (!needed || cache.has(key)) return;
    let gone = false;
    send<{ explanation: string; nextStep: string | null }>(`/api/letters/${letter!.id}/translate`, { language: lang }).then(
      (t) => { cache.set(key, t); if (!gone) redraw((n) => n + 1); }, () => { if (!gone) setFailed(key); });
    return () => { gone = true; };
  }, [key, needed]);
  const found = needed ? cache.get(key) : undefined;
  return {
    lang: found ? lang : ("en" as Lang),
    text: found?.explanation ?? letter?.explanation ?? "",
    nextStep: found ? found.nextStep : letter?.facts?.next_step ?? null,
    note: !needed || found ? null : failed === key ? "This couldn't be translated just now, so here is the English." : "Translating…",
  };
}
