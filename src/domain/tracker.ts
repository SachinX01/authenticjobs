import { combinable, corroborated } from "./policy";
import { decide } from "./decision";
import type {
  Opportunity,
  Stage,
  ScanResult,
  TimelineEntry,
  VerificationTask,
  Level,
  DeepScanSummary,
} from "./types";
// A saved scan older than this should be re-run before relying on it.
export const staleDays = 7;
export function lastScan(job: Opportunity) {
  return [...job.entries].reverse().find((e) => e.scanId);
}
export function stale(job: Opportunity, now = Date.now()) {
  const last = lastScan(job);
  return !!last && now - Date.parse(last.createdAt) > staleDays * 86400000;
}
import rules from "../data/rules.json";
export const stages: Stage[] = [
  "discovered",
  "applied",
  "interview",
  "offer",
  "onboarding",
  "closed",
];
export const rule = (id: string) => rules.rules[id as keyof typeof rules.rules];
export const severe = (id: string) =>
  id === "fee" || id === "secret" || id === "task";
export function clean(s: string) {
  return s
    .replace(
      /https?:\S+|\S+@\S+|\b(?:otp|pin|cvv|password|aadhaar|pan)\b\s*[:=]?\s*\S+|(?:\d[ -]?){4,}|[<>\p{Cc}]/giu,
      "[removed]",
    )
    .trim()
    .slice(0, 90);
}
export function openRules(job: Opportunity) {
  const ids = new Set<string>();
  for (const e of job.entries) {
    for (const id of e.findingsSummary) ids.add(id);
    if (e.resolved) ids.delete(e.resolved);
  }
  return [...ids].sort((a, b) => Number(severe(b)) - Number(severe(a)));
}
export function append(job: Opportunity, event: Partial<TimelineEntry>) {
  const now = new Date().toISOString();
  const entry: TimelineEntry = {
    id: crypto.randomUUID(),
    createdAt: now,
    stage: job.stage,
    findingsSummary: [],
    verificationTasks: [],
    ...event,
  };
  const next = { ...job, updatedAt: now, entries: [...job.entries, entry] };
  const pending = openRules(next);
  const last = [...next.entries]
    .reverse()
    .find((e) => e.scanConcern)?.scanConcern;
  // Corroboration applies within one entry, never across unrelated scans.
  const lastResolution = next.entries.reduce(
    (last, e, i) =>
      e.resolved && combinable.includes(e.resolved)
        ? i
        : last,
    -1,
  );
  const combined = next.entries
    .slice(lastResolution + 1)
    .some((e) => corroborated(e.findingsSummary));
  // Same decision policy as the scanner and the Deep Scan report.
  const level: Level = decide({
    severities: pending.map((id) => (severe(id) ? "high" : "moderate")),
    ruleIds: combined ? ["domain", "documents", "pressure"] : [],
    conflicts: 0,
    sufficient: last === "No major warning signs detected",
  });
  entry.concern = level;
  return { ...next, currentConcern: level };
}
export function attach(
  job: Opportunity | undefined,
  title: string,
  company: string,
  stage: Stage,
  r: ScanResult,
  tasks: VerificationTask[],
  deepScan?: DeepScanSummary,
) {
  const current: Opportunity = job
    ? { ...job, stage }
    : {
        id: crypto.randomUUID(),
        title: clean(title),
        employerName: clean(company),
        stage,
        createdAt: new Date().toISOString(),
        updatedAt: "",
        currentConcern: "Insufficient information",
        entries: [],
      };
  if (!current.title) throw Error("Enter a short job title.");
  if (current.entries.some((e) => e.scanId === r.id))
    throw Error("This scan is already saved to that job.");
  const pending = openRules(current);
  const ids = r.findings.map((f) => f.ruleId);
  return append(current, {
    scanId: r.id,
    scanConcern: r.concernLevel,
    rulesVersion: r.rulesVersion,
    event: r.inputType + " scan",
    findingsSummary: ids,
    repeated: ids.filter((id) => pending.includes(id)),
    verificationTasks: tasks,
    deepScan,
  });
}
export function verify(
  job: Opportunity,
  id: string,
  status: string,
  source: string,
  reason: string,
) {
  if (
    ![source, reason].every(
      (s) => clean(s).replaceAll("[removed]", "").trim().length >= 3,
    )
  )
    throw Error("Provide the source and a redacted evidence note.");
  if (!["Reviewed", "Resolved with evidence", "Overridden"].includes(status))
    throw Error("Choose a verification outcome.");
  if (severe(id) && status === "Overridden")
    throw Error("Severe findings cannot be overridden.");
  return append(job, {
    event: "Verification",
    resolved: id && status !== "Reviewed" ? id : undefined,
    verificationTasks: [
      {
        id: crypto.randomUUID(),
        action: id ? rule(id)[0] : "Check employer and vacancy",
        status,
        sourceType: "user-reported verification",
        sourceRef: clean(source),
        note: clean(reason),
        reviewedAt: new Date().toISOString(),
      },
    ],
  });
}
