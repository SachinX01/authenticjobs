import { expect, it } from "vitest";
import { buildReport } from "../src/domain/report";
import { scan } from "../src/domain/scan";
import { indiaBoards, indianBoard, jobPage } from "../src/domain/listings";
import { parsePay } from "../src/domain/salary";
import { evidenceRecord, verdictText } from "../src/domain/verdict";

const report = (text: string) =>
  buildReport(scan(text), text, {
    state: "incomplete",
    reason: "not configured",
  });

it("normalizes and deduplicates Indian mobiles without reading IDs or foreign numbers", () => {
  const text =
    "Call (+91) 98765-43210, 0091 9876543210, 09876543210 or +91-98765 43210. Aadhaar 889987654321. US +1 6785550123.";
  expect(scan(text).extractedSummary.Phone).toEqual(["+919876543210"]);
  expect(report(text).contacts.phones[0].masked).toBe("+91 98••••••10");
});

it.each(indiaBoards)(
  "checks $platform on exact domains and subdomains",
  ({ host, platform }) => {
    expect(indianBoard("www." + host)?.platform).toBe(platform);
    expect(indianBoard(host + ".example")).toBeUndefined();
    expect(
      scan("https://" + host + ".example/jobs/1", true).findings[0].ruleId,
    ).toBe("domain");
    expect(indianBoard("fake" + host)).toBeUndefined();
    expect(
      scan("https://www." + host + "/jobs/1", true, "TCS").findings,
    ).toEqual([]);
  },
);

it("recognizes Internshala internship details", () => {
  expect(
    jobPage("https://internshala.com/internship/detail/software-intern123"),
  ).toBe(true);
});

it("flags requests while respecting safety warnings", () => {
  const r = report(
    "Pay via UPI. Send your Aadhaar and PAN. Share your UPI PIN and OTP.",
  );
  expect(r.scan.findings.map((f) => f.ruleId).sort()).toEqual([
    "documents",
    "fee",
    "secret",
  ]);
  expect(r.concern).toBe("High concern");
  expect(
    scan("Never pay by UPI. Do not share your Aadhaar, PAN or OTP.").findings,
  ).toEqual([]);
  expect(scan("Approve the UPI collect request").findings[0].ruleId).toBe(
    "fee",
  );
  expect(scan("PAN required").findings[0].ruleId).toBe("documents");
});

it("compares INR monthly and LPA ranges only in covered roles", () => {
  expect(parsePay("4.5–6 LPA")).toMatchObject({
    minAnnual: 450000,
    maxAnnual: 600000,
  });
  expect(parsePay("INR 4.5 lakhs per annum")?.minAnnual).toBe(450000);
  expect(parsePay("₹500 registration fee")).toBeUndefined();
  const text =
    "Role: Software Engineer\nExperience: 1-2 years\nSalary: INR 90,000 per month";
  const pay = (s: string) =>
    report(s).comparisons.find((c) => c.id === "salary");
  expect(pay(text)).toMatchObject({ benchmark: true, result: "Above range" });
  expect(
    pay(text.replace("Software Engineer", "Sales Manager"))?.benchmark,
  ).toBeUndefined();
});

it("shares only a short verdict and keeps evidence private by default", () => {
  const text =
    "Company: Secretco\nSend 678945 OTP to hr@secretco.example. Pay via UPI to secretco@upi. Call +91 9876543210.";
  const r = report(text);
  expect(verdictText(r)).toContain("High concern");
  expect(verdictText(r)).toContain("Hiring at Secretco");
  expect(verdictText(r)).not.toMatch(/1930|cybercrime\.gov\.in/);
  expect(verdictText(r).length).toBeLessThan(410);
  expect(JSON.stringify(evidenceRecord(r))).not.toMatch(
    /678945|hr@secretco|secretco@upi|9876543210/i,
  );
  expect(evidenceRecord(r, text).scannedText).toBe(text);
});

it("identifies the hiring and excludes sensitive edits", () => {
  const r = report("Company: TCS\nRole: Software Engineer\nLocation: Pune");
  expect(verdictText(r)).toContain("Software Engineer at TCS · Pune");
  r.details.role = "OTP 123456";
  r.details.city = "hr@example.com";
  r.scan.extractedSummary.Company = ["9876543210"];
  expect(verdictText(r)).toContain("Job details unavailable");
  expect(verdictText(r)).not.toMatch(/123456|example|9876543210/);
});
