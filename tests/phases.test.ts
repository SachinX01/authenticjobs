// Exit checks for Phases 12–17. All employers, contacts and research
// responses are synthetic. No network calls and no credits.
import { describe, expect, it } from "vitest";
import { scan } from "../src/domain/scan";
import { buildReport, trackerResult, extractDetails } from "../src/domain/report";
import { checkIds, type ResearchCheck, type ResearchResponse } from "../src/domain/research";
import { classifyListings, type ListingHit } from "../src/domain/listings";
import { parsePay, describePay, parseExperience } from "../src/domain/salary";
import { localSummary, validateSummary, chooseSummary, type Sentence } from "../src/domain/summary";
import { decide } from "../src/domain/decision";
import { similar, resolve } from "../src/services/directory";
import { attach } from "../src/domain/tracker";
import { tavilyProvider } from "../server/tavily";
import { createHandler } from "../server/handler";
import { readConfig } from "../server/config";
import employers from "../src/data/employers.json";
import type { ResearchState } from "../src/services/research";

const at = "2026-12-27T00:00:00.000Z";
const src = (host: string, publisher = host) => ({ title: "Source", url: "https://" + host + "/page", publisher, checkedAt: at });
const live = (overrides: Partial<Record<ResearchCheck["id"], Partial<ResearchCheck>>> = {}, mode: "live" | "simulated" = "live"): ResearchState => {
  const response: ResearchResponse = {
    requestId: "00000000-0000-4000-8000-000000000000",
    provider: "fixture",
    mode,
    complete: true,
    usage: { calls: 3, perScanCap: 6, monthlyRemaining: null },
    checks: checkIds.map((id) => ({ id, status: "no match", summary: "Nothing found.", sources: [], checkedAt: at, ...overrides[id] })),
  };
  return { state: "complete", response };
};
const local: ResearchState = { state: "incomplete", reason: "not configured" };
const report = (text: string, research: ResearchState = local, company?: string) =>
  buildReport(scan(text, false, company ?? scan(text).extractedSummary.Company[0] ?? ""), text, research);

// Tavily fake in the documented response shape.
type Result = { title: string; url: string; content: string; published_date?: string };
function tavily(byQuery: (q: string, body: Record<string, unknown>) => Result[] | number, rdap?: string) {
  return (async (url: string, init: RequestInit) => {
    if (url.startsWith("https://rdap.org/"))
      return rdap ? new Response(JSON.stringify({ events: [{ eventAction: "registration", eventDate: rdap }] })) : new Response("", { status: 404 });
    const body = JSON.parse(String(init.body));
    const out = byQuery(body.query, body);
    return typeof out === "number" ? new Response("{}", { status: out }) : new Response(JSON.stringify({ results: out }));
  }) as unknown as typeof fetch;
}
const config = readConfig({ RESEARCH_PROVIDER: "tavily", RESEARCH_PAID_CALLS: "enabled", RESEARCH_MONTHLY_CALLS: "600" });
async function research(fetcher: typeof fetch, body: Record<string, unknown>) {
  const handle = createHandler(config, tavilyProvider("tvly-test", employers.records, fetcher), { log: () => {} });
  const res = await handle(
    new Request("http://127.0.0.1/api/research", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId: crypto.randomUUID(), ...body }),
    }),
    { ip: "127.0.0.1" },
  );
  return (await res.json()) as ResearchResponse;
}
const by = (r: ResearchResponse) => Object.fromEntries(r.checks.map((c) => [c.id, c])) as Record<string, ResearchCheck>;

