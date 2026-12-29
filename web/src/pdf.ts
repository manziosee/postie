import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;
const LONG_SIDE = 1800;

/** Turns the first pages of a PDF into photos, here in the browser. The PDF itself is never uploaded. */
export async function pdfToPhotos(file: File, most: number): Promise<{ files: File[]; more: boolean }> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: "/pdfjs/wasm/", standardFontDataUrl: "/pdfjs/standard_fonts/", cMapUrl: "/pdfjs/cmaps/", cMapPacked: true });
  try {
    const pdf = await task.promise, files: File[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, most); n++) {
      const page = await pdf.getPage(n), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(size.width, size.height) });
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
      if (!blob) throw new Error("The page could not be drawn.");
      files.push(new File([blob], `${file.name.replace(/\.pdf$/i, "")}-${n}.jpg`, { type: "image/jpeg" }));
    }
    return { files, more: pdf.numPages > most };
  } finally { await task.destroy(); }
}
