// Deep Scan report model. Every section of the report reads from one list of
// observations with stable IDs, so a fact appears once and is referenced
// from the overview, details, summary and recommendations.
import { directory, names } from "../services/directory.ts";
import {
  checkIds,
  checkLabel,
  checkState,
  cleanField,
  looksPrivate,
  type ListingGroup,
  type RelatedPost,
  type PosterProfile,
  type CompanyRating,
  type ResearchCheck,
  type ResearchCheckId,
  type ResearchMode,
  type ResearchSource,
} from "./research.ts";
import type { ResearchState, IncompleteReason } from "../services/research";
import type { DeepScanSummary, Finding, Level, ScanResult, Source, Status } from "./types";
import { readPost } from "./scan.ts";
import { analyzeContacts, mask, type ContactAnalysis } from "./contacts.ts";
import { decide, evidenceQuality, policyVersion, type Dimension, type Severity } from "./decision.ts";
import { benchmarkPay, describePay, experienceOverlaps, parseExperience, parsePay } from "./salary.ts";
import { canonicalCity, citiesIn } from "./listings.ts";
import { chooseSummary, type Sentence } from "./summary.ts";
import catalog from "../data/rules.json" with { type: "json" };

export { mask };
export type { Severity };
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
  // Rule ID used by the decision policy and the tracker.
  ruleId?: string;
}
export type Tone = "good" | "warn" | "bad" | "unknown";
export interface Comparison {
  benchmark?: boolean;
  id: "location" | "listingLocation" | "workMode" | "contact" | "salary" | "experience";
  label: string;
  advertised: string;
  sourced: string;
  result: string;
  tone: Tone;
  simulated: boolean;
  note: string;
}
export interface Answer {
  question: string;
  answer: string;
  tone: Tone;
  refs: string[];
}
export interface Details {
  role: string;
  city: string;
  locality: string;
  vacancyId: string;
  workMode: "" | "Remote" | "Hybrid" | "On-site";
  clientSite: boolean;
  relocation: string;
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
  scope?: string;
  groups: ListingGroup[];
  boards: { platform: string; found: boolean }[];
}
export interface EmployerFacts {
  feePolicy?: { text: string; source: string };
  offerValidation?: string;
  registered?: string;
  candidates: string[];
  alert?: "notice" | "report";
}
export interface DeepScanReport {
  id: string;
  scan: ScanResult;
  policyVersion: string;
  concern: Level;
  strongest: string;
  nextAction: string;
  coverage: { completed: number; applicable: number };
  evidence: { label: "Limited" | "Moderate" | "Good"; reasons: string[]; dimensions: Dimension[] };
  research: {
    state: ResearchState["state"];
    reason?: IncompleteReason;
    mode?: ResearchMode;
    items: ResearchItem[];
    missing: string[];
    posts?: RelatedPost[];
    poster?: PosterProfile;
    ratings?: CompanyRating[];
  };
  incomplete: boolean;
  urgent: Observation[];
  questions: Answer[];
  comparisons: Comparison[];
  observations: Observation[];
  groups: Record<Severity, Observation[]>;
  checks: { label: string; status: string }[];
  details: Details;
  contacts: ContactAnalysis;
  facts: EmployerFacts;
  summary: { sentences: Sentence[]; source: "local" | "ai" };
  employer?: (typeof directory)[number];
}

const clip = (s: string, n = 60) => cleanField(s).slice(0, n);
const safe = (s: string) => (s && !looksPrivate(s) ? s : "");