describe("Phase 12 · employers and official channels", () => {
  it("resolves a known employer and asks about similar names", () => {
    expect(resolve("TCS")?.name).toBe("Tata Consultancy Services");
    expect(similar("TCS")).toEqual([]);
    expect(similar("Tata").map((e) => e.name)).toEqual(["Tata Consultancy Services", "Tata Steel"]);
    expect(similar("Mahindra").map((e) => e.name).sort()).toEqual(["Mahindra Group", "Tech Mahindra"]);
    expect(similar("Northwind Talent")).toEqual([]);
  });

  it("treats several partial-name domains as ambiguous, one brand on two TLDs as official", async () => {
    const ambiguous = by(await research(tavily((q) => (/fraud/.test(q) ? [] : [
      { title: "Northwind Foods", url: "https://www.northwind.com/", content: "Northwind Foods company" },
      { title: "Northwind Travels", url: "https://northwind.in/", content: "Northwind travel agency" },
    ])), { employer: "Northwind Talent" }));
    expect(ambiguous.website.status).toBe("conflicting");
    expect(ambiguous.website.values).toEqual(["candidate:northwind.com", "candidate:northwind.in"]);
    const brand = by(await research(tavily((q) => (/fraud/.test(q) ? [] : [
      { title: "Northwind Talent", url: "https://northwindtalent.in/", content: "Northwind Talent staffing" },
      { title: "Northwind Talent", url: "https://www.northwindtalent.com/", content: "Northwind Talent staffing" },
    ]), "2015-06-01T00:00:00Z"), { employer: "Northwind Talent" }));
    expect(brand.website.status).toBe("matched");
    expect(brand.website.values).toEqual(["registered:2015-06-01"]);
  });

  it("distinguishes verified notices from public allegations", async () => {
    const notice = by(await research(tavily((q) => (/fraud/.test(q) ? [
      { title: "Fraud alert", url: "https://www.infosys.com/careers/fraud-alert.html", content: "Infosys never charges fees. Beware of fake offers." },
    ] : [])), { employer: "Infosys" }));
    expect(notice.alerts.values).toEqual(["notice"]);
    const report_ = by(await research(tavily((q) => (/fraud/.test(q) ? [
      { title: "Northwind Talent scam?", url: "https://economictimes.indiatimes.com/northwind-scam", content: "Users report Northwind Talent fake job scam" },
    ] : [])), { employer: "Northwind Talent" }));
    expect(report_.alerts.values).toEqual(["report"]);
    const r = buildReport(scan("Company: Northwind Talent\nInterview for the analyst role next week at our office."), "Company: Northwind Talent", { state: "complete", response: { ...(live().state === "complete" ? (live() as { response: ResearchResponse }).response : ({} as ResearchResponse)), checks: Object.values(report_) } });
    expect(r.observations.find((o) => o.id === "research:alerts")!.status).toBe("Public allegation (unverified)");
    // Allegations are context and never raise the concern level.
    expect(r.concern).toBe("No major warning signs detected");
  });

  it("links every factual research assertion to evidence or leaves it unknown", async () => {
    const res = await research(tavily((q, body) => body.include_domains ? [] : /fraud/.test(q) ? [] : [
      { title: "Careers | TCS", url: "https://www.tcs.com/careers/india", content: "TCS careers" },
      { title: "TCS | LinkedIn", url: "https://in.linkedin.com/company/tcs", content: "Tata Consultancy Services company page. Headquarters Mumbai" },
    ]), { employer: "TCS", role: "Analyst" });
    const r = buildReport(scan("Company: TCS\nInterview for the analyst role."), "Company: TCS\nInterview for the analyst role.", { state: "complete", response: res });
    for (const o of r.observations.filter((x) => x.sourceType === "public research" && (x.kind === "support" || x.kind === "conflict")))
      expect(o.sources.length, o.id).toBeGreaterThan(0);
    expect(r.questions[2].answer).toMatch(/^Unconfirmed/);
  });
});

