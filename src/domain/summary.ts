// Evidence-based summary (Phase 16). The local summary is built from
// structured observations and cites their IDs. Any future AI summary must
// pass the same validator or the local summary is used instead.
import type { Level } from "./types";

export type SentenceKind = "verdict" | "support" | "concern" | "question" | "action";
export interface Sentence {
  kind: SentenceKind;
  text: string;
  cites: string[];
}
export interface SummaryInput {
  concern: Level;
  strongest: string;
  nextAction: string;
  observations: { id: string; kind: string; claim: string; origin: string; severity?: string }[];
  unconfirmed: string[];
}

const first = (s: string) => {
  const m = s.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : s).replace(/[.!?]$/, "").trim();
};
const join = (parts: string[]) => parts.join("; ");

export function localSummary(r: SummaryInput): Sentence[] {
  const usable = r.observations.filter((o) => o.origin !== "simulated");
  const concerns = usable.filter((o) => o.kind === "concern" || o.kind === "conflict").slice(0, 3);
  const support = usable.filter((o) => o.kind === "support").slice(0, 3);
  const out: Sentence[] = [
    { kind: "verdict", text: r.concern + ". " + first(r.strongest) + ".", cites: concerns[0] ? [concerns[0].id] : [] },
  ];
  if (support.length)
    out.push({ kind: "support", text: "Supporting: " + join(support.map((o) => first(o.claim))) + ".", cites: support.map((o) => o.id) });
  if (concerns.length)
    out.push({ kind: "concern", text: "Concerns: " + join(concerns.map((o) => first(o.claim))) + ".", cites: concerns.map((o) => o.id) });
  out.push({
    kind: "question",
    text: "Still unconfirmed: " + (r.unconfirmed.length ? r.unconfirmed.join(", ") : "recruiter authority") + ".",
    cites: [],
  });
  out.push({ kind: "action", text: "Next: " + first(r.nextAction) + ".", cites: [] });
  return out;
}

const forbidden =
  /\b(?:confirmed (?:impersonation|scam|fraud)|(?:impersonation|scam|fraud) (?:is |was |has been )?confirmed|definitely (?:a )?(?:scam|fraud|genuine|legitimate)|guaranteed|100% (?:safe|scam|genuine)|(?:is|are) (?:safe|genuine|legitimate)\b)/i;
const noEvidence = /\bno (?:evidence|sign|indication)s? of (?:impersonation|fraud|a scam)\b/i;
const asserts = /\b(?:impersonat\w*|fraudulent|is a scam)\b/i;

// Rejects invented citations, uncited external claims, changed severity,
// conclusions the evidence cannot support and contradictory statements.
export function validateSummary(sentences: Sentence[], r: SummaryInput) {
  const errors: string[] = [];
  const ids = new Set(r.observations.map((o) => o.id));
  if (!sentences.length || sentences.length > 8) errors.push("Expected 1–8 sentences.");
  const verdict = sentences.find((s) => s.kind === "verdict");
  if (!verdict || !verdict.text.startsWith(r.concern)) errors.push("The verdict must state the report’s concern level unchanged.");
  for (const s of sentences) {
    if (s.text.length > 600) errors.push("Sentence too long.");
    for (const c of s.cites) if (!ids.has(c)) errors.push("Invented citation: " + c);
    if ((s.kind === "support" || s.kind === "concern") && !s.cites.length) errors.push("Uncited claim: " + s.text.slice(0, 60));
    if (forbidden.test(s.text)) errors.push("Unsupported conclusion: " + s.text.slice(0, 60));
  }
  const text = sentences.map((s) => s.text).join(" ");
  const claimsNone = noEvidence.test(text);
  const claimsSome = sentences.some((s) => asserts.test(s.text.replace(noEvidence, "")));
  if (claimsNone && claimsSome) errors.push("Contradictory statements about impersonation or fraud.");
  if (claimsNone && r.observations.some((o) => o.kind === "concern" && /contact|impersonat/i.test(o.id + o.claim)))
    errors.push("Claims no evidence while contact concerns exist.");
  return { ok: !errors.length, errors };
}

// Accepts an AI summary only if it is well formed and passes validation.
// AI summaries are not enabled in this build; the local summary is used.
export function chooseSummary(r: SummaryInput, candidate?: unknown): { sentences: Sentence[]; source: "local" | "ai" } {
  const local = localSummary(r);
  if (!Array.isArray(candidate)) return { sentences: local, source: "local" };
  const sentences = candidate.flatMap((s: Partial<Sentence>) =>
    s && typeof s.text === "string" && Array.isArray(s.cites) &&
    ["verdict", "support", "concern", "question", "action"].includes(s.kind as string)
      ? [{ kind: s.kind as SentenceKind, text: s.text, cites: s.cites.filter((c): c is string => typeof c === "string") }]
      : [],
  );
  return sentences.length === candidate.length && validateSummary(sentences, r).ok
    ? { sentences, source: "ai" }
    : { sentences: local, source: "local" };
}
