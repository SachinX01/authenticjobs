import { expect, it } from "vitest";
import { scan } from "../src/domain/scan";
import { buildReport, extractDetails, mask } from "../src/domain/report";
import type { ResearchCheck, ResearchResponse } from "../src/domain/research";
import { checkIds } from "../src/domain/research";
import type { ResearchState } from "../src/services/research";

// All employers, contacts and research responses here are synthetic.
const local: ResearchState = { state: "incomplete", reason: "not configured" };
const response = (
  mode: "simulated" | "live",
  overrides: Partial<Record<ResearchCheck["id"], Partial<ResearchCheck>>> = {},
): ResearchResponse => ({
  requestId: "00000000-0000-4000-8000-000000000000",
  provider: "fixture",
  mode,
  complete: true,
  usage: { calls: 1, perScanCap: 6, monthlyRemaining: null },
  checks: checkIds.map((id) => ({
    id,
    status: "no match",
    summary: "Nothing found in checked sources.",
    sources: [],
    checkedAt: "2026-12-27T00:00:00.000Z",
    ...overrides[id],
  })),
});
const src = (host: string, publisher = host) => ({
  title: "Source",
  url: "https://" + host + "/page",
  publisher,
  checkedAt: "2026-12-27",
});

it("clean-looking post keeps external checks unknown until performed", () => {
  const text =
    "Company: Infosys\nYour job interview for the Analyst role is on Friday in Pune. Work from office. Contact hr@infosys.com";
  const r = buildReport(scan(text), text, local);
  expect(r.concern).toBe("No major warning signs detected");
  expect(r.incomplete).toBe(true);
  expect(r.research.items.every((i) => i.status === "not checked")).toBe(true);
  expect(r.research.missing).toHaveLength(checkIds.length);
  expect(r.coverage.completed).toBeLessThan(r.coverage.applicable);
  expect(r.coverage.completed).toBe(scan(text).completedChecks);
  expect(r.evidence.label).toBe("Limited");
  const c = Object.fromEntries(r.comparisons.map((x) => [x.id, x]));
  expect(c.contact.result).toBe("Match");
  expect(c.location).toMatchObject({ advertised: "Pune", sourced: "Not checked", result: "Unknown" });
  expect(c.workMode.advertised).toBe("On-site");
  expect(c.salary).toMatchObject({ advertised: "Undisclosed", result: "Undisclosed" });
  expect(r.questions[2].answer).toMatch(/^Unconfirmed/);
  expect(r.questions).toHaveLength(5);
});

it("unknown employer with simulated research does not count simulated results", () => {
  const text =
    "Company: Northwind Talent\nHiring a Talent Acquisition Specialist in Mumbai. Apply by email.";
  const s = scan(text);
  const r = buildReport(
    s,
    text,
    {
      state: "complete",
      response: response("simulated", {
        website: { status: "matched", sources: [src("northwind-talent.example")] },
        offices: { status: "matched", values: ["Mumbai"] },
      }),
    },
  );
  expect(r.employer).toBeUndefined();
  expect(r.research.mode).toBe("simulated");
  expect(r.research.items.every((i) => i.origin === "simulated")).toBe(true);
  expect(r.coverage.completed).toBe(s.completedChecks);
  expect(r.evidence.label).toBe("Limited");
  expect(r.evidence.reasons[0]).toMatch(/simulated/);
  expect(r.questions[0].answer).toMatch(/Simulated/);
  const location = r.comparisons.find((x) => x.id === "location")!;
  expect(location).toMatchObject({ result: "Match", simulated: true });
  expect(r.checks.find((x) => x.label === "Official website")!.status).toBe(
    "Matched (simulated)",
  );
});

it("groups one personal, off-domain address into a single contact finding", () => {
  const text =
    "Company: TCS\nInterview for the developer role. Reply to tcs.hiring@gmail.com with your resume.";
  const s = scan(text);
  // One address is one finding, even though it is both personal and off-domain.
  expect(s.findings.map((f) => f.ruleId)).toEqual(["impersonation"]);
  const r = buildReport(s, text, local);
  const contact = r.observations.filter((o) => o.section === "contact" && o.kind === "concern");
  expect(contact).toHaveLength(1);
  expect(contact[0].excerpt).toBe("tc•••@gmail.com");
  expect(JSON.stringify(r.comparisons)).not.toContain("tcs.hiring@");
  expect(r.comparisons.find((x) => x.id === "contact")!.result).toBe("Personal mailbox");
  expect(r.questions[3].tone).toBe("bad");
  expect(r.questions[2].answer).toMatch(/^Unconfirmed/);
});

