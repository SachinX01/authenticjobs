import { limit } from "./scan";
export const bounds = {
  bytes: 10_000_000,
  pages: 10,
  timeout: 120000,
  pixels: 16000000,
  renderPixels: 3000000,
};
const signatures = {
  png: [137, 80, 78, 71, 13, 10, 26, 10],
  jpeg: [255, 216, 255],
  webp: [82, 73, 70, 70],
  pdf: [37, 80, 68, 70, 45],
};
export class FileIssue extends Error {}
export async function identify(file: File) {
  if (!file.size)
    throw new FileIssue("This file is empty. Choose a file with content.");
  if (file.size > bounds.bytes)
    throw new FileIssue(
      "File exceeds " +
        bounds.bytes / 1e6 +
        " MB. Compress it or split the PDF.",
    );
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const format = Object.entries(signatures).find(([, sig]) =>
    sig.every((b, i) => bytes[i] === b),
  )?.[0];
  const mime = format === "pdf" ? "application/pdf" : "image/" + format;
  if (
    !format ||
    (format === "webp" && String.fromCharCode(...bytes.slice(8)) !== "WEBP") ||
    (file.type &&
      file.type !== "application/octet-stream" &&
      file.type !== mime)
  )
    throw new FileIssue(
      "Unsupported or mismatched file. Choose a valid PNG, JPEG, WebP or PDF.",
    );
  return format === "pdf" ? "pdf" : "image";
}
export type DocumentText = {
  kind: "pdf" | "image" | "url";
  text: string;
  notes: string[];
};
export function assemble(
  kind: DocumentText["kind"],
  pages: string[],
  total: number,
  ocr: boolean,
): DocumentText {
  const notes: string[] = [];
  if (total > pages.length)
    notes.push(
      "Only the first " +
        pages.length +
        " pages were read. Pages " +
        (pages.length + 1) +
        "–" +
        total +
        " were omitted.",
    );
  const empty = pages.flatMap((p, i) => (p.trim() ? [] : [i + 1]));
  if (empty.length && kind === "pdf")
    notes.push("No text included from pages " + empty.join(", ") + ".");
  const text = pages.join("\n\n").trim();
  if (!text)
    throw new FileIssue(
      [
        ...notes,
        "No readable text found. Try a clearer screenshot or paste the message.",
      ].join(" "),
    );
  if (text.length > limit)
    notes.push(
      "Text was truncated to " +
        limit.toLocaleString("en-US") +
        " characters. Check remaining text separately.",
    );
  if (ocr)
    notes.push(
      "English OCR can misread words, numbers and addresses. Check against the original.",
    );
  return { kind, text: text.slice(0, limit), notes };
}