describe("Phase 13 · vacancies across platforms", () => {
  const boards = [
    { platform: "Naukri", host: "naukri.com" },
    { platform: "Shine", host: "shine.com" },
    { platform: "Indeed", host: "indeed.com" },
  ];
  const q = { names: ["Northwind Talent"], role: "Talent Acquisition Specialist", city: "Mumbai" };
  const h = (host: string, title: string, content = "Northwind Talent hiring"): ListingHit => ({ title, url: "https://www." + host + "/jobs/" + title.length + host.length, content, host: "www." + host });

  it("counts three copies of one listing as one underlying source", () => {
    const r = classifyListings(q, [
      h("naukri.com", "Talent Acquisition Specialist - Northwind Talent - Mumbai"),
      h("shine.com", "Talent Acquisition Specialist | Northwind Talent | Mumbai"),
      h("indeed.com", "Northwind Talent: Talent Acquisition Specialist, Mumbai"),
    ], boards, []);
    expect(r.status).toBe("matched");
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].copies).toHaveLength(3);
    expect(r.groups[0].match).toBe("exact");
    expect(r.boards.every((b) => b.found)).toBe(true);
    expect(r.summary).toMatch(/One underlying listing across 3 copies/);
    expect(r.summary).toMatch(/publisher is not confirmed/);
  });

  it("separates another city, closed listings, no match and official copies", () => {
    const other = classifyListings(q, [h("naukri.com", "Talent Acquisition Specialist - Northwind Talent - Pune")], boards, []);
    expect(other.status).toBe("conflicting");
    expect(other.groups[0].differences[0]).toMatch(/Listed in Pune/);
    const closed = classifyListings(q, [h("naukri.com", "Talent Acquisition Specialist - Northwind Talent - Mumbai", "Northwind Talent. No longer accepting applications.")], boards, []);
    expect(closed.status).toBe("expired");
    const none = classifyListings(q, [h("naukri.com", "Data Engineer - Other Co - Mumbai", "Other Co")], boards, []);
    expect(none.status).toBe("no match");
    expect(none.groups).toEqual([]);
    const official = classifyListings(q, [{ ...h("naukri.com", "Talent Acquisition Specialist - Northwind Talent"), host: "careers.northwindtalent.in", url: "https://careers.northwindtalent.in/jobs/1" }], boards, ["northwindtalent.in"]);
    expect(official.groups[0].copies[0].official).toBe(true);
    expect(official.values).toContain("publisher:employer");
  });

  it("never treats personal profiles or company pages as listings", () => {
    const r = classifyListings(q, [
      { title: "Asha P. - Talent Acquisition Specialist - Northwind Talent", url: "https://in.linkedin.com/in/asha-p", content: "Northwind Talent, Mumbai", host: "in.linkedin.com" },
      { title: "Northwind Talent | LinkedIn", url: "https://www.linkedin.com/company/northwind-talent", content: "Talent Acquisition Specialist roles in Mumbai", host: "www.linkedin.com" },
    ], boards, []);
    expect(r.status).toBe("no match");
    expect(JSON.stringify(r)).not.toContain("/in/");
  });

  it("marks an inaccessible board search unavailable, not as no match", async () => {
    const res = by(await research(tavily((q, body) => (body.include_domains ? 503 : [])), { employer: "Infosys", role: "Analyst" }));
    expect(res.listings.status).toBe("unavailable");
    expect(res.website.status).toBe("matched");
  });
});

