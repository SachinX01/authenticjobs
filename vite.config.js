import { copyFileSync, mkdirSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
// Keep the model, worker and embedded WASM on the application's origin.
mkdirSync("public/ocr", { recursive: true });
for (const source of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  copyFileSync(
    "node_modules/" + source,
    "public/ocr/" + source.split("/").pop(),
  );
}
// In research mode, forward same-origin /api calls to the local research
// server (npm run research:server). Production builds stay static.
const api = {
  "/api": {
    target: "http://127.0.0.1:" + (process.env.RESEARCH_PORT || 8787),
    changeOrigin: false,
  },
};
export default defineConfig(({ mode }) => {
  // `--mode research` enables the Deep Scan research endpoint in the client.
  // Default builds leave it unset and report public research as unavailable.
  if (mode === "research") {
    process.env.VITE_RESEARCH_URL ??= "/api/research";
    // Name the destination shown in the consent preview. Only the provider
    // name is read here. Keys are never exposed to the client bundle.
    const provider =
      process.env.RESEARCH_PROVIDER ??
      loadEnv(mode, process.cwd(), "RESEARCH_PROVIDER").RESEARCH_PROVIDER;
    process.env.VITE_RESEARCH_DESTINATIONS ??=
      provider === "tavily"
        ? "AuthenticateJobs research server|Tavily Search API (search text only: employer, role, city, vacancy ID, recruiter name)"
        : "AuthenticateJobs research service (simulated fixtures, no external providers)";
  }
  return { server: { proxy: api }, preview: { proxy: api } };
});
