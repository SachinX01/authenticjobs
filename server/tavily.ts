// Live research through the Tavily Search API. Sends only the confirmed
// employer, role, city and vacancy ID as search text. Never fetches pages
// itself. Tavily returns titles, URLs and snippets that are mapped to the
// nine Deep Scan checks. RDAP is queried only for a confirmed employer domain.
import type { ResearchCheck, ResearchRequest, ResearchSource } from "../src/domain/research.ts";
import { classifyListings, citiesIn, type Board, type ListingHit } from "../src/domain/listings.ts";
import { QuotaError, type Provider, type ProviderResult } from "./providers.ts";

export interface Employer {
  name: string;
  aliases: string[];
  officialDomains: string[];
  website: string;
  careersUrl: string;
}
type Hit = ListingHit;

const list = (s: string) => s.split(" ");
export const knownHosts = {
  profiles: list("linkedin.com glassdoor.co.in glassdoor.com ambitionbox.com crunchbase.com zaubacorp.com tofler.in indeed.com in.indeed.com"),
  boards: list("naukri.com linkedin.com indeed.com in.indeed.com foundit.in shine.com glassdoor.co.in instahyre.com apna.co cutshort.io wellfound.com internshala.com hirist.tech iimjobs.com"),
  ats: list("greenhouse.io lever.co myworkdayjobs.com smartrecruiters.com successfactors.com darwinbox.in zohorecruit.in zohorecruit.com keka.com freshteam.com ashbyhq.com"),
  news: list("economictimes.indiatimes.com timesofindia.indiatimes.com livemint.com business-standard.com moneycontrol.com thehindu.com hindustantimes.com ndtv.com indianexpress.com thehindubusinessline.com financialexpress.com inc42.com yourstory.com reuters.com cnbctv18.com news18.com"),
  gov: list("cybercrime.gov.in pib.gov.in mha.gov.in rbi.org.in"),
};
export const boards: Board[] = [
  ["Naukri", "naukri.com"],
  ["LinkedIn Jobs", "linkedin.com"],
  ["Indeed", "indeed.com"],
  ["Shine", "shine.com"],
  ["foundit", "foundit.in"],
  ["Glassdoor", "glassdoor.co.in"],
  ["Instahyre", "instahyre.com"],
  ["apna", "apna.co"],
  ["Internshala", "internshala.com"],
].map(([platform, host]) => ({ platform, host }));
const allKnown = [...new Set(Object.values(knownHosts).flat())];
export const within = (host: string, domains: string[]) =>
  domains.some((d) => host === d || host.endsWith("." + d));

const stop = new Set(list("pvt private ltd limited llp inc india technologies technology services solutions company co corporation corp group the and of"));
const words = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !stop.has(w));
// Tokens that may form an employer's registrable domain label.
export function tokens(names: string[]) {
  const out = new Set<string>();
  for (const n of names) {
    const w = words(n);
    if (!w.length) continue;
    out.add(w.join(""));
    if (w.length > 1) out.add(w.map((x) => x[0]).join(""));
    if (w[0].length >= 5) out.add(w[0]);
  }
  return [...out].filter((t) => t.length >= 3);
}
const second = (parts: string[]) => /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2] ?? "") && parts.length > 2;
// "careers.infosys.com" -> "infosys"; "foo.co.in" -> "foo".
export function label(host: string) {
  const parts = host.replace(/^www\./, "").split(".");
  return (parts[Math.max(0, second(parts) ? parts.length - 3 : parts.length - 2)] ?? "").replace(/-/g, "");
}
export const registrable = (host: string) => {
  const parts = host.replace(/^www\./, "").split(".");
  return parts.slice(second(parts) ? -3 : -2).join(".");
};
const hostOf = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.port ? u.hostname.toLowerCase() : "";
  } catch {
    return "";
  }
};

type Fetcher = typeof fetch;
async function search(
  key: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
  fetcher: Fetcher,
): Promise<Hit[]> {
  const res = await fetcher("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify({ search_depth: "basic", max_results: 8, include_answer: false, ...body }),
    signal,
  });
  if ([429, 432, 433].includes(res.status)) throw new QuotaError("Tavily quota");
  if (!res.ok) throw new Error("Tavily status " + res.status);
  const data = (await res.json()) as {
    results?: { title?: string; url?: string; content?: string; published_date?: string | null }[];
  };
  return (data.results ?? []).flatMap((r) => {
    const host = hostOf(String(r.url ?? ""));
    return host
      ? [{
          title: String(r.title ?? "").slice(0, 160),
          url: String(r.url).slice(0, 300),
          content: String(r.content ?? "").slice(0, 1500),
          host,
          publishedAt: r.published_date ? String(r.published_date).slice(0, 40) : undefined,
        }]
      : [];
  });
}

