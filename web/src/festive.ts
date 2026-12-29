import { useEffect, useState, useSyncExternalStore } from "react";
import type { Yarn } from "./api.ts";

const KEY = "postie-festive";
const inSeason = () => { const d = new Date(), m = d.getMonth(); return m === 11 || (m === 0 && d.getDate() <= 6); };
let on = (() => { try { const kept = localStorage.getItem(KEY); return kept ? kept === "on" : inSeason(); } catch { return inSeason(); } })();
const watch = (tell: () => void) => { addEventListener("festive", tell); return () => removeEventListener("festive", tell); };

/** Snow and a scarf: on by itself in December and early January, and always up to the reader. */
export const useFestive = () => useSyncExternalStore(watch, () => on);
export const setFestive = (next: boolean) => { on = next; try { localStorage.setItem(KEY, next ? "on" : "off"); } catch { /* private window */ } dispatchEvent(new Event("festive")); };

/** The real time, checked again every half minute, so a page left open never shows yesterday. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  return now;
}

const WORN = "postie-sweater";
let yarn: Yarn | null = (() => { try { return JSON.parse(localStorage.getItem(WORN) ?? "null") as Yarn | null; } catch { return null; } })();
/** The ugly sweater Postie wears on every page, once the reader has put it on. Only counts are kept, never words from a letter. */
export const useSweater = () => useSyncExternalStore(watch, () => yarn);
export const setSweater = (next: Yarn | null) => {
  if (JSON.stringify(next) === JSON.stringify(yarn)) return;
  yarn = next;
  try { if (next) localStorage.setItem(WORN, JSON.stringify(next)); else localStorage.removeItem(WORN); } catch { /* private window */ }
  dispatchEvent(new Event("festive"));
};
