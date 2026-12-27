// Vacancy matching across platforms (Phase 13). Shared by the research
// server and tests, so it stays free of JSON imports and non-erasable syntax.
import type {
  ListingCopy,
  ListingGroup,
  ListingMatch,
  ResearchStatus,
} from "./research.ts";

export interface ListingHit {
  title: string;
  url: string;
  content: string;
  host: string;
  publishedAt?: string;
}
export interface ListingQuery {
  names: string[];
  role?: string;
  vacancyId?: string;
  city?: string;
}
export interface Board {
  platform: string;
  host: string;
}

export const indiaBoards: Board[] = [
  { platform: "Naukri", host: "naukri.com" },
  { platform: "Internshala", host: "internshala.com" },
  { platform: "Apna", host: "apna.co" },
  { platform: "WorkIndia", host: "workindia.in" },
];
export const indianBoard = (host: string) =>
  indiaBoards.find(b => host === b.host || host.endsWith("." + b.host));

export const cityNames = [
  "Navi Mumbai", "Mumbai", "Bombay", "Thane", "Pune", "Poona", "Bengaluru", "Bangalore",
  "Banglore", "Bangaluru", "Benguluru", "Hyderabad", "Hydrabad", "Chennai", "Madras",
  "Kolkata", "Calcutta", "New Delhi", "Delhi", "Gurugram", "Gurgaon", "Gurgoan", "Noida",
  "Ahmedabad", "Ahemdabad", "Jaipur", "Kochi", "Chandigarh", "Indore", "Lucknow", "Coimbatore",
  "Nagpur", "Thiruvananthapuram", "Bhubaneswar", "Mysuru", "Visakhapatnam",
  "Vadodara", "Surat", "Bhopal", "Patna", "Goa",
];
export const canonicalCity = (c: string) =>
  ({
    bangalore: "Bengaluru",
    banglore: "Bengaluru",
    bangaluru: "Bengaluru",
    benguluru: "Bengaluru",
    gurgaon: "Gurugram",
    gurgoan: "Gurugram",
    delhi: "New Delhi",
    bombay: "Mumbai",
    poona: "Pune",
    hydrabad: "Hyderabad",
    madras: "Chennai",
    calcutta: "Kolkata",
    ahemdabad: "Ahmedabad",
  } as Record<string, string>)[c.toLowerCase()] ?? c;
export function citiesIn(text: string) {
  const found = cityNames.filter((c) => new RegExp("\\b" + c + "\\b", "i").test(text));
  // "Navi Mumbai" also contains "Mumbai"; keep the more specific name only.
  return [...new Set(found.filter((c) => !found.some((o) => o !== c && o.includes(c))).map(canonicalCity))];
}
const within = (host: string, domains: string[]) =>
  domains.some((d) => host === d || host.endsWith("." + d));
export function jobPage(url: string) {
  try {
    const u = new URL(url);
    if (indianBoard(u.hostname)?.platform === "Internshala" && /^\/internship\/detail\/[^/]+/i.test(u.pathname)) return true;
    if (/^\/(?:in|pub|company|school|posts|feed)\//i.test(u.pathname)) return false;
    return (
      /\/(?:jobs?|job-listings?|listings?|viewjob|careers?|vacanc\w*|openings?|positions?|j|requisitions?)(?:[/\-_.]|$)/i.test(u.pathname) ||
      /[?&](?:jk|jobid|job_id|jobId|gh_jid)=/.test(u.search)
    );
  } catch {
    return false;
  }
}
const stopWords = new Set("and the for with job jobs role hiring opening vacancy in at of a an".split(" "));
const roleWords = (role: string) =>
  role.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length >= 2 && !stopWords.has(w));
const closed = /\b(no longer accepting|applications? (?:are )?closed|position (?:has been )?filled|job (?:has )?expired|this job is closed)\b/i;
const order: ListingMatch[] = ["exact", "partial", "expired", "conflicting"];

