// Live research through the Tavily Search API. Sends only the confirmed
// employer, role, city and vacancy ID as search text. Never fetches pages
// itself; Tavily returns titles, URLs and snippets that are mapped to the
// nine Deep Scan checks.
import type { ResearchCheck, ResearchRequest, ResearchSource } from "../src/domain/research.ts";
import { QuotaError, type Provider, type ProviderResult } from "./providers.ts";

export interface Employer {
  name: string;
  aliases: string[];
  officialDomains: string[];
  website: string;
  careersUrl: string;
}
interface Hit {
  title: string;
  url: string;
  content: string;
  host: string;
}

const list = (s: string) => s.split(" ");
export const knownHosts = {
  profiles: list("linkedin.com glassdoor.co.in glassdoor.com ambitionbox.com crunchbase.com zaubacorp.com tofler.in indeed.com in.indeed.com"),
  boards: list("naukri.com linkedin.com indeed.com in.indeed.com foundit.in shine.com glassdoor.co.in instahyre.com apna.co cutshort.io wellfound.com internshala.com hirist.tech iimjobs.com"),
  ats: list("greenhouse.io lever.co myworkdayjobs.com smartrecruiters.com successfactors.com darwinbox.in zohorecruit.in zohorecruit.com keka.com freshteam.com ashbyhq.com"),
  news: list("economictimes.indiatimes.com timesofindia.indiatimes.com livemint.com business-standard.com moneycontrol.com thehindu.com hindustantimes.com ndtv.com indianexpress.com thehindubusinessline.com financialexpress.com inc42.com yourstory.com reuters.com cnbctv18.com news18.com"),
  gov: list("cybercrime.gov.in pib.gov.in mha.gov.in rbi.org.in"),
};
const allKnown = [...new Set(Object.values(knownHosts).flat())];
export const within = (host: string, domains: string[]) =>
  domains.some((d) => host === d || host.endsWith("." + d));

