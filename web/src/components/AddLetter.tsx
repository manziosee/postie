import { useEffect, useRef, useState } from "react";
import type { Mode, Status } from "../api.ts";
import { Consent, hasAgreed } from "./Consent.tsx";
import { Pages } from "./Pages.tsx";

/** Choosing a letter: the privacy notice, the file picker, and putting photos in order. */
export function useAddLetter({ mode, status, onFiles, incoming = null, onIncoming }: { mode: Mode; status: Status | null; onFiles: (files: File[]) => void; incoming?: File[] | null; onIncoming?: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<{ files: File[]; more: boolean } | null>(null);
  const [asking, setAsking] = useState<{ files: File[] } | null>(null);
  const [opening, setOpening] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const most = status?.pages ?? 6, canRead = status?.canRead ?? false;
  // A PDF is a whole letter. Photos may be one page of several, so ask first.
  const take = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf");
    setWrong(null);
    if (!files.length) return;
    if (pdfs.length && files.length > 1) return setWrong("Add one PDF, or several photos of one letter.");
    if (files.some((f) => !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.type))) return setWrong("Postie can read PDF, JPEG, PNG and WebP files.");
    if (!pdfs.length) return setPhotos({ files, more: false });
    if (status?.pdf) return onFiles(files);
    setOpening(true);
    try { setPhotos(await (await import("../pdf.ts")).pdfToPhotos(files[0]!, most)); }
    catch { setWrong("That PDF couldn't be opened. If it has a password, take photos of the pages instead."); }
    finally { setOpening(false); }
  };
  // Outside the owner's private Sprite, people first read where the letter goes.
  const begin = (files: File[] = []) => {
    if (mode !== "personal" && !hasAgreed(mode)) return setAsking({ files });
    if (files.length) void take(files); else picker.current?.click();
  };
  // Files shared to Postie from another app on the phone
  useEffect(() => { if (incoming && status) { begin(incoming); onIncoming?.(); } }, [incoming, status]);

  const windows = <>
    <input ref={picker} type="file" multiple className="sr-only" tabIndex={-1} aria-label="Choose a letter" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void take(files); }} />
    {asking && <Consent mode={mode} reader={status?.brain ?? null} onClose={() => setAsking(null)} onAgree={(practice) => { const files = practice ? [practice] : asking.files; setAsking(null); if (files.length) void take(files); else picker.current?.click(); }} />}
    {photos && <Pages first={photos.files} more={photos.more} max={most} onClose={() => setPhotos(null)} onRead={(files) => { setPhotos(null); onFiles(files); }} />}
  </>;
  return { begin, opening, wrong, most, canRead, windows };
}
