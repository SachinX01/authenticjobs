import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import assert from "node:assert/strict";
const cases = JSON.parse(
  await readFile(process.argv[2] || "pilot/scenarios.json", "utf8"),
);
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { scan } = await vite.ssrLoadModule("/src/domain/scan.ts");
  const { attach } = await vite.ssrLoadModule("/src/domain/tracker.ts");
  const levels = {
    "No major warning signs detected": "clear",
    "High concern": "high",
    Caution: "caution",
    "Insufficient information": "unknown",
  };
  const groups = new Map();
  assert(cases.length);
  for (const [i, [category, expected, input]] of cases.entries()) {
    assert(
      Object.values(levels).includes(expected) &&
        /^[a-z-]{1,25}$/.test(category),
    );
    const g = groups.get(category) ?? {
      total: 0,
      exact: 0,
      warnings: 0,
      misses: 0,
      clear: 0,
      falseWarnings: 0,
      unknown: 0,
      incomplete: 0,
      unknownChecks: 0,
      applicable: 0,
    };
    groups.set(category, g);
    let job;
    for (const text of Array.isArray(input) ? input : [input]) {
      const r = scan(text);
      job = attach(job, "Case", "", "applied", r, []);
      g.unknownChecks += r.applicableChecks - r.completedChecks;
      g.applicable += r.applicableChecks;
    }
    assert(job);
    const actual = levels[job.currentConcern];
    const expectedWarning = ["high", "caution"].includes(expected),
      warning = ["high", "caution"].includes(actual);
    g.total++;
    g.exact += Number(expected === actual);
    g.clear += Number(expected === "clear");
    g.warnings += Number(expectedWarning);
    g.misses += Number(expectedWarning && !warning);
    g.falseWarnings += Number(expected === "clear" && warning);
    g.unknown += Number(expected === "unknown");
    g.incomplete += Number(actual === "unknown");
    if (actual !== expected) console.log("Case", i + 1, expected, actual);
  }
  console.log(
    process.argv[2] ? "Local labeled cases" : "Synthetic scenarios only",
  );
  console.table(Object.fromEntries(groups));
} finally {
  await vite.close();
}
