import { ArrowLeft, ArrowRight, Camera, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { count } from "../api.ts";

const TYPES = "image/jpeg,image/png,image/webp";

/** Phone photos are far larger than a reader needs, and six of them must fit in one upload. */
async function shrink(file: File): Promise<File> {
  if (file.size < 1_200_000) return file;
  try {
    const image = await createImageBitmap(file), scale = Math.min(1, 2200 / Math.max(image.width, image.height));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

interface Page { id: number; file: File; url: string }
let next = 0;
const page = (file: File): Page => ({ id: next++, file, url: URL.createObjectURL(file) });

/** Puts the photos of one letter in order before Postie reads them. */
export function Pages({ first, max: MAX, more = false, onClose, onRead }: { first: File[]; max: number; more?: boolean; onClose: () => void; onRead: (files: File[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null), picker = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState(more);
  const add = (files: File[]) => setPages((now) => { const room = MAX - now.length; setExtra(files.length > room); return [...now, ...files.slice(0, Math.max(0, room)).map(page)]; });
  useEffect(() => { dialog.current?.showModal(); setPages(first.slice(0, MAX).map(page)); setExtra(more || first.length > MAX); }, []);
  const urls = useRef<Page[]>([]); urls.current = pages;
  useEffect(() => () => urls.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  const move = (i: number, by: number) => setPages((now) => { const list = [...now]; [list[i], list[i + by]] = [list[i + by]!, list[i]!]; return list; });
  const small = "grid size-11 place-items-center rounded-xl bg-ice hover:bg-line disabled:opacity-35";

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="pages-title" className="m-auto w-[min(46rem,calc(100vw-1.5rem))] max-w-none bg-transparent backdrop:bg-deep/85">
      <div className="paper max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl"><div className="airmail h-3" /><div className="p-5 sm:p-8">
        <h2 id="pages-title" className="text-[1.224rem]">Is that the whole letter?</h2>
        <p className="mt-2 text-soft">Add a photo of each page, front and back, in reading order. Up to {MAX}.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {pages.map((p, i) => (
            <li key={p.id} className="rounded-xl bg-snow p-2 shadow-[inset_0_0_0_1px_var(--color-line)]">
              <img src={p.url} alt={`Page ${i + 1}`} className="h-44 w-full rounded-lg bg-ice object-contain" />
              <p className="px-1 pt-2 font-semibold">Page {i + 1}</p>
              <div className="mt-1 flex justify-between gap-1">
                <button type="button" className={small} disabled={i === 0} aria-label={`Move page ${i + 1} earlier`} onClick={() => move(i, -1)}><ArrowLeft size={18} /></button>
                <button type="button" className={small} disabled={i === pages.length - 1} aria-label={`Move page ${i + 1} later`} onClick={() => move(i, 1)}><ArrowRight size={18} /></button>
                <button type="button" className={small} aria-label={`Remove page ${i + 1}`} onClick={() => { URL.revokeObjectURL(p.url); setPages(pages.filter((x) => x !== p)); }}><Trash2 size={18} /></button>
              </div>
            </li>))}
          {pages.length < MAX && <li className="grid"><button type="button" onClick={() => picker.current?.click()} className="grid min-h-44 place-content-center justify-items-center gap-2 rounded-xl border-2 border-dashed border-[#a5ada8] font-semibold hover:bg-ice"><Camera size={26} />Add a page</button></li>}
        </ul>
        {extra && <p role="status" className="mt-3 font-medium text-postdark">Postie can read {MAX} pages at a time, so the rest were left out.</p>}
        <input ref={picker} type="file" multiple accept={TYPES} className="sr-only" tabIndex={-1} aria-label="Choose more pages" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) add(files); }} />
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" autoFocus className="btn btn-main" disabled={busy || !pages.length} onClick={async () => { setBusy(true); onRead(await Promise.all(pages.map((p) => shrink(p.file)))); }}>{busy ? "Getting ready…" : `Read ${count(pages.length, "page")}`}</button>
          <button type="button" className="btn btn-line" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </div></div>
    </dialog>
  );
}