export function extractDetails(text: string, salary: string[] = []): Details {
  const role = readPost(text).role;
  const line = text.match(/\b(?:location|city|based in|office in|located in|work location|address)\s*[:=-]?\s*([^\n]{2,90})/i)?.[1] ?? "";
  // With several cities ("Mumbai & Navi Mumbai"), take the one written first.
  const firstCity = (s: string) =>
    s.split(/[&,|/\n]|\band\b/i).flatMap((part) => citiesIn(part))[0];
  const city = firstCity(line) ?? firstCity(text) ?? "";
  const locality = city
    ? line
        .split(/[,;|]/)
        .map((p) => p.replace(/[.]\s.*$/, "").trim())
        .filter((p) => p && !citiesIn(p).length && !/\b(?:india|maharashtra|karnataka|tamil nadu|telangana|haryana|uttar pradesh|gujarat)\b/i.test(p) && !/\d{6}/.test(p))
        .slice(0, 2)
        .join(", ")
    : "";
  const vacancyId =
    text.match(
      /\b(?:job|vacancy|requisition|req|reference|ref)\.?\s*(?:id|no\.?|number|code|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-_/]{2,29})/i,
    )?.[1] ?? "";
  const workMode: Details["workMode"] = /\b(?:remote|work from home|wfh)\b/i.test(text)
    ? "Remote"
    : /\bhybrid\b/i.test(text)
      ? "Hybrid"
      : /\b(?:on-?site|on site|work from office|wfo|in-office)\b/i.test(text)
        ? "On-site"
        : "";
  const pay = parsePay(text);
  return {
    role: safe(clip(role, 80)),
    city: city ? canonicalCity(city) : "",
    locality: safe(clip(locality, 60)),
    vacancyId: /^\d{10,12}$/.test(vacancyId) ? "" : vacancyId,
    workMode,
    clientSite: /\bclient (?:site|location|office|place|premises)\b|\bdeputed\b|\bdeployment at (?:the )?client\b/i.test(text),
    relocation: /\brelocation (?:assistance|support|allowance|provided|offered)\b/i.test(text)
      ? "Relocation support offered"
      : /\b(?:willing|ready|must|open|need) to relocate\b/i.test(text)
        ? "Must relocate"
        : /\bno relocation\b/i.test(text)
          ? "No relocation"
          : "",
    experience: parseExperience(text)?.text ?? "",
    salary: pay ? describePay(pay) : clip(salary[0] ?? "", 80),
  };
}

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
const order: Severity[] = ["critical", "high", "moderate", "low"];
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export function buildReport(
  scan: ScanResult,
  text: string,
  research: ResearchState,
  overrides: Partial<Details> = {},
): DeepScanReport {
  const fields = scan.extractedSummary;
  const details = { ...extractDetails(text, fields.Salary), ...overrides };
  const company = fields.Company?.[0]?.trim().toLowerCase() ?? "";
  const employer = directory.find((e) => names(e).some((n) => n.toLowerCase() === company));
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
      scope: c?.scope,
      groups: c?.groups ?? [],
      boards: c?.boards ?? [],
    };
  });
  const item = (id: ResearchCheckId) => items.find((i) => i.id === id)!;
  const counted = (i: ResearchItem) => i.origin === "live";
  const values = (i: ResearchItem, prefix: string) =>
    i.values.filter((v) => v.startsWith(prefix + ":")).map((v) => v.slice(prefix.length + 1));

  // Employer facts (Phase 12).
  const website = item("website");
  const alerts = item("alerts");
  const facts: EmployerFacts = {
    feePolicy: employer?.recruitmentPolicy
      ? { text: employer.recruitmentPolicy, source: "Curated directory, reviewed " + employer.lastReviewedAt }
      : alerts.status === "matched" && alerts.values.includes("notice")
        ? { text: "The employer publishes a recruitment fraud notice. Read its fee guidance at the linked source.", source: "Verified notice" }
        : undefined,
    // Directory notes hold the reviewed offer-validation route, where known.
    offerValidation: employer?.notes || undefined,
    registered: values(website, "registered")[0],
    candidates: values(website, "candidate"),
    alert: alerts.values.includes("notice") ? "notice" : alerts.values.includes("report") ? "report" : undefined,
  };
  const ambiguous = website.status === "conflicting" && facts.candidates.length > 1;

  // Contacts (Phase 14), compared locally against curated or researched domains.
  const careersSource = item("careers").status === "matched" ? item("careers").sources[0]?.url : undefined;
  const contactDomains = item("contact").status === "matched" ? item("contact").values.filter((v) => !v.includes(":")) : [];
  const siteDomain =
    values(item("contact"), "site")[0] ??
    (website.status === "matched" && website.sources[0] && website.sources[0].publisher !== "Curated directory"
      ? hostOf(website.sources[0].url)
      : undefined);
  const contacts = analyzeContacts({
    text,
    emails: fields.Email ?? [],
    phones: fields.Phone ?? [],
    urls: fields.URL ?? [],
    curated: employer && { officialDomains: employer.officialDomains, careersUrl: employer.careersUrl, name: employer.name },
    research: website.origin ? { origin: website.origin, contactDomains, siteDomain, careersUrl: careersSource } : undefined,
  });

  // Observations. One address is one contact observation, however many
  // rules it triggers.
  const observations: Observation[] = [];
  const byAddress = new Map<string, Finding[]>();
  for (const f of scan.findings) {
    if (f.ruleId === "personal" || f.ruleId === "domain" || f.ruleId === "impersonation") {
      const key = f.evidenceExcerpt.toLowerCase();
      byAddress.set(key, [...(byAddress.get(key) ?? []), f]);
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
      severity: f.severity,
      nextAction: f.recommendedAction,
      policyUrl: f.sourceRef,
      ruleId: f.ruleId,
    });
  }
  const route = contacts.official.route;
  const consumed = new Set<string>();
  for (const e of contacts.emails) {
    const address = (fields.Email ?? []).find((x) => mask(x.toLowerCase()) === e.masked && x.toLowerCase().endsWith("@" + e.domain)) ?? "";
    const key = byAddress.has(address.toLowerCase()) ? address.toLowerCase() : [...byAddress.keys()].find((k) => k.endsWith("@" + e.domain));
    const local = (key && byAddress.get(key)) || [];
    if (key) consumed.add(key);
    const confirmed = contacts.confirmedMismatch.includes(e);
    if (local.length || confirmed) {
      // The scan already chose one rule for this address from the posting
      // context. Research-only mismatches fall back to the verdict.
      const impersonation = local.find((f) => f.ruleId === "impersonation");
      const ruleId = impersonation
        ? "impersonation"
        : local.find((f) => f.ruleId === "domain") || e.verdict === "look-alike" || e.verdict === "different domain"
          ? "domain"
          : "personal";
      const contextual = local.find((f) => f.ruleId === "personal" && f.explanation !== catalog.rules.personal[1]);
      observations.push({
        id: "contact:" + e.masked,
        section: "contact",
        claim: impersonation
          ? impersonation.category + ". " + impersonation.explanation
          : contextual
            ? contextual.explanation
            : e.verdict === "unknown"
              ? local.map((f) => f.explanation).join(" ") || e.explanation
              : e.explanation,
        kind: "concern",
        status: e.verdict === "look-alike" ? "Look-alike domain" : e.verdict === "personal mailbox" ? "Personal mailbox" : "Different domain",
        sourceType: local[0]?.sourceType ?? "public research",
        origin: local.length || contacts.official.source === "curated directory" ? "local" : (contacts.official.origin as Origin),
        excerpt: e.masked,
        sources: [],
        date: local[0]?.createdAt,
        severity: impersonation?.severity ?? "moderate",
        limitation: impersonation
          ? "On its own this does not prove impersonation, but large employers recruit through their own domain."
          : "Neither a personal mailbox nor a different domain proves impersonation.",
        nextAction: route ? "Reply only through the official channel: " + route.label + "." : local[0]?.recommendedAction ?? catalog.rules.personal[2],
        policyUrl: local.find((f) => f.sourceRef)?.sourceRef,
        ruleId,
      });
    } else if (e.verdict === "official" && contacts.official.source !== "simulated")
      observations.push({
        id: "contact:domain-match",
        section: "contact",
        claim: "The submitted email domain matches the published hiring domain.",
        kind: "support",
        status: "Matched",
        sourceType: contacts.official.source === "curated directory" ? "curated official source" : "public research",
        origin: contacts.official.source === "curated directory" ? "local" : "live",
        sources: [],
        date: employer?.lastReviewedAt,
        limitation: "A matching domain does not confirm the sender or the recruiter’s authority.",
      });
  }
  // Links flagged by the scan (look-alike or off-domain websites) are
  // contact observations too, one per link.
  for (const [key, local] of byAddress) {
    if (consumed.has(key) || key.includes("@")) continue;
    const f = local.find((x) => x.ruleId === "impersonation") ?? local[0]!;
    observations.push({
      id: "contact:link:" + (hostOf(/^https?:/i.test(key) ? key : "https://" + key) || key),
      section: "contact",
      claim: f.category + ". " + f.explanation,
      kind: "concern",
      status: f.ruleId === "impersonation" ? "Look-alike domain" : "Different domain",
      sourceType: f.sourceType,
      origin: "local",
      excerpt: f.evidenceExcerpt.slice(0, 160),
      sources: [],
      date: f.createdAt,
      severity: f.severity,
      nextAction: f.recommendedAction,
      policyUrl: f.sourceRef,
      ruleId: f.ruleId,
    });
  }
  // Agencies and personal posts often recruit by phone, WhatsApp or DM.
  // Telegram-only contact stays a concern in every context.
  const informal = scan.context?.kind === "agency" || scan.context?.kind === "personal-post";
  if (contacts.messagingOnly && (!informal || /\btelegram\b/i.test(text)))
    observations.push({
      id: "contact:messaging-only",
      section: "contact",
      claim: catalog.rules.messaging[0] + ". " + catalog.rules.messaging[1],
      kind: "concern",
      status: "Messaging only",
      sourceType: "submitted text",
      origin: "local",
      sources: [],
      severity: "moderate",
      nextAction: catalog.rules.messaging[2],
      ruleId: "messaging",
    });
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
  for (const i of items) {
    if (i.status === "pending") continue;
    const kind: Kind =
      i.status === "conflicting"
        ? "conflict"
        : i.status === "matched"
          ? i.id === "alerts" || i.id === "press"
            ? "info"
            : "support"
          : i.status === "no match" && (i.id === "alerts" || i.id === "press")
            ? "info"
            : "unknown";
    observations.push({
      id: "research:" + i.id,
      section: i.id === "listings" ? "vacancy" : i.id === "contact" ? "contact" : "employer",
      claim: i.label + ". " + i.summary,
      kind,
      status: i.id === "alerts" && facts.alert === "report" ? "Public allegation (unverified)" : i.id === "alerts" && facts.alert === "notice" ? "Verified notice" : statusText(i.status),
      sourceType: "public research",
      origin: i.origin ?? "local",
      sources: i.sources,
      date: i.checkedAt,
      severity: kind === "conflict" ? "moderate" : undefined,
      limitation: i.origin !== "simulated" && i.status === "no match" ? "Absence from checked sources is not evidence of fraud or safety." : i.scope,
      ruleId: kind === "conflict" ? "conflict" : undefined,
    });
  }

  // Decision policy (Phase 17). Simulated observations never count.
  const counts = (o: Observation) => o.origin !== "simulated";
  const concerns = observations
    .filter((o) => o.kind === "concern" && counts(o))
    .sort((a, b) => order.indexOf(a.severity!) - order.indexOf(b.severity!));
  const conflicts = observations.filter((o) => o.kind === "conflict" && o.origin === "live");
  // A link checked by hostname only is never enough. Text fetched from a link is.
  const sufficient = !scan.limitations.some(
    (l) => l.startsWith("Content not inspected") || l.startsWith("Limited recruitment context"),
  );
  const concern = decide({
    severities: concerns.map((o) => o.severity!),
    ruleIds: [...scan.findings.map((f) => f.ruleId), ...concerns.flatMap((o) => (o.ruleId ? [o.ruleId] : []))],
    conflicts: conflicts.length,
    sufficient,
  });
  const urgent = concerns.filter((o) => o.severity === "critical" || o.severity === "high");
  const groups = Object.fromEntries(
    order.map((s) => [s, observations.filter((o) => (o.kind === "concern" || o.kind === "conflict") && o.severity === s)]),
  ) as Record<Severity, Observation[]>;

  // Coverage: local checks plus research checks. Only live, completed
  // lookups count. Unknowns stay in the denominator.
  const checks: Record<string, Status> = { ...scan.checks };
  for (const i of items) checks[i.label] = i.status === "pending" ? "unknown" : checkState(i.status, i.origin);
  const statuses = Object.values(checks);
  const coverage = {
    completed: statuses.filter((s) => s === "concern" || s === "no issue observed").length,
    applicable: statuses.filter((s) => s !== "not applicable").length,
  };
  const reason = research.state === "incomplete" ? research.reason : undefined;
  const missing = items.filter((i) => ["unavailable", "expired", "not checked", "pending"].includes(i.status)).map((i) => i.label);
  const incomplete = research.state !== "complete";

  // Evidence quality (Phase 17): authority, relevance, freshness,
  // independence and agreement of live sources.
  const officialDomains = contacts.official.source === "simulated" ? [] : contacts.official.domains;
  const liveSources = items
    .filter((i) => counted(i) && i.status === "matched")
    .flatMap((i) => i.sources)
    .map((s) => {
      const h = hostOf(s.url);
      return {
        publisher: s.publisher === "Curated directory" ? "curated" : h.split(".").slice(-2).join("."),
        official: s.publisher === "Curated directory" || officialDomains.some((d) => h === d || h.endsWith("." + d)),
        checkedAt: s.checkedAt,
      };
    });
  const evidence = evidenceQuality({
    live: items.some(counted),
    simulated: mode === "simulated",
    sources: liveSources,
    curated: !!employer,
    ambiguous: ambiguous && website.origin === "live",
    expired: items.filter((i) => counted(i) && i.status === "expired").length,
    conflicts: conflicts.length,
    complete: !incomplete,
  });

  const top = concerns[0];
  const strongest = top
    ? top.claim + (top.excerpt ? " Evidence: “" + top.excerpt.slice(0, 90) + "”" : "")
    : conflicts[0]
      ? conflicts[0].claim
      : concern === "No major warning signs detected"
        ? "No material warning in " + coverage.completed + " completed checks."
        : "Too little information for a meaningful assessment.";
  const careersKnown = !!employer?.careersUrl || (item("careers").status === "matched" && counted(item("careers")));
  const nextAction =
    top && (top.severity === "critical" || top.severity === "high")
      ? top.nextAction!
      : ambiguous
        ? "Confirm which organisation sent this before replying. Several use this name."
        : conflicts.some((o) => o.section === "contact")
          ? "Contact the employer through its official website before replying."
          : top?.nextAction
            ? top.nextAction
            : careersKnown
              ? "Open the employer’s official careers page and confirm the vacancy before sharing documents."
              : "Find the employer’s official careers page independently and confirm the vacancy before sharing documents.";

  // The five report questions, each answered independently.
  const presence = (() => {
    if (ambiguous) return { answer: "Unclear. Several organisations use this name.", tone: "warn" as Tone };
    const found = (["website", "profiles"] as const).map(item).filter((i) => i.status === "matched");
    if (found.some(counted))
      return { answer: "Yes. " + found.map((i) => i.label.toLowerCase()).join(" and ") + " found.", tone: "good" as Tone };
    if (employer) return { answer: "Listed in the curated directory (reviewed " + employer.lastReviewedAt + ").", tone: "good" as Tone };
    if (found.length) return { answer: "Simulated result only. Not verified.", tone: "unknown" as Tone };
    if (website.status === "no match" && counted(website))
      return { answer: "Not found in checked sources. Absence alone is not a warning.", tone: "unknown" as Tone };
    return { answer: "Not checked.", tone: "unknown" as Tone };
  })();
  const listing = item("listings");
  const best = listing.groups[0];
  const vacancy =
    listing.status === "matched" && counted(listing)
      ? {
          answer:
            "Corroborated by " + (best ? best.copies.length + " cop" + (best.copies.length === 1 ? "y" : "ies") + " of one listing" : "a listing") +
            (best?.copies.some((c) => c.official) ? ", including the employer’s own site." : ". The publisher is not confirmed as the employer."),
          tone: "good" as Tone,
        }
      : listing.status === "matched"
        ? { answer: "Simulated result only. Remains unconfirmed.", tone: "unknown" as Tone }
        : listing.status === "conflicting"
          ? { answer: "A similar listing exists in another city. Remains unconfirmed.", tone: "warn" as Tone }
          : listing.status === "expired"
            ? { answer: "Only closed or old listings found. Remains unconfirmed.", tone: "warn" as Tone }
            : listing.status === "no match"
              ? { answer: "Not found in checked sources. Remains unconfirmed.", tone: "unknown" as Tone }
              : { answer: "Not checked. Remains unconfirmed.", tone: "unknown" as Tone };
  const contactConcern = observations.find((o) => o.section === "contact" && o.kind === "concern" && counts(o));
  const contactMatch = observations.find((o) => o.id === "contact:domain-match");
  const channel = contactConcern
    ? { answer: "No. " + (contactConcern.excerpt ? contactConcern.excerpt + " · " : "") + contactConcern.status + ".", tone: "bad" as Tone, refs: [contactConcern.id] }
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

  // Comparisons (Phase 15). A match needs both values.
  const ran = research.state !== "pending" && !!response;
  const sourcedText = (vals: string[], from: ResearchItem) => vals.join(", ") || (ran && from.origin ? "Unknown" : "Not checked");
  const offices = item("offices");
  const officeCities = offices.status === "matched" ? offices.values.map(canonicalCity) : [];
  const listingCity = values(listing, "location")[0] ?? best?.city ?? "";
  const place = (details.locality ? details.locality + ", " : "") + details.city;
  const locationRow = (id: "location" | "listingLocation", label: string, sourced: string[], from: ResearchItem): Comparison => {
    const s = sourcedText(sourced, from);
    if (details.workMode === "Remote")
      return { id, label, advertised: "Remote", sourced: s, result: "Not applicable", tone: "unknown", simulated: from.origin === "simulated", note: "City comparison does not apply to a remote role." };
    const both = !!details.city && !!sourced.length;
    const same = both && sourced.some((c) => c.toLowerCase() === details.city.toLowerCase());
    return {
      id,
      label,
      advertised: place || "Not stated",
      sourced: s,
      result: !both ? "Unknown" : same ? "Match" : details.clientSite ? "Different (client site)" : "Different",
      tone: !both ? "unknown" : same ? "good" : details.clientSite ? "unknown" : "warn",
      simulated: from.origin === "simulated",
      note: !both
        ? "A comparison needs both values."
        : same
          ? "Values agree. This does not confirm the vacancy."
          : details.clientSite
            ? "The posting mentions a client site, so a different city is expected."
            : id === "location"
              ? "Not a listed office. It may be another office or a client site. Ask the employer."
              : "The listing names a different city. Ask the employer which is correct.",
    };
  };
  const listedMode = values(listing, "mode")[0] ?? "";
  const advertisedExp = parseExperience(details.experience);
  const listedExp = parseExperience(values(listing, "experience")[0] ?? "");
  const contactResult =
    contactConcern?.status ?? (contactMatch ? "Match" : contacts.official.domains.length && contacts.emails.length ? "Not compared" : "Unknown");
  const comparisons: Comparison[] = [
    locationRow("location", "Location vs employer offices", officeCities, offices),
    locationRow("listingLocation", "Location vs vacancy listings", listingCity ? [listingCity] : [], listing),
    {
      id: "workMode",
      label: "Work mode",
      advertised: (details.workMode || "Not stated") + (details.relocation ? " · " + details.relocation : ""),
      sourced: listedMode || sourcedText([], listing),
      result: details.workMode && listedMode ? (details.workMode === listedMode ? "Match" : "Different") : "Unknown",
      tone: details.workMode && listedMode ? (details.workMode === listedMode ? "good" : "warn") : "unknown",
      simulated: listing.origin === "simulated",
      note: details.workMode && listedMode ? (details.workMode === listedMode ? "Values agree." : "The listing states a different work mode.") : "A comparison needs both values.",
    },
    {
      id: "contact",
      label: "Contact",
      advertised: [...contacts.emails.map((e) => e.masked), ...contacts.phones.map((p) => p.masked)].join(", ") || "None provided",
      sourced: contacts.official.domains.map((d) => "@" + d).join(", ") || (ran ? "Unknown" : "Not checked"),
      result: contactResult,
      tone: contactConcern ? "bad" : contactMatch ? "good" : "unknown",
      simulated: contacts.official.source === "simulated",
      note: contactConcern
        ? "Reply only through the employer’s official channel."
        : "A matching domain does not confirm the recruiter. Phone numbers cannot be verified automatically.",
    },
    {
      id: "salary",
      label: "Salary",
      advertised: details.salary || "Undisclosed",
      sourced: "No licensed market data",
      result: details.salary ? "Disclosed" : "Undisclosed",
      tone: "unknown",
      simulated: false,
      note: "Unusual pay alone does not indicate fraud. Historical India benchmarks cover software and analytics roles with 0–3 or 4–6 years of experience.",
      ...benchmarkPay(details.role, advertisedExp, parsePay(text)),
    },
    {
      id: "experience",
      label: "Experience",
      advertised: details.experience || "Not stated",
      sourced: listedExp?.text || sourcedText([], listing),
      result: advertisedExp && listedExp ? (experienceOverlaps(advertisedExp, listedExp) ? "Match" : "Different") : "Unknown",
      tone: advertisedExp && listedExp ? (experienceOverlaps(advertisedExp, listedExp) ? "good" : "warn") : "unknown",
      simulated: listing.origin === "simulated",
      note: advertisedExp && listedExp
        ? experienceOverlaps(advertisedExp, listedExp) ? "Ranges overlap." : "The listing asks for different experience."
        : "A comparison needs both values.",
    },
  ];

  // Summary (Phase 16): local and cited. No AI in this build.
  const summary = chooseSummary({
    concern,
    strongest,
    nextAction,
    observations,
    unconfirmed: [
      "recruiter authority",
      ...(vacancy.tone === "good" ? [] : ["the vacancy"]),
      ...(presence.tone === "good" ? [] : ["the employer’s public presence"]),
    ],
  });

  return {
    id: scan.id,
    scan,
    policyVersion,
    concern,
    strongest,
    nextAction,
    coverage,
    evidence,
    research: { state: research.state, reason, mode, items, missing, posts: mode === "live" ? response?.posts : undefined, poster: mode === "live" ? response?.poster : undefined, ratings: mode === "live" ? response?.ratings : undefined },
    incomplete,
    urgent,
    questions,
    comparisons,
    observations,
    groups,
    checks: Object.entries(checks).map(([label, s]) => {
      const r = items.find((i) => i.label === label);
      return { label, status: r ? statusText(r.status) + (r.origin === "simulated" ? " (simulated)" : "") : s };
    }),
    details,
    contacts,
    facts,
    summary,
    employer,
  };
}

