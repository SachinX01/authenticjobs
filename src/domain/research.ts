// Shared Deep Scan research contract. Used by the browser and the research
// server, so keep this file free of JSON imports and non-erasable TypeScript.

export type ResearchStatus =
  | "matched"
  | "conflicting"
  | "no match"
  | "unavailable"
  | "expired"
  | "not checked"
  | "not applicable";

export const researchChecks = [
  ["website", "Official website", "employer"],
  ["careers", "Careers page", "employer"],
  ["profiles", "Company profiles", "employer"],
  ["press", "Press coverage", "employer"],
  ["platform", "Recruitment platform", "employer"],
  ["alerts", "Public fraud alerts", "employer"],
  ["offices", "Office locations", "employer"],
  ["contact", "Published hiring contact", "employer"],
  ["listings", "Vacancy listings", "vacancy"],
] as const;
export type ResearchCheckId = (typeof researchChecks)[number][0];
export const checkIds = researchChecks.map(([id]) => id) as ResearchCheckId[];
export const checkLabel = (id: ResearchCheckId) =>
  researchChecks.find(([k]) => k === id)![1];
// Employer-level facts may be cached. Vacancy results depend on the role.
export const employerFacts = researchChecks
  .filter(([, , scope]) => scope === "employer")
  .map(([id]) => id) as ResearchCheckId[];

export interface ResearchRequest {
  requestId: string;
  employer: string;
  role?: string;
  city?: string;
  vacancyId?: string;
  recruiter?: string;
  posterProfile?: string;
}
export interface ResearchSource {
  title: string;
  url: string;
  publisher: string;
  checkedAt: string;
}
// One underlying vacancy. Syndicated copies on several platforms are grouped.
export type ListingMatch = "exact" | "partial" | "expired" | "conflicting";
export interface ListingCopy {
  platform: string;
  url: string;
  title: string;
  publishedAt?: string;
  // True only with publisher evidence: the employer's own site or ATS.
  official: boolean;
}
export interface ListingGroup {
  match: ListingMatch;
  title: string;
  city?: string;
  matched: string[];
  differences: string[];
  copies: ListingCopy[];
}
// Public hiring posts that name the company. Context only, never a check.
export interface RelatedPost extends ResearchSource {
  by: "company" | "recruiter";
  publishedAt?: string;
}
export interface CompanyRating {
  site: "AmbitionBox" | "Glassdoor";
  rating: number;
  reviews?: string;
  url: string;
}
// The person who published a fetched post, as their public profile describes
// them. Self-reported, so it never counts as a check.
export interface PosterProfile {
  name: string;
  title: string;
  employer: string;
  url: string;
  status: "listed" | "different" | "unreadable";
  recruits?: boolean;
}
export interface ResearchCheck {
  id: ResearchCheckId;
  status: ResearchStatus;
  summary: string;
  sources: ResearchSource[];
  values?: string[];
  checkedAt?: string;
  expiresAt?: string;
  // What was searched and its limits, for example "Tavily web search, India".
  scope?: string;
  groups?: ListingGroup[];
  boards?: { platform: string; found: boolean }[];
}
export type ResearchMode = "simulated" | "live";
export interface ResearchResponse {
  requestId: string;
  provider: string;
  mode: ResearchMode;
  complete: boolean;
  reason?: "timeout" | "unavailable" | "partial";
  checks: ResearchCheck[];
  // Missing when posts were not searched.
  posts?: RelatedPost[];
  poster?: PosterProfile;
  ratings?: CompanyRating[];
  usage: { calls: number; perScanCap: number; monthlyRemaining: number | null };
}

