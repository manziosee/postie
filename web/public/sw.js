// Lets the phone's share menu send a photo, PDF or message to Postie, and shows Postie's alerts. Letters are never stored for offline use.
const KEPT = "postie-shared";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/share") return;
  e.respondWith((async () => {
    const form = await e.request.formData();
    await caches.delete(KEPT);
    const box = await caches.open(KEPT);
    const files = form.getAll("letter").filter((f) => f instanceof File && f.size);
    await Promise.all(files.map((f, i) => box.put(`/shared/${i}`, new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name) } }))));
    const text = [form.get("title"), form.get("text"), form.get("url")].filter(Boolean).join("\n");
    if (text) await box.put("/shared/text", new Response(text));
    return Response.redirect("/#/received", 303);
  })());
});

self.addEventListener("push", (e) => {
  let say = {};
  try { say = e.data?.json() ?? {}; } catch { /* a message without words */ }
  e.waitUntil(self.registration.showNotification(String(say.title || "Postie"), { body: String(say.body || "Something needs you today."), icon: "/icon-192.png", tag: "postie", data: "/#/dashboard" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow("/#/dashboard");
    await open.navigate("/#/dashboard").catch(() => {});
    return open.focus();
  })());
});