// Redacted summary for the tracker timeline: counts and labels only.
export function trackerSummary(r: DeepScanReport): DeepScanSummary {
  return {
    coverage: r.coverage.completed + " of " + r.coverage.applicable + " checks",
    evidence: r.evidence.label,
    research: r.research.state === "complete" ? "Research complete" : r.research.state === "pending" ? "Research pending" : "Deep Scan incomplete",
    policy: r.policyVersion,
  };
}

// The tracker stores rule IDs. Report-level concerns (messaging-only,
// researched domain mismatch, conflicting sources) are added so the timeline
// follows the same decision as the report.
export function trackerResult(r: DeepScanReport): ScanResult {
  const have = new Set(r.scan.findings.map((f) => f.ruleId));
  const extra: Finding[] = [];
  for (const o of r.observations) {
    if (!o.ruleId || have.has(o.ruleId) || o.origin === "simulated") continue;
    if (o.kind !== "concern" && !(o.kind === "conflict" && o.origin === "live")) continue;
    const [category, explanation, recommendedAction] = catalog.rules[o.ruleId as keyof typeof catalog.rules];
    have.add(o.ruleId);
    extra.push({
      id: crypto.randomUUID(),
      ruleId: o.ruleId,
      category,
      severity: "moderate",
      status: "concern",
      evidenceExcerpt: o.excerpt ?? "",
      start: 0,
      end: 0,
      sourceType: o.sourceType === "public research" ? "curated official source" : o.sourceType,
      explanation,
      recommendedAction,
      createdAt: new Date().toISOString(),
    });
  }
  return { ...r.scan, concernLevel: r.concern, rulesVersion: r.scan.rulesVersion + " · policy " + r.policyVersion, findings: [...r.scan.findings, ...extra] };
}
