import { useEffect, useRef, useState } from "react";
import { Upload, LockKeyhole } from "lucide-react";
import { bounds, FileIssue, type DocumentText } from "../domain/files";
import { readFile } from "../services/readFile";
type Prompt = {
  missing: number[];
  total: number;
  answer: (yes: boolean) => void;
};
export function FileInput({ onRead }: { onRead: (doc: DocumentText) => void }) {
  const [status, report] = useState(""),
    [error, fail] = useState(""),
    [prompt, ask] = useState<Prompt>();
  const active = useRef<AbortController | null>(null);
  const [allPages, setAllPages] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function start(file: File) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    fail("");
    report("Checking file");
    function cancel(message: string) {
      controller.abort();
      active.current = null;
      report("");
      ask(undefined);
      fail(message);
    }
    const timeout = () =>
      window.setTimeout(
        () => cancel("Reading timed out. Try fewer pages or a smaller image."),
        bounds.timeout,
      );
    let timer = timeout();
    signal.addEventListener("abort", () => clearTimeout(timer));
    try {
      const doc = await readFile(
        file,
        signal,
        (s) => {
          if (!signal.aborted) report(s);
        },
        (missing, total) =>
          new Promise((resolve, reject) => {
            signal.throwIfAborted();
            clearTimeout(timer);
            const abort = () => reject(signal.reason);
            signal.addEventListener("abort", abort);
            ask({
              missing,
              total,
              answer: (yes) => {
                signal.removeEventListener("abort", abort);
                ask(undefined);
                timer = timeout();
                resolve(yes);
              },
            });
          }),
        allPages,
      );
      if (!signal.aborted) onRead(doc);
    } catch (e) {
      if (!signal.aborted)
        fail(
          e instanceof FileIssue
            ? e.message
            : "Could not open the file. Retry or paste the text.",
        );
    } finally {
      clearTimeout(timer);
      if (!signal.aborted) {
        active.current = null;
        report("");
        ask(undefined);
      }
    }
  }
  return (
    <div className="filebox">
      <small>
        <LockKeyhole size={16} />
        Files stay on this device. Nothing is uploaded or saved.
      </small>
      <p>
        PNG, JPEG, WebP or PDF · Up to {bounds.bytes / 1e6} MB · First{" "}
        {bounds.pages} PDF pages
      </p>
      <label>
        <input
          type="checkbox"
          checked={allPages}
          disabled={!!status}
          onChange={(e) => setAllPages(e.target.checked)}
        />{" "}
        Also read images on PDF pages with text
      </label>
      <small>
        Full-page English OCR takes longer and may repeat printed text.
      </small>
      <input
        hidden
        ref={picker}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void start(file);
        }}
      />
      <div role="status">
        {prompt ? (
          <p>
            No selectable text on pages {prompt.missing.join(", ")}. Use local
            English OCR for these pages?{" "}
            {prompt.total > bounds.pages &&
              "Pages beyond " + bounds.pages + " will be omitted."}
          </p>
        ) : (
          status
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="filebuttons">
        {prompt && (
          <>
            <button className="primary" onClick={() => prompt.answer(true)}>
              Run OCR
            </button>
            {prompt.missing.length < Math.min(bounds.pages, prompt.total) && (
              <button onClick={() => prompt.answer(false)}>
                Use selectable text only
              </button>
            )}
          </>
        )}
        {status ? (
          <button
            onClick={() => {
              active.current?.abort();
              active.current = null;
              report("");
              ask(undefined);
              fail("Reading cancelled. Choose another file to retry.");
            }}
          >
            Cancel
          </button>
        ) : (
          <button className="primary" onClick={() => picker.current?.click()}>
            <Upload size={18} />
            Choose file
          </button>
        )}
      </div>
      <small>
        Review and redact the extracted text before running a check.
      </small>
    </div>
  );
}