it("limited URL input leaves comparisons unknown", () => {
  const url = "https://careers.unknown.example/jobs/1";
  const r = buildReport(scan(url, true), url, local);
  expect(r.scan.limitations.join(" ")).toMatch(/Content not inspected/);
  for (const c of r.comparisons.filter((x) => x.id !== "salary"))
    expect(c.result).toBe("Unknown");
  expect(r.concern).toBe("Insufficient information");
});

it("a critical request is urgent and drives the next action", () => {
  const text = "Your job offer is ready. Share the OTP sent to your mobile to confirm.";
  const r = buildReport(scan(text), text, { state: "pending" });
  expect(r.concern).toBe("High concern");
  expect(r.urgent[0].id).toBe("rule:secret");
  expect(r.nextAction).toMatch(/Do not share/);
  expect(r.strongest).toMatch(/Credential request/);
  expect(r.research.items.every((i) => i.status === "pending")).toBe(true);
  expect(r.coverage.completed).toBeLessThan(r.coverage.applicable);
});

it("counts live completed lookups only and requires both values for a match", () => {
  const text = "Company: Northwind Talent\nRole: Analyst\nLocation: Delhi. 2-4 years experience.";
  const s = scan(text);
  const r = buildReport(s, text, {
    state: "incomplete",
    reason: "partial",
    response: response("live", {
      website: { status: "matched", sources: [src("a.example", "A")] },
      profiles: { status: "matched", sources: [src("b.example", "B")] },
      careers: { status: "conflicting", sources: [src("a.example"), src("c.example")] },
      platform: { status: "unavailable" },
      offices: { status: "matched", values: ["Chennai"], sources: [src("a.example")] },
      listings: { status: "matched", values: ["experience:2–4 years"], sources: [src("d.example")] },
    }),
  });
  // 9 research checks: 8 completed (incl. one conflict), 1 unavailable.
  expect(r.coverage.applicable - s.applicableChecks).toBe(9);
  expect(r.coverage.completed - s.completedChecks).toBe(8);
  expect(r.research.missing).toEqual(["Recruitment platform"]);
  expect(r.incomplete).toBe(true);
  expect(r.evidence.label).toBe("Moderate");
  expect(r.observations.find((o) => o.id === "research:careers")!.kind).toBe("conflict");
  const c = Object.fromEntries(r.comparisons.map((x) => [x.id, x]));
  expect(c.location).toMatchObject({ advertised: "New Delhi", sourced: "Chennai", result: "Different" });
  expect(c.experience).toMatchObject({ advertised: "2–4 years", result: "Match" });
  expect(c.workMode.result).toBe("Unknown");
});

it("reports a different location only when both values exist", () => {
  const text = "Company: Northwind Talent\nHiring in Pune for an on-site role.";
  const r = buildReport(scan(text), text, {
    state: "complete",
    response: response("live", { offices: { status: "matched", values: ["Mumbai"], sources: [src("a.example")] } }),
  });
  expect(r.comparisons.find((x) => x.id === "location")).toMatchObject({
    advertised: "Pune",
    sourced: "Mumbai",
    result: "Different",
  });
});

it("keeps observation IDs stable across rebuilds", () => {
  const text = "Pay a registration fee of Rs. 500 today. Contact hr@gmail.com";
  const s = scan(text);
  const ids = (st: ResearchState) => buildReport(s, text, st).observations.map((o) => o.id);
  expect(ids(local)).toEqual(ids(local));
  expect(ids(local)).toContain("rule:fee");
  expect(buildReport(s, text, local).id).toBe(s.id);
});

it("extracts editable details without private values", () => {
  expect(extractDetails("Role: Talent Acquisition Specialist\nJob ID: NW-2041, Bangalore, hybrid, freshers")).toMatchObject({
    role: "Talent Acquisition Specialist",
    vacancyId: "NW-2041",
    city: "Bengaluru",
    workMode: "Hybrid",
    experience: "Freshers",
  });
  expect(extractDetails("Role: call 9876543210").role).toBe("");
  expect(mask("+919876543210")).toBe("+91 98••••••10");
});