describe("Phase 14 · recruiters, contacts and domains", () => {
  it("a personal mailbox is one explainable concern that does not prove impersonation", () => {
    const text = "Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com or tcs.hr@gmail.com today.";
    const r = report(text);
    const contact = r.observations.filter((o) => o.section === "contact" && o.kind === "concern");
    expect(contact).toHaveLength(1);
    expect(contact[0].limitation).toMatch(/does not prove impersonation|Neither/);
    expect(r.questions[2].answer).toMatch(/^Unconfirmed/);
    expect(JSON.stringify(r.comparisons) + JSON.stringify(r.contacts)).not.toContain("tcs.hr@");
  });

  it("detects look-alikes and keeps recruiter authority unconfirmed on a domain match", () => {
    const look = report("Company: TCS\nInterview for the developer role. Contact hr@tcs-careers.com");
    expect(look.contacts.emails[0].verdict).toBe("look-alike");
    const match = report("Company: TCS\nInterview for the developer role. Contact hr@tcs.com");
    expect(match.contacts.emails[0].verdict).toBe("official");
    expect(match.observations.find((o) => o.id === "contact:domain-match")!.limitation).toMatch(/does not confirm/);
    expect(match.questions[2].answer).toMatch(/^Unconfirmed/);
  });

  it("compares against a researched domain for unlisted employers, never a simulated one", () => {
    const text = "Company: Northwind Talent\nInterview for the analyst role next week. Email jobs@northwind-hiring.com";
    const researched = { contact: { status: "matched" as const, values: ["northwindtalent.in"], sources: [src("northwindtalent.in")] }, website: { status: "matched" as const, sources: [src("northwindtalent.in")] } };
    const r = report(text, live(researched));
    expect(r.contacts.emails[0].verdict).toBe("different domain");
    expect(r.concern).toBe("Caution");
    const sim = report(text, live(researched, "simulated"));
    expect(sim.concern).toBe("No major warning signs detected");
  });

  it("flags messaging-only contact and masks phones", () => {
    const r = report("Company: Northwind Talent\nInterview for the sales role. Message us on WhatsApp 9876543210 to continue.");
    expect(r.observations.some((o) => o.id === "contact:messaging-only")).toBe(true);
    expect(r.concern).toBe("Caution");
    expect(r.contacts.phones[0]).toMatchObject({ masked: "+91 98••••••10", kind: "Indian mobile number" });
  });

  it("an unlisted role alone does not raise concern", () => {
    const text = "Company: Infosys\nInterview for the analyst role on Monday at our Pune office. Contact hr@infosys.com";
    const r = report(text, live({ website: { status: "matched", sources: [src("infosys.com", "Curated directory")] }, listings: { status: "no match" } }));
    expect(r.concern).toBe("No major warning signs detected");
    expect(r.questions[1].answer).toMatch(/Remains unconfirmed/);
  });
});

describe("Phase 15 · location, salary and experience", () => {
  it("normalizes equivalent monthly and annual pay", () => {
    expect(parsePay("Salary ₹25,000 per month")!.minAnnual).toBe(parsePay("CTC 3 LPA")!.minAnnual);
    expect(parsePay("Package: 4-6 LPA")).toMatchObject({ minAnnual: 400000, maxAnnual: 600000, period: "year" });
    expect(parsePay("Stipend Rs 40k/month plus incentives")).toMatchObject({ minAnnual: 480000, incentives: true });
    expect(describePay(parsePay("Salary ₹25,000 per month")!)).toBe("3 lakh a year (₹25,000 a month)");
    expect(parsePay("Pay ₹500 registration fee today")).toBeUndefined();
    expect(parsePay("Interview on Monday")).toBeUndefined();
    expect(parseExperience("0-2 yrs")).toMatchObject({ min: 0, max: 2 });
  });

  it("extracts locality, mode, relocation and client-site terms", () => {
    const d = extractDetails("Location: Mindspace, Malad West, Mumbai, Maharashtra\nOn-site role at client site. Relocation assistance provided.");
    expect(d).toMatchObject({ city: "Mumbai", locality: "Mindspace, Malad West", workMode: "On-site", clientSite: true, relocation: "Relocation support offered" });
  });

  it("never shows a location match without both values and allows remote and client sites", () => {
    const offices = (cities: string[]) => live({ offices: { status: "matched", values: cities, sources: [src("northwindtalent.in")] } });
    const row = (text: string, st = offices(["Mumbai", "Pune"])) => report(text, st).comparisons.find((c) => c.id === "location")!;
    expect(row("Company: Northwind Talent\nInterview for the analyst role next week.").result).toBe("Unknown");
    expect(row("Company: Northwind Talent\nAnalyst role, location: Pune. Interview next week.").result).toBe("Match");
    expect(row("Company: Northwind Talent\nAnalyst role in Chennai. Interview next week.").result).toBe("Different");
    expect(row("Company: Northwind Talent\nAnalyst role in Chennai at a client site. Interview next week.").result).toBe("Different (client site)");
    expect(row("Company: Northwind Talent\nRemote analyst role. Interview next week.").result).toBe("Not applicable");
    expect(row("Company: Northwind Talent\nAnalyst role in Pune. Interview next week.", local).result).toBe("Unknown");
    const salary = report("Company: Northwind Talent\nInterview for the analyst role next week.").comparisons.find((c) => c.id === "salary")!;
    expect(salary).toMatchObject({ advertised: "Undisclosed", sourced: "No licensed market data" });
  });
});

