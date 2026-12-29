const KEPT = "postie-shared";

/** What another app shared with Postie. The service worker put it aside, and it is removed once taken. */
export async function takeShared(): Promise<{ files: File[]; text: string }> {
  if (!("caches" in window)) return { files: [], text: "" };
  const box = await caches.open(KEPT), files: File[] = [];
  let text = "";
  for (const request of await box.keys()) {
    const kept = await box.match(request);
    if (kept && request.url.endsWith("/text")) text = await kept.text();
    else if (kept) files.push(new File([await kept.blob()], decodeURIComponent(kept.headers.get("x-name") ?? "letter"), { type: kept.headers.get("content-type") ?? "" }));
  }
  await caches.delete(KEPT);
  return { files, text };
}
