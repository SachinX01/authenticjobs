import type {
  ResearchCheck,
  ResearchMode,
  ResearchRequest,
  ResearchSource,
} from "../src/domain/research.ts";

export class QuotaError extends Error {}

// Live providers may add the employer domains they identified for one scan.
export type ProviderResult =
  | ResearchCheck[]
  | { checks: ResearchCheck[]; hosts: string[] };

export interface Provider {
  id: string;
  mode: ResearchMode;
  paid: boolean;
  // Upper bound of outbound provider calls for one Deep Scan.
  callsPerScan: number;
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
  "news-desk.example",
];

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
      if (/northwind/.test(name)) {
        const listed =
          q.vacancyId?.toUpperCase() === "NW-2041" ||
          /talent acquisition/i.test(q.role ?? "");
        return [
          check("website", "matched", "Official website found.", [
            src("northwind-talent.example", "/", "Northwind Talent", "Northwind Talent"),
          ]),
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
          check("alerts", "no match", "No fraud advisories found in checked sources. This does not establish safety."),
          check("offices", "matched", "Published offices.", [
            src("northwind-talent.example", "/contact", "Offices", "Northwind Talent"),
          ], ["Mumbai", "Pune"]),
          check("contact", "matched", "Careers page publishes one hiring email domain.", [
            src("northwind-talent.example", "/careers", "Careers", "Northwind Talent"),
          ], ["northwind-talent.example"]),
          listed
            ? check("listings", "matched", "Same title and vacancy ID found on two boards. Treat copies as one underlying listing.", [
                src("board-one.example", "/jobs/nw-2041", "Talent Acquisition Specialist", "Board One"),
                src("board-two.example", "/listing/nw-2041", "Talent Acquisition Specialist", "Board Two"),
              ], ["location:Mumbai", "mode:On-site", "experience:0–2 years"])
            : check("listings", q.role || q.vacancyId ? "no match" : "not checked",
                q.role || q.vacancyId
                  ? "No listing for this role found in checked sources. A missing listing does not prove the post is fake."
                  : "Add a role or vacancy ID to compare listings."),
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
          check("alerts", "matched", "The employer warns that it never charges candidates fees.", [
            src("harborline.example", "/fraud-notice", "Recruitment fraud notice", "Harborline Logistics"),
          ]),
          check("offices", "matched", "Published office.", [
            src("harborline.example", "/contact", "Contact", "Harborline Logistics"),
          ], ["Chennai"]),
          check("contact", "conflicting", "Sources list different hiring domains.", [
            src("harborline.example", "/careers", "Careers", "Harborline Logistics"),
            src("harborline-jobs.example", "/", "Harborline jobs", "Unknown publisher"),
          ], ["harborline.example", "harborline-jobs.example"]),
          check("listings", q.role || q.vacancyId ? "no match" : "not checked", "No listing found in checked sources."),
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
