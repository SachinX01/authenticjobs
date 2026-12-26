// Deep Scan report model. Every section of the report reads from one list of
// observations with stable IDs, so a fact appears once and is referenced
// from the overview, details and recommendations.
import { directory, names } from "../services/directory";
import {
  checkIds,
  checkLabel,
  checkState,
  looksPrivate,
  type ResearchCheck,
  type ResearchCheckId,
  type ResearchMode,
  type ResearchSource,
} from "./research";
import type { ResearchState, IncompleteReason } from "../services/research";
import type { Level, ScanResult, Source, Status } from "./types";

export type Severity = "critical" | "high" | "moderate" | "low";
export type Kind = "concern" | "support" | "conflict" | "unknown" | "info";
export type Origin = "local" | ResearchMode;
export interface Observation {
  id: string;
  section: "message" | "employer" | "vacancy" | "contact";
  claim: string;
  kind: Kind;
  status: string;
  sourceType: Source | "public research";
  origin: Origin;
  excerpt?: string;
  sources: ResearchSource[];
  date?: string;
  severity?: Severity;
  limitation?: string;
  nextAction?: string;
  policyUrl?: string;
}
export interface Comparison {
  id: "location" | "workMode" | "contact" | "salary" | "experience";
  label: string;
  advertised: string;
  sourced: string;
  result: string;
  tone: Tone;
  simulated: boolean;
  note: string;
}
export type Tone = "good" | "warn" | "bad" | "unknown";
export interface Answer {
  question: string;
  answer: string;
  tone: Tone;
  refs: string[];
}
export interface Details {
  role: string;
  city: string;
  vacancyId: string;
  workMode: string;
  experience: string;
  salary: string;
}
export interface ResearchItem {
  id: ResearchCheckId;
  label: string;
  status: ResearchCheck["status"] | "pending";
  summary: string;
  sources: ResearchSource[];
  values: string[];
  origin?: ResearchMode;
  checkedAt?: string;
}
export interface DeepScanReport {
  id: string;
  scan: ScanResult;
  concern: Level;
  strongest: string;
  nextAction: string;
  coverage: { completed: number; applicable: number };
  evidence: { label: "Limited" | "Moderate" | "Good"; reasons: string[] };
  research: {
    state: ResearchState["state"];
    reason?: IncompleteReason;
    mode?: ResearchMode;
    items: ResearchItem[];
    missing: string[];
  };
  incomplete: boolean;
  urgent: Observation[];
  questions: Answer[];
  comparisons: Comparison[];
  observations: Observation[];
  groups: Record<Severity, Observation[]>;
  checks: { label: string; status: string }[];
  details: Details;
  employer?: (typeof directory)[number];
}

const cities = [
  "Mumbai", "Navi Mumbai", "Thane", "Pune", "Bengaluru", "Bangalore", "Hyderabad",
  "Chennai", "Kolkata", "New Delhi", "Delhi", "Gurugram", "Gurgaon", "Noida",
  "Ahmedabad", "Jaipur", "Kochi", "Chandigarh", "Indore", "Lucknow", "Coimbatore",
  "Nagpur", "Thiruvananthapuram", "Bhubaneswar", "Mysuru", "Visakhapatnam",
  "Vadodara", "Surat", "Bhopal", "Patna", "Goa",
];
const canonicalCity = (c: string) =>
  ({ bangalore: "Bengaluru", gurgaon: "Gurugram", delhi: "New Delhi" })[
    c.toLowerCase() as "bangalore"
  ] ?? c;
const clip = (s: string, n = 60) => s.replace(/\s+/g, " ").trim().slice(0, n);
const safe = (s: string) => (s && !looksPrivate(s) ? s : "");

