import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Bird } from "./ui.tsx";

const KEY = "postie-tour";
const TIPS = [["counter", "Open an envelope", "Riverbend Clinic is a good first one. Postie explains it and starts a case."], ["clock", "Let time pass", "Send the letter Postie wrote, then press Skip 15 days. The clinic won't answer."], ["watch", "Watch Postie work", "This button plays a whole morning round, step by step."]] as const;

/** Three short tips on someone's first visit to the demo. */
export function Tour() {
  const [at, setAt] = useState(() => { try { return localStorage.getItem(KEY) ? -1 : 0; } catch { return -1; } });
  useEffect(() => {
    const target = at >= 0 ? document.querySelector<HTMLElement>(`[data-tour="${TIPS[at]![0]}"]`) : null;
    if (!target) return;
    target.style.outline = "3px solid #d98a1f"; target.style.outlineOffset = "6px";
    if (at && TIPS[at]![0] !== "clock") target.scrollIntoView({ block: "center", behavior: "smooth" });
    return () => { target.style.outline = ""; target.style.outlineOffset = ""; };
  }, [at]);
  if (at < 0) return null;
  const end = () => { try { localStorage.setItem(KEY, "seen"); } catch { /* shown again next time */ } setAt(-1); };
  const [, title, text] = TIPS[at]!;
  return (
    <aside aria-label="A short tour" className="drop fixed right-3 z-30 max-sm:bottom-24 sm:top-24 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-[#fffef9] p-4 shadow-[0_0_0_1px_rgb(23_32_31/0.12),0_30px_50px_-18px_rgb(23_32_31/0.6)] sm:right-5">
      <div className="flex gap-3"><Bird className="w-14 shrink-0 self-start" /><div className="min-w-0 pr-8"><p className="text-[0.9rem] text-soft">Tip {at + 1} of {TIPS.length}</p><p className="text-lg font-semibold leading-tight">{title}</p><p className="mt-1 leading-snug text-soft">{text}</p></div></div>
      <button type="button" aria-label="Close the tour" className="absolute right-2 top-2 grid size-10 place-items-center rounded-xl hover:bg-ink/5" onClick={end}><X size={20} /></button>
      <div className="mt-3 flex justify-end gap-2">{at > 0 && <button type="button" className="btn btn-line !min-h-11" onClick={() => setAt(at - 1)}>Back</button>}<button type="button" className="btn btn-dark !min-h-11" onClick={() => (at === TIPS.length - 1 ? end() : setAt(at + 1))}>{at === TIPS.length - 1 ? "Got it" : "Next"}</button></div>
    </aside>
  );
}
