// Deep Scan evaluation (Phase 19). Runs labeled cases through the full
// report model with complete, interrupted or no research and prints only
// aggregate counts and mismatched case IDs.
//   npm run evaluate:deepscan                         development cases
//   npm run evaluate:deepscan -- pilot/private/x.json  independently labeled cases
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import assert from "node:assert/strict";

const file = process.argv[2] || "pilot/deepscan-cases.json";
const { cases, note } = JSON.parse(await readFile(file, "utf8"));
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const load = (p) => vite.ssrLoadModule(p);
  const { scan } = await load("/src/domain/scan.ts");
  const { buildReport } = await load("/src/domain/report.ts");
  const { checkIds } = await load("/src/domain/research.ts");
  const { classifyListings } = await load("/src/domain/listings.ts");
  const { validateSummary } = await load("/src/domain/summary.ts");
  const level = {
    "High concern": "high",
    Caution: "caution",
    "No major warning signs detected": "clear",
    "Insufficient information": "unknown",
  };
  const warn = (l) => l === "high" || l === "caution";
  const at = new Date().toISOString();
  const totals = {
    cases: 0, matched: 0, falseReassurance: 0, falseAlarms: 0, missedWarnings: 0,
    sourceErrors: 0, duplicateListings: 0, unknownChecks: 0, applicableChecks: 0,
    unsupportedSummaries: 0, complete: 0, interrupted: 0, none: 0,
  };
  const byCategory = {};
  const mismatches = [];
  for (const c of cases) {
    assert(["high", "caution", "clear", "unknown"].includes(c.expected), c.id + " expected");
    assert(["complete", "interrupted", "none"].includes(c.research), c.id + " research");
    const s = scan(c.text, !!c.url);
    let research;
    if (c.research === "none") research = { state: "incomplete", reason: "not configured" };
    else if (c.research === "interrupted") research = { state: "incomplete", reason: "unavailable" };
    else {
      const checks = checkIds.map((id) => {
        const [status, urls = [], values] = (c.checks ?? {})[id] ?? ["no match"];
        return {
          id, status, summary: "Fixture.", checkedAt: at, values,
          sources: urls.map((u) => ({ title: "Fixture", url: u, publisher: new URL(u).hostname.replace(/^www\./, ""), checkedAt: at })),
        };
      });
      if (c.listings) {
        const names = [s.extractedSummary.Company[0]];
        const hits = c.listings.hits.map(([host, path, title, content]) => ({ host, url: "https://" + host + path, title, content }));
        const boards = [["Naukri", "naukri.com"], ["Shine", "shine.com"], ["Indeed", "indeed.com"]].map(([platform, host]) => ({ platform, host }));
        const r = classifyListings({ names, role: c.listings.role, city: c.listings.city }, hits, boards, []);
        const i = checks.findIndex((x) => x.id === "listings");
        checks[i] = { ...checks[i], status: r.status, summary: r.summary, values: r.values, groups: r.groups, boards: r.boards,
          sources: r.groups.flatMap((g) => g.copies.map((x) => ({ title: x.title, url: x.url, publisher: x.platform, checkedAt: at }))) };
      }
      research = { state: "complete", response: { requestId: "eval", provider: "fixture", mode: "live", complete: true, checks, usage: { calls: 0, perScanCap: 6, monthlyRemaining: null } } };
    }
    const r = buildReport(s, c.text, research);
    const actual = level[r.concern];
    const g = (byCategory[c.category] ??= { cases: 0, matched: 0, missed: 0, falseAlarms: 0 });
    totals.cases++;
    g.cases++;
    totals[c.research]++;
    if (actual === c.expected) {
      totals.matched++;
      g.matched++;
    } else mismatches.push(c.id + " expected " + c.expected + ", got " + actual);
    if (warn(c.expected) && !warn(actual)) totals.falseReassurance++;
    if (c.expected === "clear" && warn(actual)) {
      totals.falseAlarms++;
      g.falseAlarms++;
    }
    const rules = new Set(r.observations.filter((o) => o.kind === "concern" || o.kind === "conflict").map((o) => o.ruleId));
    // One address is one grouped contact finding, recorded as personal,
    // domain or impersonation depending on the posting context.
    const contact = r.observations.some((o) => o.section === "contact" && o.kind === "concern");
    const missed = (c.expectRules ?? []).filter((x) => !rules.has(x) && !((x === "personal" || x === "domain") && contact));
    if (missed.length) mismatches.push(c.id + " missed rules " + missed.join(","));
    totals.missedWarnings += missed.length;
    g.missed += missed.length;
    totals.sourceErrors += r.observations.filter(
      (o) => o.sourceType === "public research" && (o.kind === "support" || o.kind === "conflict") &&
        (!o.sources.length || o.sources.some((x) => !x.url.startsWith("https://"))),
    ).length;
    if (c.listings?.expectGroups !== undefined) {
      const groups = r.research.items.find((i) => i.id === "listings").groups.length;
      if (groups > c.listings.expectGroups) {
        totals.duplicateListings++;
        mismatches.push(c.id + " listing groups " + groups);
      }
    }
    totals.unknownChecks += r.coverage.applicable - r.coverage.completed;
    totals.applicableChecks += r.coverage.applicable;
    if (!validateSummary(r.summary.sentences, { ...r, unconfirmed: [] }).ok) {
      totals.unsupportedSummaries++;
      mismatches.push(c.id + " summary failed validation");
    }
  }
  console.log(process.argv[2] ? "Local labeled Deep Scan cases" : "Synthetic development cases only. " + (note ?? ""));
  console.table(byCategory);
  console.table({
    "Matched decisions": totals.matched + "/" + totals.cases,
    "False reassurance": totals.falseReassurance,
    "False alarms": totals.falseAlarms,
    "Missed expected warnings": totals.missedWarnings,
    "Source errors": totals.sourceErrors,
    "Duplicate listings": totals.duplicateListings,
    "Unknown / applicable checks": totals.unknownChecks + "/" + totals.applicableChecks,
    "Unsupported summary claims": totals.unsupportedSummaries,
    "Research complete / interrupted / none": totals.complete + " / " + totals.interrupted + " / " + totals.none,
    "User comprehension": "Not measurable here. Requires the pilot protocol.",
  });
  for (const m of mismatches) console.log("Mismatch · " + m);
  if (mismatches.length) process.exitCode = 1;
} finally {
  await vite.close();
}