export function extractDetails(text: string, salary: string[] = []): Details {
  const role =
    text.match(/\b(?:role|position|job title|designation|post)\s*[:=-]\s*([^\n,.;]{2,60})/i)?.[1] ??
    text.match(/\bfor (?:the|a|an) ([A-Z][\w&/+ -]{2,50}?) (?:role|position)\b/)?.[1] ??
    text.match(/\b(?:hiring|opening for)\s+(?:a |an )?([A-Z][\w&/+-]*(?: [A-Z][\w&/+-]*){0,4})/)?.[1] ??
    "";
  const labelled = text.match(
    /\b(?:location|city|based in|office in|located in|work location)\s*[:=-]?\s*([A-Z][\p{L} .-]{1,40})/u,
  )?.[1];
  const city =
    cities.find((c) => labelled && new RegExp("\\b" + c + "\\b", "i").test(labelled)) ??
    cities.find((c) => new RegExp("\\b" + c + "\\b", "i").test(text)) ??
    "";
  const vacancyId =
    text.match(
      /\b(?:job|vacancy|requisition|req|reference|ref)\.?\s*(?:id|no\.?|number|code|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-_/]{2,29})/i,
    )?.[1] ?? "";
  const workMode = /\b(?:remote|work from home|wfh)\b/i.test(text)
    ? "Remote"
    : /\bhybrid\b/i.test(text)
      ? "Hybrid"
      : /\b(?:on-?site|on site|work from office|wfo|in-office)\b/i.test(text)
        ? "On-site"
        : "";
  const range = text.match(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:years?|yrs?)\b/i);
  const plus = text.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience\b/i);
  const experience = range
    ? range[1] + "–" + range[2] + " years"
    : plus
      ? plus[1] + "+ years"
      : /\bfreshers?\b/i.test(text)
        ? "Freshers"
        : "";
  return {
    role: safe(clip(role)),
    city: canonicalCity(city),
    vacancyId: /^\d{10,12}$/.test(vacancyId) ? "" : vacancyId,
    workMode,
    experience,
    salary: clip(salary[0] ?? "", 80),
  };
}

export function mask(value: string) {
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return user.slice(0, 2) + "•••@" + domain;
  }
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10
    ? "+91 " + digits.slice(-10, -8) + "••••••" + digits.slice(-2)
    : "•••";
}

const order: Severity[] = ["critical", "high", "moderate", "low"];
const personalDomains = /^(gmail|outlook|yahoo|hotmail|rediffmail|proton)\.(com|me|in)$/;
const researchStatusText: Record<ResearchItem["status"], string> = {
  matched: "Matched",
  conflicting: "Conflicting",
  "no match": "No match in checked sources",
  unavailable: "Unavailable",
  expired: "Expired",
  "not checked": "Not checked",
  "not applicable": "Not applicable",
  pending: "Checking…",
};
export const statusText = (s: ResearchItem["status"]) => researchStatusText[s];