const statuses: ResearchStatus[] = [
  "matched",
  "conflicting",
  "no match",
  "unavailable",
  "expired",
  "not checked",
  "not applicable",
];
export const fieldLimits = { employer: 80, role: 80, city: 60, vacancyId: 30, recruiter: 60, posterProfile: 100 };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const shapes: Record<keyof typeof fieldLimits, RegExp> = {
  employer: /^[\p{L}\p{N}][\p{L}\p{N}&.,'()\- ]*$/u,
  role: /^[\p{L}\p{N}][\p{L}\p{N}&.,'()/+#\- ]*$/u,
  city: /^[\p{L}][\p{L}.\- ]*$/u,
  vacancyId: /^[A-Za-z0-9][A-Za-z0-9\-_/]*$/,
  recruiter: /^\p{L}[\p{L}.'\- ]*$/u,
  posterProfile: /^[\p{L}\p{N}][\p{L}\p{N}\-]*$/u,
};

// Values that look like private identifiers are rejected, never forwarded.
export function looksPrivate(value: string) {
  return (
    /@|https?:|www\.|\.(?:com|in|org|net|io|co)\b/i.test(value) ||
    (value.match(/\d/g)?.length ?? 0) >= 7 ||
    /\b(?:otp|password|pin|cvv|aadhaa?r|pan)\b/i.test(value)
  );
}

export function cleanField(value: string) {
  return value
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[\s*#_>`~•▪▸►◆◇●○\-–—:|·.,;!?]+/, "")
    .replace(/[\s*#_>`~•▪▸►◆◇●○\-–—:|·,;]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateRequest(body: unknown): Checked<ResearchRequest> {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return { ok: false, error: "Expected a JSON object." };
  const input = body as Record<string, unknown>;
  const allowed = ["requestId", ...Object.keys(fieldLimits)];
  const extra = Object.keys(input).filter((k) => !allowed.includes(k));
  if (extra.length)
    return { ok: false, error: "Unexpected field: " + extra[0].slice(0, 20) };
  if (typeof input.requestId !== "string" || !uuid.test(input.requestId))
    return { ok: false, error: "Invalid request ID." };
  const value: ResearchRequest = { requestId: input.requestId, employer: "" };
  for (const key of Object.keys(fieldLimits) as (keyof typeof fieldLimits)[]) {
    const raw = input[key];
    if (raw === undefined || raw === "") {
      if (key === "employer")
        return { ok: false, error: "Employer is required." };
      continue;
    }
    if (typeof raw !== "string")
      return { ok: false, error: key + " must be text." };
    const v = key === "posterProfile" ? raw.trim() : cleanField(raw);
    if (key === "employer" && v.length < 2)
      return { ok: false, error: "Employer is required." };
    if (v.length > fieldLimits[key] || !shapes[key].test(v))
      return { ok: false, error: "Invalid " + key + "." };
    // Profile addresses often end in digits. Their shape already excludes
    // email addresses and links.
    if (looksPrivate(v) && key !== "vacancyId" && key !== "posterProfile")
      return { ok: false, error: key + " looks like a private identifier." };
    if (
      (key === "vacancyId" || key === "posterProfile") &&
      (/^\+?(?:91)?[6-9]\d{9}$/.test(v) || /^\d{12}$/.test(v))
    )
      return { ok: false, error: key + " looks like a private identifier." };
    value[key] = v;
  }
  return { ok: true, value };
}

export function safeLink(url: string, hosts: string[]) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      hosts.includes(u.hostname)
    );
  } catch {
    return false;
  }
}

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.slice(0, max) : undefined;
const strings = (v: unknown, n: number, max: number) =>
  Array.isArray(v)
    ? v.slice(0, n).flatMap((x) => (typeof x === "string" ? [x.slice(0, max)] : []))
    : [];
const matches: ListingMatch[] = ["exact", "partial", "expired", "conflicting"];

// Validates untrusted JSON from the research endpoint.
export function validateResponse(
  body: unknown,
  requestId: string,
): Checked<ResearchResponse> {
  const r = body as Partial<ResearchResponse> | null;
  if (!r || typeof r !== "object" || r.requestId !== requestId)
    return { ok: false, error: "Response does not match the request." };
  if (r.mode !== "simulated" && r.mode !== "live")
    return { ok: false, error: "Unknown research mode." };
  if (!Array.isArray(r.checks))
    return { ok: false, error: "Missing checks." };
  const checks: ResearchCheck[] = [];
  for (const c of r.checks as unknown[]) {
    const item = c as Partial<ResearchCheck>;
    if (
      !item ||
      !checkIds.includes(item.id as ResearchCheckId) ||
      !statuses.includes(item.status as ResearchStatus) ||
      checks.some((x) => x.id === item.id)
    )
      return { ok: false, error: "Invalid check." };
    checks.push({
      id: item.id as ResearchCheckId,
      status: item.status as ResearchStatus,
      summary: text(item.summary, 400) ?? "",
      sources: (Array.isArray(item.sources) ? item.sources : [])
        .slice(0, 8)
        .flatMap((s: Partial<ResearchSource>) =>
          s && typeof s.url === "string"
            ? [
                {
                  title: text(s.title, 120) ?? "",
                  url: s.url.slice(0, 300),
                  publisher: text(s.publisher, 80) ?? "",
                  checkedAt: text(s.checkedAt, 30) ?? "",
                },
              ]
            : [],
        ),
      values: Array.isArray(item.values)
        ? item.values.slice(0, 10).flatMap((v) => text(v, 80) ?? [])
        : undefined,
      checkedAt: text(item.checkedAt, 30),
      expiresAt: text(item.expiresAt, 30),
      scope: text(item.scope, 400),
      groups: Array.isArray(item.groups)
        ? item.groups.slice(0, 10).flatMap((g: Partial<ListingGroup>) => {
            if (!g || !matches.includes(g.match as ListingMatch)) return [];
            const copies = (Array.isArray(g.copies) ? g.copies : [])
              .slice(0, 10)
              .flatMap((c: Partial<ListingCopy>) =>
                c && typeof c.url === "string"
                  ? [
                      {
                        platform: text(c.platform, 60) ?? "",
                        url: c.url.slice(0, 300),
                        title: text(c.title, 160) ?? "",
                        publishedAt: text(c.publishedAt, 40),
                        official: c.official === true,
                      },
                    ]
                  : [],
              );
            return copies.length
              ? [
                  {
                    match: g.match as ListingMatch,
                    title: text(g.title, 160) ?? "",
                    city: text(g.city, 60),
                    matched: strings(g.matched, 8, 40),
                    differences: strings(g.differences, 8, 120),
                    copies,
                  },
                ]
              : [];
          })
        : undefined,
      boards: Array.isArray(item.boards)
        ? item.boards
            .slice(0, 20)
            .flatMap((b: { platform?: unknown; found?: unknown }) =>
              b && typeof b.platform === "string"
                ? [{ platform: b.platform.slice(0, 60), found: b.found === true }]
                : [],
            )
        : undefined,
    });
  }
  const posts = Array.isArray(r.posts)
    ? r.posts.slice(0, 6).flatMap((p: Partial<RelatedPost>) =>
        p && typeof p.url === "string" && (p.by === "company" || p.by === "recruiter")
          ? [
              {
                by: p.by,
                title: text(p.title, 120) ?? "",
                url: p.url.slice(0, 300),
                publisher: text(p.publisher, 80) ?? "",
                checkedAt: text(p.checkedAt, 30) ?? "",
                publishedAt: text(p.publishedAt, 40),
              },
            ]
          : [],
      )
    : undefined;
  const p = r.poster;
  const poster: PosterProfile | undefined =
    p && typeof p.url === "string" && ["listed", "different", "unreadable"].includes(p.status)
      ? {
          name: text(p.name, 80) ?? "",
          title: text(p.title, 120) ?? "",
          employer: text(p.employer, 120) ?? "",
          url: p.url.slice(0, 300),
          status: p.status,
          recruits: p.recruits === true,
        }
      : undefined;
  const ratings = Array.isArray(r.ratings)
    ? r.ratings.slice(0, 2).flatMap((x: Partial<CompanyRating>) =>
        x && typeof x.url === "string" && (x.site === "AmbitionBox" || x.site === "Glassdoor") &&
        typeof x.rating === "number" && x.rating >= 1 && x.rating <= 5
          ? [{ site: x.site, rating: x.rating, reviews: text(x.reviews, 12), url: x.url.slice(0, 300) }]
          : [],
      )
    : undefined;
  const usage = (r.usage ?? {}) as Partial<ResearchResponse["usage"]>;
  return {
    ok: true,
    value: {
      requestId,
      provider: text(r.provider, 60) ?? "unknown",
      mode: r.mode,
      complete: r.complete === true,
      reason:
        r.reason === "timeout" ||
        r.reason === "unavailable" ||
        r.reason === "partial"
          ? r.reason
          : undefined,
      checks,
      posts,
      poster,
      ratings,
      usage: {
        calls: Number(usage.calls) || 0,
        perScanCap: Number(usage.perScanCap) || 0,
        monthlyRemaining:
          typeof usage.monthlyRemaining === "number"
            ? usage.monthlyRemaining
            : null,
      },
    },
  };
}

// A lookup only counts as a completed check when it actually ran against
// live sources. Simulated, failed, expired and skipped lookups stay unknown.
export function checkState(
  status: ResearchStatus,
  mode: ResearchMode | undefined,
): "concern" | "no issue observed" | "unknown" | "not applicable" {
  if (status === "not applicable") return "not applicable";
  if (mode !== "live") return "unknown";
  if (status === "conflicting") return "concern";
  if (status === "matched" || status === "no match") return "no issue observed";
  return "unknown";
}