describe("Phase 16 · evidence-based summaries", () => {
  it("builds a cited local summary that passes validation", () => {
    for (const text of [
      "Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com and pay a registration fee of Rs. 2000.",
      "Company: Infosys\nInterview for the analyst role on Monday. Contact hr@infosys.com",
      "Hi",
    ]) {
      const r = report(text, live({ website: { status: "matched", sources: [src("infosys.com")] } }));
      const ids = new Set(r.observations.map((o) => o.id));
      expect(r.summary.source).toBe("local");
      expect(r.summary.sentences[0].text.startsWith(r.concern)).toBe(true);
      for (const s of r.summary.sentences) for (const c of s.cites) expect(ids.has(c)).toBe(true);
      expect(validateSummary(r.summary.sentences, { ...r, unconfirmed: [] }).ok).toBe(true);
    }
  });

  it("rejects invented citations, changed severity and contradictions, then falls back", () => {
    const r = report("Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com today.");
    const input = { ...r, unconfirmed: [] };
    const good = localSummary(input);
    const bad = (s: Sentence[]) => validateSummary(s, input).ok;
    expect(bad([{ kind: "verdict", text: r.concern + ". x.", cites: ["made-up"] }])).toBe(false);
    expect(bad([{ kind: "verdict", text: "No major warning signs detected. Fine.", cites: [] }])).toBe(false);
    expect(bad([{ kind: "verdict", text: r.concern + ". Impersonation confirmed.", cites: [] }])).toBe(false);
    expect(bad([
      { kind: "verdict", text: r.concern + ". Check.", cites: [] },
      { kind: "support", text: "There is no evidence of impersonation.", cites: [r.observations[0].id] },
      { kind: "concern", text: "The recruiter is impersonating TCS.", cites: [r.observations[0].id] },
    ])).toBe(false);
    expect(bad([{ kind: "support", text: "The company is large.", cites: [] }, ...good])).toBe(false);
    expect(chooseSummary(input, [{ kind: "verdict", text: "Safe job.", cites: [] }]).source).toBe("local");
    expect(chooseSummary(input, good).source).toBe("ai");
    expect(JSON.stringify(good)).not.toMatch(/impersonation (?:is )?confirmed|confirmed impersonation/i);
  });
});