export function buildReport(
  scan: ScanResult,
  text: string,
  research: ResearchState,
): DeepScanReport {
  const fields = scan.extractedSummary;
  const details = extractDetails(text, fields.Salary);
  const company = fields.Company?.[0]?.trim().toLowerCase() ?? "";
  const employer = directory.find((e) =>
    names(e).some((n) => n.toLowerCase() === company),
  );
  const response = research.state === "pending" ? undefined : research.response;
  const mode = response?.mode;
  const items: ResearchItem[] = checkIds.map((id) => {
    const c = response?.checks.find((x) => x.id === id);
    return {
      id,
      label: checkLabel(id),
      status: c?.status ?? (research.state === "pending" ? "pending" : "not checked"),
      summary: c?.summary ?? (research.state === "pending" ? "" : "Not checked."),
      // Simulated links are fixtures on reserved domains and never become links.
      sources: c?.sources ?? [],
      values: c?.values ?? [],
      origin: c ? mode : undefined,
      checkedAt: c?.checkedAt,
    };
  });
  const item = (id: ResearchCheckId) => items.find((i) => i.id === id)!;

  // Local findings. One address that is both personal and off-domain is one
  // contact observation, not two.
  const observations: Observation[] = [];
  const contactGroups = new Map<string, Observation>();
  for (const f of scan.findings) {
    const severity: Severity = f.severity;
    if (f.ruleId === "personal" || f.ruleId === "domain") {
      const key = "contact:" + f.evidenceExcerpt.toLowerCase();
      const existing = contactGroups.get(key);
      if (existing) {
        existing.claim += " " + f.explanation;
        existing.policyUrl ??= f.sourceRef;
        if (order.indexOf(severity) < order.indexOf(existing.severity!))
          existing.severity = severity;
        continue;
      }
      const o: Observation = {
        id: key,
        section: "contact",
        claim: f.explanation,
        kind: "concern",
        status: "Concern",
        sourceType: f.sourceType,
        origin: "local",
        excerpt: f.evidenceExcerpt.includes("@") ? mask(f.evidenceExcerpt) : f.evidenceExcerpt,
        sources: [],
        date: f.createdAt,
        severity,
        limitation: "A contact address alone cannot prove or disprove impersonation.",
        nextAction: f.recommendedAction,
        policyUrl: f.sourceRef,
      };
      contactGroups.set(key, o);
      observations.push(o);
      continue;
    }
    observations.push({
      id: "rule:" + f.ruleId,
      section: "message",
      claim: f.category + ". " + f.explanation,
      kind: "concern",
      status: "Concern",
      sourceType: f.sourceType,
      origin: "local",
      excerpt: f.evidenceExcerpt.slice(0, 160),
      sources: [],
      date: f.createdAt,
      severity,
      nextAction: f.recommendedAction,
      policyUrl: f.sourceRef,
    });
  }
  if (employer)
    observations.push({
      id: "directory:" + employer.id,
      section: "employer",
      claim: employer.name + " is in the curated employer directory. " + (employer.recruitmentPolicy ?? ""),
      kind: "support",
      status: "Listed",
      sourceType: "curated official source",
      origin: "local",
      sources: [],
      date: employer.lastReviewedAt,
      limitation: "A listed company does not confirm the recruiter or the vacancy.",
    });
  if (employer && scan.checks["Domain warning"] === "no issue observed" && fields.Email?.length)
    observations.push({
      id: "contact:domain-match",
      section: "contact",
      claim: "Submitted email domain matches a published hiring domain for " + employer.name + ".",
      kind: "support",
      status: "Matched",
      sourceType: "curated official source",
      origin: "local",
      sources: [],
      date: employer.lastReviewedAt,
      limitation: "A matching domain does not confirm the sender or recruiter authority.",
    });
  for (const i of items) {
    if (i.status === "pending") continue;
    const kind: Kind =
      i.status === "matched"
        ? i.id === "alerts"
          ? "info"
          : "support"
        : i.status === "conflicting"
          ? "conflict"
          : i.status === "no match" && (i.id === "alerts" || i.id === "press")
            ? "info"
            : "unknown";
    observations.push({
      id: "research:" + i.id,
      section: i.id === "listings" ? "vacancy" : i.id === "contact" ? "contact" : "employer",
      claim: i.label + ". " + i.summary,
      kind,
      status: statusText(i.status),
      sourceType: "public research",
      origin: i.origin ?? "local",
      sources: i.sources,
      date: i.checkedAt,
      limitation:
        i.origin !== "simulated" && i.status === "no match"
            ? "Absence from checked sources is not evidence of fraud or safety."
            : undefined,
    });
  }

  // Coverage: local checks plus research checks. Only live, completed
  // lookups count. Unknowns stay in the denominator.
  const checks: Record<string, Status> = { ...scan.checks };
  for (const i of items)
    checks[i.label] =
      i.status === "pending" ? "unknown" : checkState(i.status, i.origin);
  const statuses = Object.values(checks);
  const coverage = {
    completed: statuses.filter((s) => s === "concern" || s === "no issue observed").length,
    applicable: statuses.filter((s) => s !== "not applicable").length,
  };

  const reason = research.state === "incomplete" ? research.reason : undefined;
  const missing = items
    .filter((i) => ["unavailable", "expired", "not checked", "pending"].includes(i.status))
    .map((i) => i.label);
  const incomplete = research.state !== "complete";

  const concerns = observations
    .filter((o) => o.kind === "concern")
    .sort((a, b) => order.indexOf(a.severity!) - order.indexOf(b.severity!));
  const conflicts = observations.filter((o) => o.kind === "conflict");
  const urgent = concerns.filter((o) => o.severity === "critical" || o.severity === "high");
  const groups = Object.fromEntries(
    order.map((s) => [s, concerns.filter((o) => o.severity === s)]),
  ) as Record<Severity, Observation[]>;

  const live = items.filter((i) => i.origin === "live");
  const publishers = new Set(
    live
      .filter((i) => i.status === "matched")
      .flatMap((i) => i.sources.map((s) => s.publisher || s.url)),
  );
  const evidenceReasons: string[] = [];
  if (!live.length)
    evidenceReasons.push(
      mode === "simulated"
        ? "Research results are simulated fixtures and carry no weight."
        : "Only local checks of the submitted text and the curated directory.",
    );
  if (incomplete) evidenceReasons.push("Some public research checks are missing.");
  if (conflicts.length) evidenceReasons.push("Sources disagree on at least one fact.");
  if (live.length && publishers.size < 2)
    evidenceReasons.push("Fewer than two independent publishers agree.");
  evidenceReasons.push("Recruiter authority cannot be confirmed automatically.");
  const evidence = {
    label: (live.length && publishers.size >= 2 && !conflicts.length && !incomplete
      ? "Good"
      : live.length && publishers.size >= 1
        ? "Moderate"
        : "Limited") as DeepScanReport["evidence"]["label"],
    reasons: evidenceReasons,
  };

  const top = concerns[0];
  const strongest = top
    ? top.claim + (top.excerpt ? " Evidence: “" + top.excerpt.slice(0, 90) + "”" : "")
    : conflicts[0]
      ? conflicts[0].claim
      : scan.concernLevel === "No major warning signs detected"
        ? "No material warning in " + coverage.completed + " completed checks."
        : "Too little information for a meaningful assessment.";
  const careersKnown =
    !!employer?.careersUrl || (item("careers").status === "matched" && item("careers").origin === "live");
  const nextAction =
    top && (top.severity === "critical" || top.severity === "high")
      ? top.nextAction!
      : conflicts.some((o) => o.section === "contact")
        ? "Contact the employer through its official website before replying."
        : top?.nextAction
          ? top.nextAction
          : careersKnown
            ? "Open the employer’s official careers page and confirm the vacancy before sharing documents."
            : "Find the employer’s official careers page independently and confirm the vacancy before sharing documents.";

  // The five report questions, each answered independently.
  const presence = (() => {
    const found = (["website", "profiles"] as const).map(item).filter((i) => i.status === "matched");
    if (found.some((i) => i.origin === "live"))
      return { answer: "Yes. " + found.map((i) => i.label.toLowerCase()).join(" and ") + " found.", tone: "good" as Tone };
    if (employer)
      return { answer: "Listed in the curated directory (reviewed " + employer.lastReviewedAt + ").", tone: "good" as Tone };
    if (found.length)
      return { answer: "Simulated result only. Not verified.", tone: "unknown" as Tone };
    if (item("website").status === "no match" && item("website").origin === "live")
      return { answer: "Not found in checked sources. Absence alone is not a warning.", tone: "unknown" as Tone };
    return { answer: "Not checked.", tone: "unknown" as Tone };
  })();
  const listing = item("listings");
  const vacancy =
    listing.status === "matched" && listing.origin === "live"
      ? { answer: "Corroborated by " + listing.sources.length + " listing copies, counted as one source.", tone: "good" as Tone }
      : listing.status === "matched"
        ? { answer: "Simulated result only. Remains unconfirmed.", tone: "unknown" as Tone }
        : listing.status === "no match"
          ? { answer: "Not found in checked sources. Remains unconfirmed.", tone: "unknown" as Tone }
          : { answer: "Not checked. Remains unconfirmed.", tone: "unknown" as Tone };
  const contactConcern = observations.find((o) => o.section === "contact" && o.kind === "concern");
  const contactMatch = observations.find((o) => o.id === "contact:domain-match");
  const channel = contactConcern
    ? { answer: "No. " + contactConcern.excerpt + " does not match published hiring guidance.", tone: "bad" as Tone, refs: [contactConcern.id] }
    : contactMatch
      ? { answer: "The address matches a published hiring domain.", tone: "good" as Tone, refs: [contactMatch.id] }
      : item("contact").status === "conflicting"
        ? { answer: "Unclear. Sources publish different hiring channels.", tone: "warn" as Tone, refs: ["research:contact"] }
        : { answer: "Unknown. No published hiring channel to compare.", tone: "unknown" as Tone, refs: [] };
  const questions: Answer[] = [
    { question: "Does the employer have an established public presence?", ...presence, refs: ["research:website", "research:profiles"] },
    { question: "Is this vacancy corroborated?", ...vacancy, refs: ["research:listings"] },
    {
      question: "Is the recruiter authorized?",
      answer: "Unconfirmed. A real company or a matching domain cannot confirm the recruiter.",
      tone: contactConcern ? "warn" : "unknown",
      refs: [],
    },
    { question: "Does the application channel match published guidance?", ...channel },
    { question: "What should I do next?", answer: nextAction, tone: urgent.length ? "bad" : "warn", refs: top ? [top.id] : [] },
  ];

  // Comparisons. A match needs both values. Missing values stay unknown.
  const listingValue = (prefix: string) =>
    listing.values.find((v) => v.startsWith(prefix + ":"))?.slice(prefix.length + 1) ?? "";
  const ran = research.state !== "pending" && !!response;
  const sim = (i: ResearchItem) => i.origin === "simulated";
  const compareValues = (
    id: Comparison["id"],
    label: string,
    advertised: string,
    sourcedValues: string[],
    from: ResearchItem,
    note: string,
  ): Comparison => {
    const sourced = sourcedValues.join(", ");
    const both = !!advertised && !!sourced;
    const same = both && sourcedValues.some((v) => v.toLowerCase() === advertised.toLowerCase());
    return {
      id,
      label,
      advertised: advertised || "Not stated",
      sourced: sourced || (ran && from.origin ? "Unknown" : "Not checked"),
      result: !both ? "Unknown" : same ? "Match" : "Different",
      tone: !both ? "unknown" : same ? "good" : "warn",
      simulated: sim(from),
      note: !both
        ? "A comparison needs both values."
        : same
          ? "Values agree. This does not confirm the vacancy."
          : note,
    };
  };
  const offices = item("offices");
  const emails = [...new Set(fields.Email ?? [])];
  const phones = [...new Set(fields.Phone ?? [])];
  const official = employer?.officialDomains.length
    ? employer.officialDomains.map((d) => "@" + d)
    : item("contact").values.map((d) => "@" + d);
  const personal = emails.some((e) => personalDomains.test(e.split("@")[1] ?? ""));
  const comparisons: Comparison[] = [
    compareValues(
      "location",
      "Location",
      details.city,
      listingValue("location") ? [listingValue("location")] : offices.values,
      listingValue("location") ? listing : offices,
      "Different city. This may be another office or a client site. Ask the employer directly.",
    ),
    compareValues(
      "workMode",
      "Work mode",
      details.workMode,
      listingValue("mode") ? [listingValue("mode")] : [],
      listing,
      "The listing states a different work mode.",
    ),
    {
      id: "contact",
      label: "Contact",
      advertised: [...emails.map(mask), ...phones.map(mask)].join(", ") || "None provided",
      sourced: official.join(", ") || (ran ? "Unknown" : "Not checked"),
      result: contactConcern
        ? personal
          ? "Personal mailbox"
          : "Different"
        : contactMatch
          ? "Match"
          : "Unknown",
      tone: contactConcern ? "bad" : contactMatch ? "good" : "unknown",
      simulated: !employer?.officialDomains.length && sim(item("contact")),
      note: contactConcern
        ? "Reply only through the employer’s official channel."
        : "A matching domain does not confirm the recruiter. Phone numbers cannot be verified automatically.",
    },
    {
      id: "salary",
      label: "Salary",
      advertised: details.salary || "Undisclosed",
      sourced: "Not checked",
      result: details.salary ? "Disclosed" : "Undisclosed",
      tone: "unknown",
      simulated: false,
      note: "Missing pay is common and is not a warning by itself. Market context needs dated, comparable sources.",
    },
    compareValues(
      "experience",
      "Experience",
      details.experience,
      listingValue("experience") ? [listingValue("experience")] : [],
      listing,
      "The listing asks for different experience.",
    ),
  ];

  return {
    id: scan.id,
    scan,
    concern: scan.concernLevel,
    strongest,
    nextAction,
    coverage,
    evidence,
    research: { state: research.state, reason, mode, items, missing },
    incomplete,
    urgent,
    questions,
    comparisons,
    observations,
    groups,
    checks: Object.entries(checks).map(([label, s]) => {
      const r = items.find((i) => i.label === label);
      return {
        label,
        status: r
          ? statusText(r.status) + (r.origin === "simulated" ? " (simulated)" : "")
          : s,
      };
    }),
    details,
    employer,
  };
}
