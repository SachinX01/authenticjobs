import { it, expect } from "vitest";
import { assemble, identify, bounds } from "../src/domain/files";
import { limit } from "../src/domain/scan";
it("checks content and reported format together", async () => {
  await expect(
    identify(new File(["%PDF-1.7"], "photo.png", { type: "image/png" })),
  ).rejects.toThrow("mismatched");
  await expect(
    identify(new File(["RIFF1234WAVE"], "audio.webp")),
  ).rejects.toThrow("Unsupported");
  await expect(identify(new File(["RIFF1234WEBP"], "shot.webp"))).resolves.toBe(
    "image",
  );
});
it("handles exact byte limit", async () => {
  const data = new Uint8Array(bounds.bytes);
  data.set([37, 80, 68, 70, 45]);
  await expect(identify(new File([data], "doc.pdf"))).resolves.toBe("pdf");
  await expect(identify(new File([data, "x"], "doc.pdf"))).rejects.toThrow(
    "exceeds",
  );
});
it("explains omitted pages, empty pages and truncation", () => {
  const doc = assemble("pdf", ["x".repeat(limit + 1), ""], 3, true);
  expect(doc.text.length).toBe(limit);
  expect(doc.notes.join(" ")).toMatch(/omitted.*pages 2.*truncated.*OCR/);
});
it("rejects blank results", () =>
  expect(() => assemble("image", ["  "], 1, true)).toThrow("No readable text"));