describe("Phase 17 · one decision policy and evidence quality", () => {
  const positive = live({
    website: { status: "matched", sources: [src("tcs.com", "Curated directory")] },
    careers: { status: "matched", sources: [src("tcs.com", "Curated directory")] },
    profiles: { status: "matched", sources: [src("in.linkedin.com")] },
    press: { status: "matched", sources: [src("economictimes.indiatimes.com")] },
    contact: { status: "matched", values: ["tcs.com"] },
  });

  it("keeps critical requests high despite positive company evidence", () => {
    const r = report("Company: TCS\nYour job offer is ready. Share the OTP sent to your mobile to confirm.", positive);
    expect(r.concern).toBe("High concern");
    expect(r.evidence.label).not.toBe("Limited");
  });

  it("does not escalate duplicate evidence", () => {
    const once = report("Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com");
    const thrice = report("Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com, tcs.hr@gmail.com or TCS.HR@gmail.com");
    expect(thrice.concern).toBe(once.concern);
    expect(thrice.observations.filter((o) => o.kind === "concern")).toHaveLength(once.observations.filter((o) => o.kind === "concern").length);
  });

  it("conflicting live sources lead to caution, simulated ones do not", () => {
    const text = "Company: Northwind Talent\nInterview for the analyst role next week at our office.";
    expect(report(text, live({ careers: { status: "conflicting", sources: [src("a.example"), src("b.example")] } })).concern).toBe("Caution");
    expect(report(text, live({ careers: { status: "conflicting", sources: [src("a.example")] } }, "simulated")).concern).toBe("No major warning signs detected");
  });

  it("incomplete verification lowers coverage, not the decision", () => {
    const text = "Company: Infosys\nInterview for the analyst role on Monday. Contact hr@infosys.com";
    const done = report(text, positive);
    const failed = report(text, { state: "incomplete", reason: "unavailable" });
    expect(failed.concern).toBe(done.concern);
    expect(failed.coverage.completed).toBeLessThan(done.coverage.completed);
    expect(failed.coverage.applicable).toBe(done.coverage.applicable);
    expect(failed.evidence.label).toBe("Limited");
  });

  it("handles a real employer impersonated in a fictional scenario", () => {
    const text = "Company: Infosys\nCongratulations on your offer. Reply to infosys.careers.hr@gmail.com and send your Aadhaar today, urgently.";
    const r = report(text, positive);
    expect(r.concern).toBe("High concern");
    expect(r.questions[2].answer).toMatch(/^Unconfirmed/);
    expect(r.questions[3].tone).toBe("bad");
    expect(JSON.stringify(r.summary)).not.toMatch(/impersonation (?:is )?confirmed|confirmed impersonation/i);
  });

  it("uses the same decision in the report, summary and tracker", () => {
    for (const [text, st] of [
      ["Company: TCS\nInterview for the developer role. Reply to tcs.hr@gmail.com", local],
      ["Company: Northwind Talent\nInterview for the sales role. Message us on WhatsApp to continue.", local],
      ["Company: Northwind Talent\nInterview for the analyst role next week at our office.", live({ careers: { status: "conflicting", sources: [src("a.example")] } })],
      ["Company: Infosys\nInterview for the analyst role on Monday. Contact hr@infosys.com", positive],
      ["Pay a registration fee of Rs. 500", local],
    ] as const) {
      const r = report(text, st);
      expect(r.summary.sentences[0].text.startsWith(r.concern)).toBe(true);
      const job = attach(undefined, "Role", "Co", "interview", trackerResult(r), []);
      expect(job.currentConcern, text).toBe(r.concern);
    }
  });

  it("explains evidence quality by dimension without scores", () => {
    const r = report("Company: Infosys\nInterview for the analyst role on Monday. Contact hr@infosys.com", positive);
    expect(r.evidence.dimensions.map((d) => d.name)).toEqual(["Authority", "Relevance", "Freshness", "Independence", "Agreement"]);
    expect(JSON.stringify(r.evidence)).not.toMatch(/\d+\s*\/\s*100|score/i);
    expect(decide({ severities: [], ruleIds: [], conflicts: 0, sufficient: false })).toBe("Insufficient information");
  });
});