const cities = list("Mumbai Pune Bengaluru Bangalore Hyderabad Chennai Kolkata Delhi Gurugram Gurgaon Noida Ahmedabad Jaipur Kochi Chandigarh Indore Lucknow Coimbatore Nagpur Thiruvananthapuram Bhubaneswar Mysuru Visakhapatnam Vadodara Surat Bhopal Patna Thane");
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
// "careers.infosys.com" -> "infosys"; "foo.co.in" -> "foo".
export function label(host: string) {
  const parts = host.replace(/^www\./, "").split(".");
  const i = /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2] ?? "") && parts.length > 2 ? parts.length - 3 : parts.length - 2;
  return (parts[Math.max(0, i)] ?? "").replace(/-/g, "");
}
const registrable = (host: string) => {
  const parts = host.replace(/^www\./, "").split(".");
  const n = /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2] ?? "") && parts.length > 2 ? 3 : 2;
  return parts.slice(-n).join(".");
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
  const data = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] };
  return (data.results ?? []).flatMap((r) => {
    const host = hostOf(String(r.url ?? ""));
    return host
      ? [{ title: String(r.title ?? "").slice(0, 160), url: String(r.url).slice(0, 300), content: String(r.content ?? "").slice(0, 1500), host }]
      : [];
  });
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
      const lower = q.employer.toLowerCase();
      const known = directory.find((e) => [e.name, ...e.aliases].some((n) => n.toLowerCase() === lower));
      const names = known ? [known.name, ...known.aliases] : [q.employer];
      const toks = tokens(names);
      const mentions = (h: Hit) => {
        const text = (h.title + " " + h.content).toLowerCase();
        return names.some((n) => text.includes(n.toLowerCase())) || toks.some((t) => t.length >= 4 && text.includes(t));
      };
      const quoted = '"' + q.employer + '"';
      const runs = await Promise.allSettled([
        search(apiKey, { query: quoted + " official website careers India", country: "india" }, signal, fetcher),
        search(apiKey, { query: quoted + " recruitment fraud alert fake job offer", country: "india" }, signal, fetcher),
        q.role || q.vacancyId
          ? search(apiKey, {
              query: [quoted, q.role && '"' + q.role + '"', q.vacancyId, q.city, "job"].filter(Boolean).join(" "),
              include_domains: knownHosts.boards,
            }, signal, fetcher)
          : Promise.resolve(null),
      ]);
      if (signal.aborted) throw signal.reason;
      const failed = runs.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      if (failed.length === runs.filter((r) => r.status !== "fulfilled" || r.value !== null).length) {
        if (failed.some((f) => f.reason instanceof QuotaError)) throw new QuotaError("Tavily quota");
        throw failed[0]?.reason ?? new Error("Tavily unavailable");
      }
      const value = (i: number) => (runs[i].status === "fulfilled" ? (runs[i] as PromiseFulfilledResult<Hit[] | null>).value : undefined);
      const presence = value(0);
      const alerts = value(1);
      const listings = value(2);

      // Official domains: the curated directory wins. Otherwise only a host
      // whose registrable label equals the employer name or acronym.
      const officialHosts = known
        ? [...new Set([hostOf(known.website), hostOf(known.careersUrl), ...known.officialDomains].filter(Boolean).map(registrable))]
        : [...new Set((presence ?? []).filter((h) => !within(h.host, allKnown) && toks.includes(label(h.host))).map((h) => registrable(h.host)))].slice(0, 2);
      const official = (h: Hit) => within(h.host, officialHosts);
      const source = (h: Hit, publisher?: string): ResearchSource => ({
        title: h.title || h.host,
        url: h.url,
        publisher: publisher ?? h.host.replace(/^www\./, ""),
        checkedAt: at,
      });
      const check = (id: ResearchCheck["id"], status: ResearchCheck["status"], summary: string, sources: ResearchSource[] = [], values?: string[]): ResearchCheck =>
        ({ id, status, summary, sources: sources.slice(0, 4), values, checkedAt: at });
      const down = (id: ResearchCheck["id"]) => check(id, "unavailable", "This search did not respond.");
      const checks: ResearchCheck[] = [];

      if (!presence) {
        for (const id of ["website", "careers", "profiles", "platform", "offices", "contact"] as const) checks.push(down(id));
      } else {
        const site = presence.find(official);
        checks.push(
          known
            ? check("website", "matched", "Official website from the curated directory.", [
                { title: known.name, url: known.website, publisher: "Curated directory", checkedAt: at },
              ])
            : site
              ? check("website", "matched", "Likely official website found by search. It is not in the curated directory, so confirm it independently.", [source(site)])
              : check("website", "no match", "No website matching the employer name was found in search results."),
        );
        const careers = presence.find((h) => official(h) && /career|jobs|join|recruit/i.test(h.url)) ??
          presence.find((h) => within(h.host, knownHosts.ats) && mentions(h));
        checks.push(
          known
            ? check("careers", "matched", "Careers page from the curated directory. Confirm the vacancy there.", [
                { title: "Careers", url: known.careersUrl, publisher: "Curated directory", checkedAt: at },
              ])
            : careers
              ? check("careers", "matched", "Careers page found. Search it for the vacancy yourself.", [source(careers)])
              : check("careers", "no match", "No careers page found in search results."),
        );
        const profiles = presence.filter((h) => within(h.host, knownHosts.profiles) && /company|reviews|overview|profile/i.test(h.url + h.title) && mentions(h));
        checks.push(
          profiles.length
            ? check("profiles", "matched", "Company profiles found on " + [...new Set(profiles.map((h) => h.host.replace(/^(www|in)\./, "")))].join(", ") + ".", profiles.map((h) => source(h)))
            : check("profiles", "no match", "No company profiles found in search results."),
        );
        const ats = presence.filter((h) => within(h.host, knownHosts.ats) && mentions(h));
        checks.push(
          ats.length
            ? check("platform", "matched", "Applications appear to use " + ats[0].host + ".", ats.map((h) => source(h)))
            : check("platform", "no match", "No recruitment platform found in search results."),
        );
        const officeText = presence.filter((h) => official(h) || within(h.host, knownHosts.profiles)).map((h) => h.content).join(" ");
        const found = cities.filter((c) => new RegExp("\\b" + c + "\\b", "i").test(officeText)).map((c) => (c === "Bangalore" ? "Bengaluru" : c === "Gurgaon" ? "Gurugram" : c === "Delhi" ? "New Delhi" : c));
        checks.push(
          found.length
            ? check("offices", "matched", "Cities mentioned on official and profile pages. These may not all be offices.", presence.filter((h) => official(h) || within(h.host, knownHosts.profiles)).slice(0, 2).map((h) => source(h)), [...new Set(found)].slice(0, 4))
            : check("offices", "no match", "No office city found in search results."),
        );
        const domains = known?.officialDomains.length
          ? known.officialDomains
          : [...new Set(presence.filter(official).flatMap((h) => [...h.content.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase())).filter((d) => within(d, officialHosts)))];
        checks.push(
          domains.length
            ? check("contact", "matched", known ? "Published hiring email domain from the curated directory." : "Hiring email domain published on the official website.", known ? [] : presence.filter(official).slice(0, 1).map((h) => source(h)), domains)
            : check("contact", "no match", "No published hiring email domain found."),
        );
      }

      if (!alerts) {
        checks.push(down("alerts"), down("press"));
      } else {
        const notices = alerts.filter((h) => (official(h) || within(h.host, knownHosts.gov)) && /fraud|fake|scam|beware|caution|imperson/i.test(h.title + h.content));
        const reports = alerts.filter((h) => !official(h) && mentions(h) && /fraud|fake|scam/i.test(h.title + h.content));
        checks.push(
          notices.length
            ? check("alerts", "matched", "The employer or a government site publishes a recruitment fraud notice. Follow its verification steps.", notices.map((h) => source(h)))
            : reports.length
              ? check("alerts", "matched", "Other websites mention recruitment scams using this name. These are reports, not verified notices.", reports.map((h) => source(h)))
              : check("alerts", "no match", "No fraud notices found in search results. This does not establish safety."),
        );
        const press = [...(presence ?? []), ...alerts].filter((h) => within(h.host, knownHosts.news) && mentions(h));
        checks.push(
          press.length
            ? check("press", "matched", "News coverage mentions the employer.", press.map((h) => source(h)))
            : check("press", "no match", "No news coverage found in search results."),
        );
      }

      if (listings === null) {
        checks.push(check("listings", "not checked", "Add a role or vacancy ID to compare listings."));
      } else if (!listings) {
        checks.push(down("listings"));
      } else {
        const roleWords = (q.role ?? "").toLowerCase().split(/\W+/).filter((w) => w.length >= 4);
        const hits = listings.filter((h) => {
          const text = (h.title + " " + h.content).toLowerCase();
          return mentions(h) && ((!!q.vacancyId && text.includes(q.vacancyId.toLowerCase())) || roleWords.some((w) => text.includes(w)));
        });
        const city = q.city && hits.some((h) => (h.title + h.content).toLowerCase().includes(q.city!.toLowerCase())) ? q.city : "";
        checks.push(
          hits.length
            ? check("listings", "matched", "Similar listings found on " + [...new Set(hits.map((h) => h.host.replace(/^(www|in)\./, "")))].join(", ") + ". Copies may describe one vacancy. Confirm the vacancy on the official careers page.", hits.map((h) => source(h)), city ? ["location:" + city] : [])
            : check("listings", "no match", "No matching listing found on checked job boards. A missing listing does not prove the post is fake."),
        );
      }
      return { checks, hosts: officialHosts };
    },
  };
}
