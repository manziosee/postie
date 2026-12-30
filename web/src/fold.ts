/** Whether the side menu is folded to its icons. Kept in this browser. */
const KEY = "postie-menu";
export const folded = () => { try { return localStorage.getItem(KEY) === "folded"; } catch { return false; } };
export const setFolded = (on: boolean) => { try { if (on) localStorage.setItem(KEY, "folded"); else localStorage.removeItem(KEY); } catch { /* private window */ } };
