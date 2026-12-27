import { assemble, bounds, FileIssue, identify } from "../domain/files";
import type { Worker as OCRWorker } from "tesseract.js";
import type { PDFPageProxy } from "pdfjs-dist";
import { limit } from "../domain/scan";

type Progress = (message: string) => void;
type Ask = (missing: number[], total: number) => Promise<boolean>;
export async function raster(page: PDFPageProxy, signal: AbortSignal) {
  const { width, height } = page.getViewport({ scale: 1 });
  const scale = Math.min(
    2.5,
    Math.sqrt(bounds.renderPixels / (width * height)),
    4096 / Math.max(width, height),
  );
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const task = page.render({ canvas, viewport, annotationMode: 0 });
  const cancel = () => task.cancel();
  signal.addEventListener("abort", cancel);
  try {
    await task.promise;
    return canvas;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
export async function readFile(
  file: File,
  signal: AbortSignal,
  progress: Progress,
  ask: Ask,
  allPages = false,
) {
  const kind = await identify(file);
  signal.throwIfAborted();
  let worker: OCRWorker | undefined;
  let label = "";
  const stop = () => {
    void worker?.terminate();
    worker = undefined;
  };
  signal.addEventListener("abort", stop);
  async function recognize(canvas: HTMLCanvasElement, description: string) {
    try {
      signal.throwIfAborted();
      label = description;
      progress(label + " · Preparing English OCR");
      if (!worker) {
        const { createWorker, OEM } = await import("tesseract.js");
        signal.throwIfAborted();
        const base = location.origin + "/ocr/";
        worker = await createWorker("eng", OEM.LSTM_ONLY, {
          workerPath: base + "worker.min.js",
          workerBlobURL: false,
          langPath: base,
          corePath: base + "tesseract-core-lstm.wasm.js",
          cacheMethod: "none",
          logger: ({ status, progress: value }) => {
            if (status === "recognizing text" && !signal.aborted)
              progress(label + " · " + Math.round(value * 100) + "%");
          },
          errorHandler: () => {},
        });
        if (signal.aborted) {
          stop();
          signal.throwIfAborted();
        }
      }
      return (await worker!.recognize(canvas)).data.text
        .trim()
        .slice(0, limit + 1);
    } catch {
      throw new FileIssue(
        "OCR could not read this file. Retry with a clearer image or paste the text.",
      );
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  try {
    if (kind === "image") {
      progress("Opening screenshot");
      const bitmap = await createImageBitmap(file).catch(() => {
        throw new FileIssue(
          "Image is damaged or unreadable. Export a fresh PNG or JPEG.",
        );
      });
      const canvas = document.createElement("canvas");
      try {
        if (
          bitmap.width * bitmap.height > bounds.pixels ||
          Math.max(bitmap.width, bitmap.height) > 8192
        )
          throw new FileIssue(
            "Image dimensions are too large. Crop the screenshot and retry.",
          );
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0);
      } finally {
        bitmap.close();
      }
      return assemble(
        kind,
        [await recognize(canvas, "Reading screenshot")],
        1,
        true,
      );
    }
    progress("Opening PDF");
    const [pdf, { default: workerSrc }, data] = await Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      file.arrayBuffer(),
    ]);
    signal.throwIfAborted();
    pdf.GlobalWorkerOptions.workerSrc = workerSrc;
    const task = pdf.getDocument({
      data,
      enableXfa: false,
      useWasm: false,
      maxImageSize: bounds.pixels,
      canvasMaxAreaInBytes: bounds.pixels * 4,
    });
    const destroy = () => {
      void task.destroy().catch(() => {});
    };
    signal.addEventListener("abort", destroy);
    try {
      const doc = await task.promise;
      const count = Math.min(bounds.pages, doc.numPages);
      const pages: string[] = [],
        missing: number[] = [];
      for (let i = 1; i <= count; i++) {
        signal.throwIfAborted();
        progress("Reading PDF page " + i + " of " + count);
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        let value = "";
        for (const item of content.items) {
          if ("str" in item) value += item.str + (item.hasEOL ? "\n" : " ");
          if (value.length > limit) break;
        }
        pages.push(value.trim().slice(0, limit + 1));
        if (!value.trim()) missing.push(i);
        page.cleanup();
      }
      const ocr =
        allPages || (missing.length > 0 && (await ask(missing, doc.numPages)));
      if (ocr)
        for (const i of allPages ? pages.map((_, i) => i + 1) : missing) {
          signal.throwIfAborted();
          const page = await doc.getPage(i);
          signal.throwIfAborted();
          const extra = await recognize(
            await raster(page, signal),
            "OCR page " + i + " of " + count,
          );
          if (extra && !pages[i - 1].includes(extra))
            pages[i - 1] = [pages[i - 1], extra].filter(Boolean).join("\n");
          page.cleanup();
        }
      const result = assemble(kind, pages, doc.numPages, ocr);
      if (!allPages && count > missing.length)
        result.notes.push(
          "Images on pages with selectable text were skipped. Choose the file again with full-page OCR to check them.",
        );
      return result;
    } catch (e) {
      if (e instanceof FileIssue) throw e;
      if (e instanceof Error && e.name === "PasswordException")
        throw new FileIssue(
          "Password-protected PDF. Choose an unlocked copy or paste the text.",
        );
      throw new FileIssue(
        "PDF is damaged or unreadable. Export a fresh PDF or use screenshots.",
      );
    } finally {
      signal.removeEventListener("abort", destroy);
      if (!signal.aborted) destroy();
    }
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
