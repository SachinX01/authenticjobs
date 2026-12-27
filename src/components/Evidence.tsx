import { useRef, useState } from "react";
import { bounds, identify } from "../domain/files";
import { sensitive } from "../domain/community";
import { raster, readFile } from "../services/readFile";
async function open(file: File, page: number) {
  if ((await identify(file)) === "image") {
    const image = await createImageBitmap(file);
    try {
      if (image.width * image.height > bounds.pixels) throw Error();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      return { canvas, count: 1 };
    } finally {
      image.close();
    }
  }
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    enableXfa: false,
    useWasm: false,
    maxImageSize: bounds.pixels,
    canvasMaxAreaInBytes: bounds.pixels * 4,
  });
  try {
    const doc = await task.promise;
    return {
      canvas: await raster(
        await doc.getPage(page),
        new AbortController().signal,
      ),
      count: doc.numPages,
    };
  } finally {
    await task.destroy();
  }
}
export function Evidence({
  add,
  editing,
}: {
  add: (s: string) => void;
  editing: (v: boolean) => void;
}) {
  const [file, setFile] = useState<File>(),
    [count, pages] = useState(1),
    [page, choose] = useState(1);
  const [box, change] = useState([0, 0, 25, 15]),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  async function load(f: File, n: number) {
    editing(true);
    wait(true);
    say("");
    setFile(f);
    try {
      const data = await open(f, n),
        c = canvas.current!;
      c.width = data.canvas.width;
      c.height = data.canvas.height;
      c.getContext("2d")!.drawImage(data.canvas, 0, 0);
      pages(data.count);
      choose(n);
    } catch {
      say("Could not open this page. Choose a valid image or PDF up to 10 MB.");
      setFile(undefined);
      editing(false);
    } finally {
      wait(false);
    }
  }
  function redact() {
    const c = canvas.current!,
      ctx = c.getContext("2d")!;
    ctx.fillStyle = "black";
    ctx.fillRect(
      Math.floor((box[0] * c.width) / 100),
      Math.floor((box[1] * c.height) / 100),
      Math.ceil((box[2] * c.width) / 100),
      Math.ceil((box[3] * c.height) / 100),
    );
    say("Black rectangle applied. Check the new pixels before adding.");
  }
  async function attach() {
    wait(true);
    say("Checking for sensitive text locally…");
    try {
      const url = canvas.current!.toDataURL("image/png"),
        raw = url.split(",")[1];
      if (raw.length > 4194304)
        return say("Over 3 MiB. Choose a smaller screenshot.");
      const image = new File(
        [Uint8Array.from(atob(raw), (x) => x.charCodeAt(0))],
        "preview.png",
        { type: "image/png" },
      );
      const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), bounds.timeout);
      try {
        const result = await readFile(
          image,
          controller.signal,
          () => {},
          async () => false,
        );
        if (sensitive(result.text))
          return say("Possible sensitive information. Cover it before adding.");
      } catch (e) {
        if (!(
          e instanceof Error &&
          /no .*(text|words)|could not find|did not find|too little/i.test(
            e.message,
          )
        ))
          return say(
            "Local text check unavailable. Try a clearer image or discard it and use a redacted excerpt.",
          );
      } finally {
        clearTimeout(timer);
      }
      add(raw);
      setFile(undefined);
      editing(false);
      say("");
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>Private screenshots</legend>
      {!file ? (
        <label>
          Choose PNG, JPEG, WebP or a PDF page locally
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f, 1);
              e.target.value = "";
            }}
          />
        </label>
      ) : (
        <>
          {count > 1 && (
            <>
              <label>
                PDF page (1–{count})
                <input
                  type="number"
                  min={1}
                  max={count}
                  value={page}
                  onChange={(e) => choose(+e.target.value)}
                />
              </label>
              <button
                disabled={!Number.isInteger(page) || page < 1 || page > count}
                onClick={() => load(file, page)}
              >
                Load page and reset edits
              </button>
            </>
          )}
          <p>
            Cover private areas with solid black. Adjust the rectangle as a
            percentage of the image. Repeat as needed.
          </p>
          <div className="aj-grid">
            {["Left", "Top", "Width", "Height"].map((name, i) => (
              <label key={name}>
                {name} %
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={box[i]}
                  onChange={(e) =>
                    change(
                      box.map((v, j) =>
                        i === j
                          ? Math.max(0, Math.min(100, +e.target.value))
                          : v,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </div>
        </>
      )}
      <div hidden={!file} className="aj-canvas">
        <canvas ref={canvas} aria-label="Current redacted pixels" />
        <span
          style={{
            left: box[0] + "%",
            top: box[1] + "%",
            width: box[2] + "%",
            height: box[3] + "%",
          }}
        />
      </div>
      {file && (
        <div className="aj-row">
          <button onClick={redact}>Apply black rectangle</button>
          <button onClick={attach}>Add sanitised image</button>
          <button
            onClick={() => {
              setFile(undefined);
              editing(false);
              say("");
            }}
          >
            Discard screenshot
          </button>
        </div>
      )}
      <p role="status">{message}</p>
    </fieldset>
  );
}
