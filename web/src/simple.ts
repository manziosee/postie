import { useSyncExternalStore } from "react";

const KEY = "postie-simple";
let on = (() => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } })();
const show = () => document.documentElement.classList.toggle("simple", on);
show();
const watch = (tell: () => void) => { addEventListener("simple", tell); return () => removeEventListener("simple", tell); };

/** Large words and three buttons, for anyone who finds the full Postie too much. Kept in this browser. */
export const useSimple = () => useSyncExternalStore(watch, () => on);
export const setSimple = (next: boolean) => { on = next; show(); try { if (next) localStorage.setItem(KEY, "on"); else localStorage.removeItem(KEY); } catch { /* private window */ } dispatchEvent(new Event("simple")); };
