import { get, send } from "./api.ts";

/** Alerts from the browser itself, even when Postie is closed. */
export const canAlert = () => import.meta.env.PROD && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhones offer alerts only to a site that was added to the Home Screen. */
export const needsHomeScreen = () => /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches;

const current = async () => (canAlert() ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null : null);
export const alertsOn = async () => Boolean(await current()) && Notification.permission === "granted";

export async function startAlerts() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Your browser blocks alerts from Postie. Allow notifications for this site in its settings, then try again.");
  const { key } = await get<{ key: string }>("/api/alerts"), worker = await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const made = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }).catch(() => { throw new Error("This browser couldn't turn alerts on. Chrome, Edge, Firefox and Safari can."); });
  try { await send("/api/alerts", made.toJSON()); } catch (e) { await made.unsubscribe(); throw e; }
}

export async function stopAlerts() {
  const sub = await current();
  if (!sub) return;
  await send("/api/alerts", { endpoint: sub.endpoint }, "DELETE").catch(() => {});
  await sub.unsubscribe();
}