// Groups search hits into underlying vacancies and classifies each one.
export function classifyListings(
  q: ListingQuery,
  hits: ListingHit[],
  boards: Board[],
  officialHosts: string[],
  now = Date.now(),
): {
  status: ResearchStatus;
  summary: string;
  groups: ListingGroup[];
  boards: { platform: string; found: boolean }[];
  values: string[];
} {
  const words = roleWords(q.role ?? "");
  const id = q.vacancyId?.toLowerCase();
  const city = q.city ? canonicalCity(q.city) : "";
  const names = q.names.map((n) => n.toLowerCase());
  const groups = new Map<string, ListingGroup>();
  for (const h of hits) {
    const text = (h.title + " " + h.content).toLowerCase();
    if (!names.some((n) => text.includes(n))) continue;
    // Only job pages count. Personal profiles (linkedin.com/in/...) and
    // company overviews are not listings and are never shown here.
    if (!jobPage(h.url) && !within(h.host, officialHosts)) continue;
    const idMatch = !!id && text.includes(id);
    const inTitle = words.filter((w) => h.title.toLowerCase().includes(w)).length;
    const inText = words.filter((w) => text.includes(w)).length;
    const titleScore = words.length ? Math.max(inTitle, inText * 0.75) / words.length : 0;
    if (!idMatch && titleScore < 0.5) continue;
    const hitCities = citiesIn(h.title + " " + h.content);
    const hitCity = city && hitCities.includes(city) ? city : hitCities[0];
    const date = h.publishedAt ? Date.parse(h.publishedAt) : NaN;
    const stale = Number.isFinite(date) && now - date > 60 * 86400000;
    const matched = ["employer"];
    const differences: string[] = [];
    if (idMatch) matched.push("vacancy ID");
    if (words.length && inTitle === words.length) matched.push("title");
    else if (titleScore >= 0.5) matched.push("similar title");
    if (city && hitCity === city) matched.push("city");
    else if (city && hitCity) differences.push("Listed in " + hitCity + ". The posting says " + city + ".");
    if (closed.test(text)) differences.push("The listing says applications are closed.");
    else if (stale) differences.push("Published more than 60 days ago.");
    const match: ListingMatch =
      city && hitCity && hitCity !== city
        ? "conflicting"
        : closed.test(text) || stale
          ? "expired"
          : idMatch || (words.length > 0 && inTitle === words.length)
            ? "exact"
            : "partial";
    const board = boards.find((b) => within(h.host, [b.host]));
    const copy: ListingCopy = {
      platform: board?.platform ?? h.host.replace(/^(www|in)\./, ""),
      url: h.url,
      title: h.title,
      publishedAt: h.publishedAt,
      official: within(h.host, officialHosts),
    };
    // Syndicated copies share a normalized title (or vacancy ID) and city.
    const normalized = h.title
      .toLowerCase()
      .replace(new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g"), " ")
      .replace(new RegExp("\\b(" + cityNames.join("|") + ")\\b", "gi"), " ")
      .replace(/\b(jobs?|careers?|hiring|vacancy|opening|apply|now|in|at|for)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const key = (idMatch ? "id:" + id : normalized) + "|" + (hitCity ?? "") + "|" + match;
    const group = groups.get(key);
    if (group) {
      if (!group.copies.some((c) => c.url === copy.url)) group.copies.push(copy);
      for (const m of matched) if (!group.matched.includes(m)) group.matched.push(m);
    } else
      groups.set(key, { match, title: h.title, city: hitCity, matched, differences, copies: [copy] });
  }
  const list = [...groups.values()].sort((a, b) => order.indexOf(a.match) - order.indexOf(b.match));
  const found = (b: Board) => list.some((g) => g.copies.some((c) => c.platform === b.platform));
  const best = list[0];
  const official = list.some((g) => g.copies.some((c) => c.official));
  const status: ResearchStatus = !best
    ? "no match"
    : best.match === "exact" || best.match === "partial"
      ? "matched"
      : best.match === "conflicting"
        ? "conflicting"
        : "expired";
  const copies = list.reduce((n, g) => n + g.copies.length, 0);
  const summary = !best
    ? "No matching listing found on checked platforms. A missing listing leaves the vacancy unconfirmed."
    : status === "matched"
      ? (list.filter((g) => g.match === "exact" || g.match === "partial").length === 1
          ? "One underlying listing"
          : list.filter((g) => g.match === "exact" || g.match === "partial").length + " underlying listings") +
        (copies > 1 ? " across " + copies + " copies" : "") +
        ". " +
        (official
          ? "One copy is on the employer’s own site."
          : "Job-board copies only. The publisher is not confirmed as the employer.")
      : status === "conflicting"
        ? "A similar title is listed in another city. Ask the employer which location is correct."
        : "Only closed or old listings were found.";
  const experience = best?.copies
    .map((c) => hits.find((h) => h.url === c.url)?.content ?? "")
    .join(" ")
    .match(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:years?|yrs?)\b/i);
  return {
    status,
    summary,
    groups: list,
    boards: boards.map((b) => ({ platform: b.platform, found: found(b) })),
    values: [
      ...(best?.city && status === "matched" ? ["location:" + best.city] : []),
      ...(experience && status === "matched" ? ["experience:" + experience[1] + "–" + experience[2] + " years"] : []),
      ...(official ? ["publisher:employer"] : []),
    ],
  };
}