// Registration date of a confirmed employer domain. Context only.
export async function registered(domain: string, signal: AbortSignal, fetcher: Fetcher) {
  try {
    const res = await fetcher("https://rdap.org/domain/" + encodeURIComponent(domain), {
      // rdap.org refuses requests without a user agent.
      headers: { accept: "application/rdap+json", "user-agent": "AuthenticateJobs/1.0 (recruitment safety research)" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { events?: { eventAction?: string; eventDate?: string }[] };
    const date = data.events?.find((e) => e.eventAction === "registration")?.eventDate ?? "";
    return /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : "";
  } catch {
    return "";
  }
}

export function tavilyProvider(
  apiKey: string,
  directory: Employer[],
  fetcher: Fetcher = fetch,
): Provider {
  return {
    id: "tavily",
    mode: "live",
    // Free credits today, but the account can bill. Cost controls apply.
    paid: true,
    callsPerScan: 3,
    hosts: allKnown,
    async research(q: ResearchRequest, signal: AbortSignal): Promise<ProviderResult> {
      const at = new Date().toISOString();
      const day = at.slice(0, 10);
      const lower = q.employer.toLowerCase();
      const known = directory.find((e) => [e.name, ...e.aliases].some((n) => n.toLowerCase() === lower));
      const names = known ? [known.name, ...known.aliases] : [q.employer];
      const toks = tokens(names);
      // A page counts as about the employer only when it names it in full
      // (or its joined form, e.g. "northwindtalent"). A shared first word
      // such as "Northwind" is not enough.
      const fullNames = names.map((n) => n.toLowerCase().replace(/\s+(?:pvt\.?|private|ltd\.?|limited|llp|inc\.?)\b.*$/, "").trim());
      const mentions = (h: Hit) => {
        const text = (h.title + " " + h.content).toLowerCase();
        return fullNames.some((n) => n.length >= 3 && new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(text)) ||
          (toks[0]?.length >= 6 && text.includes(toks[0]));
      };
      const quoted = '"' + q.employer + '"';
      const scope = (what: string) => "Tavily web search · " + what + " · top 8 results · " + day + ". Search results can miss pages and include unrelated sites.";
      const [presenceRun, alertsRun] = await Promise.allSettled([
        search(apiKey, { query: quoted + " official website careers India", country: "india" }, signal, fetcher),
        search(apiKey, { query: quoted + " recruitment fraud alert fake job offer", country: "india" }, signal, fetcher),
      ]);
      if (signal.aborted) throw signal.reason;
      const presence = presenceRun.status === "fulfilled" ? presenceRun.value : undefined;
      const alerts = alertsRun.status === "fulfilled" ? alertsRun.value : undefined;

      // Official domains. The curated directory wins. Otherwise a host whose
      // registrable label equals the employer name or acronym. Several such
      // domains are ambiguous and none is treated as official.
      const named = known
        ? []
        : (presence ?? []).filter((h) => !within(h.host, allKnown) && toks.includes(label(h.host)));
      // A label equal to the full name (northwindtalent.in, northwindtalent.com)
      // is one brand on several domains. Partial labels from different
      // organisations (northwind.com, nwt.in) are ambiguous.
      const full = toks[0];
      const exact = named.filter((h) => label(h.host) === full);
      const candidates = [...new Set((exact.length ? exact : named).map((h) => registrable(h.host)))];
      const ambiguous = !exact.length && candidates.length > 1;
      const officialHosts = known
        ? [...new Set([hostOf(known.website), hostOf(known.careersUrl), ...known.officialDomains].filter(Boolean).map(registrable))]
        : ambiguous ? [] : candidates;
      const official = (h: Hit) => within(h.host, officialHosts);

      // The listing search covers job boards, ATS hosts and the employer's
      // own site. RDAP runs alongside it for the confirmed domain only.
      const [listingRun, since] = await Promise.all([
        q.role || q.vacancyId
          ? search(apiKey, {
              query: [quoted, q.role && '"' + q.role + '"', q.vacancyId, q.city, "job"].filter(Boolean).join(" "),
              include_domains: [...knownHosts.boards, ...knownHosts.ats, ...officialHosts],
              include_published_date: true,
            }, signal, fetcher).then((v) => ({ ok: true as const, v }), (e) => ({ ok: false as const, e }))
          : Promise.resolve(null),
        officialHosts[0] && (known || !ambiguous) ? registered(officialHosts[0], signal, fetcher) : Promise.resolve(""),
      ]);
      if (signal.aborted) throw signal.reason;
      const failures = [presenceRun, alertsRun].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      const listingFailed = listingRun && !listingRun.ok;
      if (failures.length === 2 && (listingRun === null || listingFailed)) {
        const reasons = [...failures.map((f) => f.reason), listingRun && !listingRun.ok ? listingRun.e : undefined];
        if (reasons.some((r) => r instanceof QuotaError)) throw new QuotaError("Tavily quota");
        throw reasons[0] ?? new Error("Tavily unavailable");
      }

      const source = (h: Hit, publisher?: string): ResearchSource => ({
        title: h.title || h.host,
        url: h.url,
        publisher: publisher ?? h.host.replace(/^www\./, ""),
        checkedAt: at,
      });
      const check = (
        id: ResearchCheck["id"],
        status: ResearchCheck["status"],
        summary: string,
        sources: ResearchSource[] = [],
        values?: string[],
        extra: Partial<ResearchCheck> = {},
      ): ResearchCheck => ({ id, status, summary, sources: sources.slice(0, 4), values, checkedAt: at, ...extra });
      const down = (id: ResearchCheck["id"]) => check(id, "unavailable", "This search did not respond.");
      const checks: ResearchCheck[] = [];
      const curated = (title: string, url: string): ResearchSource => ({ title, url, publisher: "Curated directory", checkedAt: at });
      const sinceValue = since ? ["registered:" + since] : [];

      if (!presence) {
        for (const id of ["website", "careers", "profiles", "platform", "offices", "contact"] as const) checks.push(down(id));
      } else {
        const presenceScope = { scope: scope("official website and careers, India") };
        const site = presence.find(official);
        checks.push(
          known
            ? check("website", "matched", "Official website from the curated directory.", [curated(known.name, known.website)], sinceValue, presenceScope)
            : ambiguous
              ? check("website", "conflicting", "Several websites use this name. Confirm which one the employer controls before trusting any of them.",
                  presence.filter((h) => candidates.includes(registrable(h.host))).map((h) => source(h)),
                  candidates.map((c) => "candidate:" + c), presenceScope)
              : site
                ? check("website", "matched", "Likely official website found by name. It is not in the curated directory, so confirm it independently.", [source(site)], sinceValue, presenceScope)
                : check("website", "no match", "No website matching the employer name was found in search results.", [], undefined, presenceScope),
        );
        const careers = presence.find((h) => official(h) && /career|jobs|join|recruit/i.test(h.url)) ??
          presence.find((h) => within(h.host, knownHosts.ats) && mentions(h));
        checks.push(
          known
            ? check("careers", "matched", "Careers page from the curated directory. Confirm the vacancy there.", [curated("Careers", known.careersUrl)], undefined, presenceScope)
            : careers
              ? check("careers", "matched", "Careers page found. Search it for the vacancy yourself.", [source(careers)], undefined, presenceScope)
              : check("careers", "no match", "No careers page found in search results.", [], undefined, presenceScope),
        );
        const profiles = presence.filter((h) => within(h.host, knownHosts.profiles) && /company|reviews|overview|profile/i.test(h.url + h.title) && mentions(h));
        checks.push(
          profiles.length
            ? check("profiles", "matched",
                "Company profiles found on " + [...new Set(profiles.map((h) => h.host.replace(/^(www|in)\./, "")))].join(", ") +
                ". Reviews and footprint are context, not proof that a recruiter works there.",
                profiles.map((h) => source(h)), undefined, presenceScope)
            : check("profiles", "no match", "No company profiles found in search results.", [], undefined, presenceScope),
        );
        const ats = presence.filter((h) => within(h.host, knownHosts.ats) && mentions(h));
        checks.push(
          ats.length
            ? check("platform", "matched", "Applications appear to use " + ats[0].host + ".", ats.map((h) => source(h)), undefined, presenceScope)
            : check("platform", "no match", "No recruitment platform found in search results.", [], undefined, presenceScope),
        );
        // Cities count only near address words on official or profile pages.
        const officePages = presence.filter((h) => official(h) || (within(h.host, knownHosts.profiles) && mentions(h)));
        const offices = [...new Set(officePages.flatMap((h) =>
          [...h.content.matchAll(/(?:office|offices|address|headquarter(?:s|ed)?|located|branch|campus|hq)[^.]{0,60}/gi)].flatMap((m) => citiesIn(m[0])),
        ))].slice(0, 5);
        checks.push(
          offices.length
            ? check("offices", "matched", "Cities mentioned near office or address details. Other offices may exist.", officePages.slice(0, 2).map((h) => source(h)), offices, presenceScope)
            : check("offices", "no match", "No office city found in search results.", [], undefined, presenceScope),
        );
        const domains = known?.officialDomains.length
          ? known.officialDomains
          : [...new Set(presence.filter(official).flatMap((h) => [...h.content.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase())).filter((d) => within(d, officialHosts)))];
        checks.push(
          domains.length
            ? check("contact", "matched", known ? "Published hiring email domain from the curated directory." : "Hiring email domain published on the official website.",
                known ? [curated("Recruitment guidance", known.careersUrl)] : presence.filter(official).slice(0, 1).map((h) => source(h)), domains, presenceScope)
            : check("contact", "no match", "No published hiring email domain found.", [], officialHosts.length ? ["site:" + officialHosts[0]] : undefined, presenceScope),
        );
      }

      if (!alerts) {
        checks.push(down("alerts"), down("press"));
      } else {
        const alertScope = { scope: scope("recruitment fraud alerts, India") };
        const notices = alerts.filter((h) => (official(h) || within(h.host, knownHosts.gov)) && /fraud|fake|scam|beware|caution|imperson/i.test(h.title + h.content));
        const reports = alerts.filter((h) => !official(h) && !within(h.host, knownHosts.gov) && mentions(h) && /fraud|fake|scam/i.test(h.title + h.content));
        checks.push(
          notices.length
            ? check("alerts", "matched", "Verified notice: the employer or a government site publishes a recruitment fraud warning. Follow its verification and fee guidance.", notices.map((h) => source(h)), ["notice"], alertScope)
            : reports.length
              ? check("alerts", "matched", "Public allegations: other websites mention scams using this name. These are unverified reports, not notices from the employer.", reports.map((h) => source(h)), ["report"], alertScope)
              : check("alerts", "no match", "No fraud notices found in search results. This does not establish safety.", [], undefined, alertScope),
        );
        const press = [...(presence ?? []), ...alerts].filter((h) => within(h.host, knownHosts.news) && mentions(h));
        checks.push(
          press.length
            ? check("press", "matched", "News coverage mentions the employer. Coverage is context, not verification.", press.map((h) => source(h)), undefined, alertScope)
            : check("press", "no match", "No news coverage found in search results.", [], undefined, alertScope),
        );
      }

      if (listingRun === null) {
        checks.push(check("listings", "not checked", "Add a role or vacancy ID to compare listings."));
      } else if (!listingRun.ok) {
        checks.push(check("listings", "unavailable", "The job board search did not respond. Boards were not checked.", [], undefined, {
          boards: boards.map((b) => ({ platform: b.platform, found: false })),
        }));
      } else {
        const result = classifyListings({ names: [...fullNames, ...(toks[0]?.length >= 6 ? [toks[0]] : [])], role: q.role, vacancyId: q.vacancyId, city: q.city }, listingRun.v, boards, officialHosts);
        checks.push(check("listings", result.status, result.summary,
          result.groups.flatMap((g) => g.copies.map((c) => ({ title: c.title, url: c.url, publisher: c.platform, checkedAt: at }))),
          result.values,
          {
            groups: result.groups,
            boards: result.boards,
            scope: "Tavily search of indexed pages on " + boards.map((b) => b.platform).join(", ") +
              ", applicant tracking systems and the employer site · " + day + ". Pages behind a login are not searched.",
          }));
      }
      // Ambiguous candidates stay linkable so the user can compare them.
      return { checks, hosts: [...officialHosts, ...(ambiguous ? candidates : [])] };
    },
  };
}
