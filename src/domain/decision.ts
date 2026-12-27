// Decision policy (Phase 17). One versioned function sets the concern level
// for the scanner, the Deep Scan report and tracker timeline entries.
import { corroborated } from "./policy.ts";
import type { Level } from "./types";

export const policyVersion = "2.0";
export type Severity = "critical" | "high" | "moderate" | "low";

export interface PolicyInput {
  // One severity per underlying observation, after deduplication.
  severities: Severity[];
  // Rule IDs present, for corroborated combinations.
  ruleIds: string[];
  // Conflicting live sources. Simulated results are never counted.
  conflicts: number;
  // Enough recruitment context to report "No major warning signs detected".
  sufficient: boolean;
}

// Precedence: a credential request, upfront fee or corroborated combination
// is High concern even when the employer looks genuine or checks are missing.
// Positive company evidence never lowers a level.
export function decide(i: PolicyInput): Level {
  if (corroborated(i.ruleIds) || i.severities.some((s) => s === "critical" || s === "high"))
    return "High concern";
  if (i.severities.some((s) => s === "moderate") || i.conflicts > 0) return "Caution";
  return i.sufficient ? "No major warning signs detected" : "Insufficient information";
}

export interface QualitySource {
  publisher: string;
  // Employer's own site or the curated directory.
  official: boolean;
  checkedAt?: string;
}
export interface Dimension {
  name: "Authority" | "Relevance" | "Freshness" | "Independence" | "Agreement";
  ok: boolean;
  text: string;
}
export type QualityLabel = "Limited" | "Moderate" | "Good";

// Evidence quality describes the sources about the employer and vacancy.
// It is reported separately from the concern level and is never a score.
export function evidenceQuality(i: {
  live: boolean;
  simulated: boolean;
  sources: QualitySource[];
  curated: boolean;
  ambiguous: boolean;
  expired: number;
  conflicts: number;
  complete: boolean;
}): { label: QualityLabel; dimensions: Dimension[]; reasons: string[] } {
  const publishers = new Set(i.sources.map((s) => s.publisher.toLowerCase()));
  const official = i.curated || i.sources.some((s) => s.official);
  const dated = i.sources.map((s) => s.checkedAt ?? "").filter(Boolean).sort();
  const dimensions: Dimension[] = [
    {
      name: "Authority",
      ok: official,
      text: official
        ? i.curated
          ? "Curated directory entry reviewed against the employer’s own pages."
          : "Includes the employer’s own website."
        : i.live
          ? "Third-party sources only."
          : "No live sources.",
    },
    {
      name: "Relevance",
      ok: !i.ambiguous && (i.live || i.curated),
      text: i.ambiguous
        ? "The employer name matches more than one organisation."
        : i.live || i.curated
          ? "Sources name this employer."
          : "Not assessed without research.",
    },
    {
      name: "Freshness",
      ok: !i.expired && (i.live || i.curated),
      text: i.expired
        ? i.expired + " fact(s) are past their 7-day expiry."
        : dated.length
          ? "Checked " + dated[0].slice(0, 10) + "."
          : i.curated
            ? "Directory reviewed on its listed date."
            : "No dated sources.",
    },
    {
      name: "Independence",
      ok: publishers.size >= 2,
      text: publishers.size + " independent publisher" + (publishers.size === 1 ? "" : "s") + ".",
    },
    {
      name: "Agreement",
      ok: !i.conflicts,
      text: i.conflicts ? i.conflicts + " conflict(s) between sources." : "No conflicts found.",
    },
  ];
  const label: QualityLabel =
    i.live && dimensions.every((d) => d.ok) && i.complete
      ? "Good"
      : i.live && !i.ambiguous && publishers.size >= 1
        ? "Moderate"
        : "Limited";
  const reasons = [
    ...(i.simulated ? ["Research results are simulated fixtures and carry no weight."] : []),
    ...(!i.live && !i.simulated ? ["Only local checks of the submitted text and the curated directory."] : []),
    ...(!i.complete ? ["Some public research checks are missing."] : []),
    ...dimensions.filter((d) => !d.ok && (i.live || d.name === "Authority")).map((d) => d.name + ": " + d.text),
    "Recruiter authority cannot be confirmed automatically.",
  ];
  return { label, dimensions, reasons: [...new Set(reasons)] };
}