describe("Phase 18 · personalized actions, recovery and tracking", async () => {
  const { rankActions, noSituation } = await import("../src/domain/actions");
  const { plan, incidents } = await import("../src/domain/recovery");
  const { trackerSummary } = await import("../src/domain/report");
  const { openRules, stale } = await import("../src/domain/tracker");
  const fee = "Company: Infosys\nCongratulations on your offer. Pay a refundable onboarding deposit of Rs. 5000 today. Reply to infosys.hr.desk@gmail.com";

  it("puts recovery first once money has been paid", () => {
    const r = report(fee);
    const before = rankActions(r, { ...noSituation, stage: "offer" });
    expect(before[0].id).toBe("risk:fee");
    expect(before.some((a) => a.id === "verify:offer")).toBe(true);
    const after = rankActions(r, { ...noSituation, stage: "offer", paid: true });
    expect(after[0]).toMatchObject({ id: "recovery", incidents: [0] });
    expect(after[0].detail).toMatch(/bank or payment provider/);
    expect(after.some((a) => a.id === "risk:fee")).toBe(false);
    expect(after.length).toBeLessThanOrEqual(5);
  });

  it("ranks by stage and skips risks the user has already acted on", () => {
    const otp = report("Company: TCS\nYour interview is confirmed. Share the OTP sent to your mobile.");
    expect(rankActions(otp, { ...noSituation, stage: "interview" }).map((a) => a.id)).toEqual(["risk:secret", "verify:interview", "prevent"]);
    const shared = rankActions(otp, { ...noSituation, stage: "interview", credentials: true });
    expect(shared[0]).toMatchObject({ id: "recovery", incidents: [3] });
    expect(shared.some((a) => a.id === "risk:secret")).toBe(false);
    const docs = report("Company: TCS\nInterview for the developer role. Send your Aadhaar and PAN card today.");
    expect(rankActions(docs, { ...noSituation, stage: "onboarding" }).map((a) => a.id)).toEqual(expect.arrayContaining(["risk:documents", "verify:onboarding"]));
  });

  it("adapts recovery to India with the reference steps and no US identity steps", () => {
    expect(incidents[5]).toMatch(/send some back/);
    const all = plan([0, 1, 2, 3, 5]).join(" ");
    expect(all).toMatch(/Stop replying and block the contact on every channel/);
    expect(all).toMatch(/Aadhaar shared: lock your biometrics/);
    expect(all).toMatch(/free annual credit report/);
    expect(all).not.toMatch(/SSN|Social Security|IdentityTheft|FTC|IC3|credit freeze/i);
    expect(plan([5]).join(" ")).toMatch(/Do not spend, withdraw or forward money/);
    const paid = plan([0, 5]);
    expect(paid[0]).toMatch(/bank/);
    expect(paid[1]).toMatch(/1930/);
  });

  it("escalates a later deposit immediately and shows repeated evidence once", () => {
    const ordinary = report("Company: Infosys\nYour interview for the analyst role is on Friday. Contact hr@infosys.com");
    let job = attach(undefined, "Analyst", "Infosys", "interview", trackerResult(ordinary), [], trackerSummary(ordinary));
    expect(job.currentConcern).toBe("No major warning signs detected");
    const bad = report(fee);
    job = attach(job, "", "", "offer", trackerResult(bad), [], trackerSummary(bad));
    expect(job.currentConcern).toBe("High concern");
    const again = report(fee);
    job = attach(job, "", "", "offer", trackerResult(again), [], trackerSummary(again));
    expect(job.entries[2].repeated).toEqual(expect.arrayContaining(["fee", "impersonation"]));
    expect(openRules(job).filter((id) => id === "fee")).toHaveLength(1);
    const clean = report("Company: Infosys\nThanks. HR will call you. Contact hr@infosys.com");
    job = attach(job, "", "", "offer", trackerResult(clean), [], trackerSummary(clean));
    expect(job.currentConcern).toBe("High concern");
  });

  it("keeps research text and identifiers out of history and flags stale checks", () => {
    const r = report(fee);
    const job = attach(undefined, "Offer", "Infosys", "offer", trackerResult(r), [], trackerSummary(r));
    const saved = JSON.stringify(job);
    expect(saved).not.toMatch(/infosys\.hr\.desk|@gmail|5000|Rs\./);
    expect(job.entries[0].deepScan).toMatchObject({ evidence: r.evidence.label, policy: "2.0" });
    expect(stale(job)).toBe(false);
    expect(stale(job, Date.now() + 8 * 86400000)).toBe(true);
  });
});
