import { expect, it } from "vitest";
import { tavilyProvider, tokens, label } from "../server/tavily";
import { createHandler } from "../server/handler";
import { readConfig } from "../server/config";
import employers from "../src/data/employers.json";

// Synthetic responses in Tavily's documented shape. No network, no credits.
type Result = { title: string; url: string; content: string };
const key = "tvly-test-key";
function fake(byQuery: (body: { query: string; include_domains?: string[] }) => Result[] | number) {
  const calls: { body: Record<string, unknown>; auth: string }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.tavily.com/search");
    const body = JSON.parse(String(init.body));
    calls.push({ body, auth: new Headers(init.headers).get("authorization") ?? "" });
    const out = byQuery(body);
    return typeof out === "number"
      ? new Response("{}", { status: out })
      : new Response(JSON.stringify({ query: body.query, results: out }));
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}
const config = readConfig({ RESEARCH_PROVIDER: "tavily", RESEARCH_PAID_CALLS: "enabled", RESEARCH_MONTHLY_CALLS: "600" });
const post = (body: Record<string, unknown>) =>
  new Request("http://127.0.0.1:8787/api/research", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ requestId: crypto.randomUUID(), ...body }),
  });
const ip = { ip: "127.0.0.1" };
const byId = (checks: { id: string }[]) => Object.fromEntries(checks.map((c) => [c.id, c])) as unknown as Record<string, { status: string; sources: { url: string }[]; values?: string[] }>;

it("maps live results for a curated employer and keeps only approved links", async () => {
  const { fetcher, calls } = fake(({ query, include_domains }) => {
    if (include_domains)
      return [
        { title: "Java Developer - Tata Consultancy Services - Pune", url: "https://www.naukri.com/job-listings-java-developer-tcs-pune", content: "TCS hiring Java Developer in Pune, 3-5 years" },
      ];
    if (/fraud/.test(query))
      return [
        { title: "Recruitment fraud alert", url: "https://www.tcs.com/careers/india/recruitment-fraud-alert", content: "TCS does not charge any fee. Beware of fake offers." },
        { title: "TCS job scam warning", url: "https://scam-blog.example/tcs", content: "Fake TCS job offers ask for fees" },
      ];
    return [
      { title: "Careers | TCS", url: "https://www.tcs.com/careers/india", content: "Tata Consultancy Services careers in Mumbai, Pune and Chennai" },
      { title: "Tata Consultancy Services | LinkedIn", url: "https://in.linkedin.com/company/tata-consultancy-services", content: "TCS company page. Headquarters Mumbai" },
      { title: "TCS expands hiring", url: "https://economictimes.indiatimes.com/tech/tcs-hiring", content: "Tata Consultancy Services announced hiring" },
    ];
  });
  const provider = tavilyProvider(key, employers.records, fetcher);
  const events: unknown[] = [];
  const handle = createHandler(config, provider, { log: (e) => events.push(e) });
  const res = await handle(post({ employer: "TCS", role: "Java Developer", city: "Pune" }), ip);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.mode).toBe("live");
  const c = byId(body.checks);
  expect(c.website.status).toBe("matched");
  expect(c.careers.status).toBe("matched");
  expect(c.profiles.status).toBe("matched");
  expect(c.press.status).toBe("matched");
  expect(c.alerts.status).toBe("matched");
  expect(c.alerts.sources.map((s) => s.url)).toEqual(["https://www.tcs.com/careers/india/recruitment-fraud-alert"]);
  expect(c.contact.values).toEqual(["tcs.com"]);
  expect(c.listings.status).toBe("matched");
  expect(c.listings.values).toEqual(["location:Pune", "experience:3–5 years"]);
  // Cities count only near address words: "Headquarters Mumbai", not "careers in Pune".
  expect(c.offices.values).toEqual(["Mumbai"]);
  for (const check of body.checks)
    for (const s of check.sources) expect(s.url).not.toContain("scam-blog");
  expect(calls).toHaveLength(4);
  expect(calls.every((x) => x.auth === "Bearer " + key)).toBe(true);
  expect(calls.map((x) => x.body.query).join(" ")).not.toMatch(/@|\d{7,}/);
  expect(JSON.stringify(body) + JSON.stringify(events)).not.toContain(key);
});

it("identifies a likely official site for an unlisted employer but not look-alikes", async () => {
  const { fetcher, calls } = fake(({ query }) =>
    /fraud/.test(query)
      ? []
      : [
          { title: "Northwind Talent jobs portal", url: "https://northwind-talent-jobs.com/apply", content: "Northwind Talent registration fee" },
          { title: "Northwind Talent | Staffing", url: "https://www.northwindtalent.in/", content: "Northwind Talent Pvt Ltd. Head office located in Mumbai. Write to careers@northwindtalent.in" },
          { title: "Careers - Northwind Talent", url: "https://www.northwindtalent.in/careers", content: "Open roles" },
        ],
  );
  const handle = createHandler(config, tavilyProvider(key, employers.records, fetcher), { log: () => {} });
  const body = await (await handle(post({ employer: "Northwind Talent Pvt Ltd" }), ip)).json();
  const c = byId(body.checks);
  expect(c.website.sources[0].url).toBe("https://www.northwindtalent.in/");
  expect(c.careers.sources[0].url).toBe("https://www.northwindtalent.in/careers");
  expect(c.contact.values).toEqual(["northwindtalent.in"]);
  expect(c.offices.values).toEqual(["Mumbai"]);
  expect(c.listings.status).toBe("not checked");
  expect(JSON.stringify(body)).not.toContain("northwind-talent-jobs.com");
  expect(calls).toHaveLength(3);
});

it("treats provider limits as quota and partial failures as incomplete", async () => {
  const limited = fake(() => 432);
  const quota = createHandler(config, tavilyProvider(key, employers.records, limited.fetcher), { log: () => {} });
  expect((await quota(post({ employer: "Infosys" }), ip)).status).toBe(429);
  const partial = fake(({ query }) => (/fraud/.test(query) ? 500 : []));
  const handle = createHandler(config, tavilyProvider(key, employers.records, partial.fetcher), { log: () => {} });
  const body = await (await handle(post({ employer: "Unknown Example Traders" }), ip)).json();
  const c = byId(body.checks);
  expect(body.complete).toBe(false);
  expect(c.alerts.status).toBe("unavailable");
  expect(c.press.status).toBe("unavailable");
  expect(c.website.status).toBe("no match");
});

it("refuses to run without explicit paid-call settings", async () => {
  const handle = createHandler(readConfig({ RESEARCH_PROVIDER: "tavily" }), tavilyProvider(key, employers.records, fake(() => []).fetcher), { log: () => {} });
  expect((await handle(post({ employer: "Infosys" }), ip)).status).toBe(503);
});

it("derives name tokens and registrable labels", () => {
  expect(tokens(["Tata Consultancy Services", "TCS"])).toEqual(expect.arrayContaining(["tataconsultancy", "tc", "tcs"].filter((t) => t.length >= 3)));
  expect(label("careers.infosys.com")).toBe("infosys");
  expect(label("www.northwindtalent.co.in")).toBe("northwindtalent");
  expect(label("tcs.com.evil.example")).toBe("evil");
});
