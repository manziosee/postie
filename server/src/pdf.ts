import { createRequire } from "node:module";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const LONG_SIDE = 1800;
const parts = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));

/** Draws the first pages of a PDF as photos, for a model that can't open PDFs. The browser does the same in web/src/pdf.ts. */
export async function pdfToPhotos(bytes: Uint8Array, most: number): Promise<{ photos: Buffer[]; total: number }> {
  const task = getDocument({
    data: new Uint8Array(bytes), verbosity: 0, cMapPacked: true,
    wasmUrl: `${parts}/wasm/`, standardFontDataUrl: `${parts}/standard_fonts/`, cMapUrl: `${parts}/cmaps/`,
  });
  try {
    const pdf = await task.promise, photos: Buffer[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, most); n++) {
      const page = await pdf.getPage(n), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(size.width, size.height) });
      const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      photos.push(await canvas.encode("jpeg", 88));
    }
    return { photos, total: pdf.numPages };
  } finally {
    await task.destroy();
  }
}
