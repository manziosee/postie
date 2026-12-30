/** Postie talks first, once after each log-in. Kept in this browser, and easy to turn off. */
const KEY = "postie-greets", DONE = "postie-greeted";
const read = (store: () => Storage, key: string) => { try { return store().getItem(key); } catch { return null; } };
export const greets = () => read(() => localStorage, KEY) !== "off";
export const setGreets = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch { /* private window */ } };
/** True the first time only. Logging out clears it. */
export function shouldGreet() {
  if (!greets() || read(() => sessionStorage, DONE)) return false;
  try { sessionStorage.setItem(DONE, "yes"); } catch { return false; }
  return true;
}
