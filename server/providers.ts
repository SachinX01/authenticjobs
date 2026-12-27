import type {
  RelatedPost,
  PosterProfile, CompanyRating,
  ResearchCheck,
  ResearchMode,
  ResearchRequest,
  ResearchSource,
} from "../src/domain/research.ts";
import { classifyListings, type ListingHit } from "../src/domain/listings.ts";

export class QuotaError extends Error {}

// Live providers may add the employer domains they identified for one scan.
export type ProviderResult =
  | ResearchCheck[]
  | { checks: ResearchCheck[]; hosts: string[]; posts?: RelatedPost[]; poster?: PosterProfile; ratings?: CompanyRating[] };

export interface Provider {
  id: string;
  mode: ResearchMode;
  paid: boolean;
  // Upper bound of outbound provider calls for one Deep Scan.
  callsPerScan: number;
  // Calls for one request, when optional fields add searches.
  callsFor?(q: ResearchRequest): number;
  // Only links on these hosts (or their subdomains) can reach the browser.
  hosts: string[];
  research(q: ResearchRequest, signal: AbortSignal): Promise<ProviderResult>;
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

// Fictional employers and hosts on the reserved .example domain. These
// fixtures exist to exercise the report and never describe real companies.
const simulatedHosts = [
  "northwind-talent.example",
  "harborline.example",
  "harborline-jobs.example",
  "profiles-directory.example",
  "business-registry.example",
  "ats-hosting.example",
  "board-one.example",
  "board-two.example",
  "board-three.example",
  "northwind-logistics.example",
  "news-desk.example",
];
const simulatedBoards = [
  { platform: "Board One", host: "board-one.example" },
  { platform: "Board Two", host: "board-two.example" },
  { platform: "Board Three", host: "board-three.example" },
];
// Runs fixture hits through the same listing classifier as live research.
function fixtureListings(q: ResearchRequest, names: string[], hits: ListingHit[], official: string[], at: string): ResearchCheck {
  if (!q.role && !q.vacancyId)
    return { id: "listings", status: "not checked", summary: "Add a role or vacancy ID to compare listings.", sources: [], checkedAt: at };
  const r = classifyListings({ names, role: q.role, vacancyId: q.vacancyId, city: q.city }, hits, simulatedBoards, official);
  return {
    id: "listings",
    status: r.status,
    summary: r.summary,
    sources: r.groups.flatMap((g) => g.copies.map((c) => ({ title: c.title, url: c.url, publisher: c.platform, checkedAt: at }))),
    values: r.values,
    groups: r.groups,
    boards: r.boards,
    checkedAt: at,
    scope: "Simulated job boards · fictional fixtures",
  };
}
const hit = (host: string, path: string, title: string, content: string): ListingHit => ({
  title, url: "https://" + host + path, content, host,
});

export function simulatedProvider(delayMs: number): Provider {
  return {
    id: "simulated-fixtures",
    mode: "simulated",
    paid: false,
    callsPerScan: 3,
    hosts: simulatedHosts,
    async research(q, signal) {
      const name = q.employer.toLowerCase();
      if (/quota/.test(name)) throw new QuotaError("Simulated quota reached");
      // Long enough to exceed any configured timeout.
      await wait(/slow|timeout/.test(name) ? 60000 : delayMs, signal);
      const at = new Date().toISOString();
      const src = (host: string, path: string, title: string, publisher: string) =>
        ({
          title,
          url: "https://" + host + path,
          publisher,
          checkedAt: at,
        }) satisfies ResearchSource;
      const check = (
        id: ResearchCheck["id"],
        status: ResearchCheck["status"],
        summary: string,
        sources: ResearchSource[] = [],
        values?: string[],
      ): ResearchCheck => ({ id, status, summary, sources, values, checkedAt: at });
      if (name === "northwind")
        return [
          check("website", "conflicting", "Several websites use this name. Confirm which one the employer controls before trusting any of them.", [
            src("northwind-talent.example", "/", "Northwind Talent", "Northwind Talent"),
            src("northwind-logistics.example", "/", "Northwind Logistics", "Northwind Logistics"),
          ], ["candidate:northwind-talent.example", "candidate:northwind-logistics.example"]),
          ...(["careers", "profiles", "press", "platform", "alerts", "offices", "contact"] as const).map((id) =>
            check(id, "not checked", "Confirm the employer first. Similar names were found.")),
          check("listings", "not checked", "Confirm the employer first."),
        ];
      if (/northwind/.test(name)) {
        return [
          check("website", "matched", "Official website found.", [
            src("northwind-talent.example", "/", "Northwind Talent", "Northwind Talent"),
          ], ["registered:2014-03-02"]),
          check("careers", "matched", "Careers page lists roles by vacancy ID.", [
            src("northwind-talent.example", "/careers", "Careers", "Northwind Talent"),
          ]),
          check("profiles", "matched", "Two business profiles describe a Mumbai staffing firm.", [
            src("profiles-directory.example", "/northwind-talent", "Company profile", "Profiles Directory"),
            src("business-registry.example", "/company/northwind", "Registry entry", "Business Registry"),
          ]),
          check("press", "no match", "No press coverage found in checked sources."),
          check("platform", "matched", "Applications use a hosted applicant tracking system.", [
            src("ats-hosting.example", "/northwind", "Application portal", "ATS Hosting"),
          ]),
          check("alerts", "matched", "Public allegations: one forum post mentions scams using this name. This is an unverified report, not a notice from the employer.", [
            src("news-desk.example", "/forum/northwind", "Forum post", "News Desk forum"),
          ], ["report"]),
          check("offices", "matched", "Published offices.", [
            src("northwind-talent.example", "/contact", "Offices", "Northwind Talent"),
          ], ["Mumbai", "Pune"]),
          check("contact", "matched", "Careers page publishes one hiring email domain.", [
            src("northwind-talent.example", "/careers", "Careers", "Northwind Talent"),
          ], ["northwind-talent.example"]),
          fixtureListings(q, ["Northwind Talent"], [
            hit("board-one.example", "/jobs/nw-2041", "Talent Acquisition Specialist - Northwind Talent - Mumbai", "Northwind Talent is hiring. Job ID NW-2041. 0-2 years. On-site."),
            hit("board-two.example", "/listing/nw-2041", "Talent Acquisition Specialist | Northwind Talent | Mumbai", "Job ID NW-2041 at Northwind Talent, 0-2 years"),
            hit("board-three.example", "/j/88", "Talent Acquisition Specialist at Northwind Talent, Mumbai", "Northwind Talent NW-2041, 0-2 years"),
          ], ["northwind-talent.example"], at),
        ];
      }
      if (/harborline/.test(name))
        return [
          check("website", "matched", "Official website found.", [
            src("harborline.example", "/", "Harborline Logistics", "Harborline Logistics"),
          ]),
          check("careers", "conflicting", "Two different careers addresses are published. Confirm which one the employer controls.", [
            src("harborline.example", "/careers", "Careers", "Harborline Logistics"),
            src("harborline-jobs.example", "/", "Harborline jobs", "Unknown publisher"),
          ]),
          check("profiles", "matched", "Business profile found.", [
            src("profiles-directory.example", "/harborline", "Company profile", "Profiles Directory"),
          ]),
          check("press", "matched", "One logistics trade article mentions the company.", [
            src("news-desk.example", "/harborline-expands", "Harborline expands", "News Desk"),
          ]),
          check("platform", "unavailable", "The recruitment platform lookup did not respond."),
          check("alerts", "matched", "Verified notice: the employer warns that it never charges candidates fees.", [
            src("harborline.example", "/fraud-notice", "Recruitment fraud notice", "Harborline Logistics"),
          ], ["notice"]),
          check("offices", "matched", "Published office.", [
            src("harborline.example", "/contact", "Contact", "Harborline Logistics"),
          ], ["Chennai"]),
          check("contact", "conflicting", "Sources list different hiring domains.", [
            src("harborline.example", "/careers", "Careers", "Harborline Logistics"),
            src("harborline-jobs.example", "/", "Harborline jobs", "Unknown publisher"),
          ], ["harborline.example", "harborline-jobs.example"]),
          fixtureListings(q, ["Harborline Logistics"], [
            hit("board-one.example", "/jobs/hl-77", "Operations Executive - Harborline Logistics - Chennai", "Harborline Logistics hiring Operations Executive in Chennai. 1-3 years."),
          ], ["harborline.example"], at),
        ];
      if (/partial/.test(name))
        return [
          check("website", "matched", "Official website found.", [
            src("profiles-directory.example", "/partial", "Company profile", "Profiles Directory"),
          ]),
          ...(["careers", "profiles", "press", "platform", "alerts", "offices", "contact", "listings"] as const).map(
            (id) => check(id, "unavailable", "This source did not respond."),
          ),
        ];
      return [
        ...(["website", "careers", "profiles", "press", "platform", "alerts", "offices", "contact"] as const).map(
          (id) => check(id, "no match", "Nothing found in checked sources. This is not evidence of fraud."),
        ),
        check("listings", q.role || q.vacancyId ? "no match" : "not checked",
          q.role || q.vacancyId ? "No listing found in checked sources." : "Add a role or vacancy ID to compare listings."),
      ];
    },
  };
}

// Placeholder for an approved live provider. It refuses to run until a
// provider, its permitted use and a spending cap are recorded in path.md.
export function unapprovedProvider(id: string): Provider {
  return {
    id,
    mode: "live",
    paid: true,
    callsPerScan: 0,
    hosts: [],
    async research() {
      throw new Error("Provider " + id + " is not approved");
    },
  };
}

export function selectProvider(
  id: string,
  delayMs: number,
  live?: (id: string) => Provider | undefined,
): Provider {
  if (id === "simulated") return simulatedProvider(delayMs);
  return live?.(id) ?? unapprovedProvider(id);
}
