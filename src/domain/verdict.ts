import type { DeepScanReport } from "./report";
import { looksPrivate } from "./research.ts";
import catalog from "../data/rules.json" with { type: "json" };

// Check reviewed fields again because manual corrections can contain private data.
export function shareField(raw = "") {
  const value = raw.trim();
  if (
    looksPrivate(value) ||
    /(?:\d[ -]*){4}|\b[A-Z]{5}\d{4}[A-Z]\b|\b(?:upi|phone|whatsapp|mobile|email)\b/i.test(
      value,
    ) ||
    !/^[\p{L}\p{M}\d &'’()+#.,/-]+$/u.test(value)
  )
    return "";
  return value.length > 48 ? value.slice(0, 47).trimEnd() + "…" : value;
}

export function hiringLabel(r: DeepScanReport) {
  const employer = shareField(r.scan.extractedSummary.Company?.[0]);
  const role = shareField(r.details.role);
  const city = shareField(r.details.city);
  const job =
    role && employer
      ? role + " at " + employer
      : role ||
        (employer && "Hiring at " + employer) ||
        "Job details unavailable";
  return city ? job + " · " + city : job;
}

export function verdictText(r: DeepScanReport) {
  const rules = [
    ...new Set(
      Object.values(r.groups)
        .flat()
        .filter((o) => o.origin !== "simulated" && o.ruleId)
        .map((o) => o.ruleId as keyof typeof catalog.rules),
    ),
  ];
  const labels = rules.slice(0, 3).map((id) => catalog.rules[id][0]);
  const action = rules.includes("secret")
    ? "Never share an OTP, PIN or password."
    : rules.includes("fee") || rules.includes("task")
      ? "Pause payment. Verify through the employer’s careers page."
      : rules.includes("documents")
        ? "Pause before sending ID or bank details. Verify with official HR."
        : "Check the vacancy on the employer’s own careers page.";
  const date = new Date(r.scan.analyzedAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const research =
    r.research.mode === "simulated"
      ? "Simulated research excluded"
      : r.research.state === "pending"
        ? "Research pending"
        : r.incomplete
          ? "Research incomplete"
          : "Research complete";
  return [
    "AuthenticateJobs · " + date,
    hiringLabel(r),
    r.concern,
    ...(labels.length ? [labels.join(" · ")] : []),
    r.coverage.completed +
      "/" +
      r.coverage.applicable +
      " checks · " +
      research,
    "",
    action,
    "Recruiter authority unconfirmed.",
  ].join("\n");
}

export function evidenceRecord(r: DeepScanReport, original?: string) {
  return {
    app: "AuthenticateJobs",
    scanId: r.id,
    analyzedAt: r.scan.analyzedAt,
    exportedAt: new Date().toISOString(),
    inputType: r.scan.inputType,
    rulesVersion: r.scan.rulesVersion,
    policyVersion: r.policyVersion,
    verdict: r.concern,
    card: verdictText(r),
    evidenceQuality: r.evidence.label,
    coverage: r.coverage,
    checks: r.checks,
    research: {
      state: r.research.state,
      mode: r.research.mode,
      reason: r.research.reason,
    },
    findings: r.observations
      .filter((o) => o.ruleId && o.origin !== "simulated")
      .map((o) => ({
        rule: o.ruleId,
        category: catalog.rules[o.ruleId as keyof typeof catalog.rules][0],
        severity: o.severity,
        origin: o.origin,
        source: o.sourceType,
        observedAt: o.date,
      })),
    notice:
      "Screening record only. Keep original messages and receipts separately. No complaint has been filed.",
    ...(original !== undefined && {
      scannedText: original,
      matches: r.scan.findings.map(
        ({ ruleId, start, end, evidenceExcerpt }) => ({
          ruleId,
          start,
          end,
          evidenceExcerpt,
        }),
      ),
    }),
  };
}
