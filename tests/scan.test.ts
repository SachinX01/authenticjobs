import { it, expect } from "vitest";
import { scan, extract, host, compare, validate } from "../src/domain/scan";
import { options, advise } from "../src/domain/advice";
import examples from "../src/data/examples.json";
import { search } from "../src/services/directory";
it.each([
  "Pay ₹500",
  "Pay a registration fee",
  "Send your OTP",
  "provide PIN",
  "Share password",
  "CVV required",
  examples.message,
])("high concern %s", (text) => {
  const r = scan(text);
  expect(r.concernLevel).toBe("High concern");
  expect(r.completedChecks).toBeLessThan(r.applicableChecks);
  for (const f of r.findings)
    expect(text.slice(f.start, f.end)).toBe(f.evidenceExcerpt);
});
it.each([
  "No registration fee",
  "Never pay a training fee",
  "Do not share your OTP",
  'Warning: "send OTP"',
  "Pay ₹500 for the official government exam fee",
  "Salary ₹50000",
])("context %s", (text) => expect(scan(text).findings).toHaveLength(0));
it("deduplicates repeated requests", () =>
  expect(scan("send OTP. Send OTP").findings).toHaveLength(1));
it("distinguishes missing checks", () => {
  expect(scan("Hi").concernLevel).toBe("Insufficient information");
  expect(
    scan(
      "We invite you for a job interview on Monday at our office. No fee is required.",
    ).concernLevel,
  ).toBe("No major warning signs detected");
  expect(scan("person@gmail.com").concernLevel).toBe("Caution");
  expect(scan("Company: Unlisted").checks["Employer listing"]).toBe("unknown");
  const r = scan("https://unlisted.example", true);
  expect(r.completedChecks).toBe(0);
  expect(r.applicableChecks).toBe(4);
  expect(r.limitations.join(" ")).toContain("Content not inspected");
});
it("checks synthetic domain boundaries", () => {
  const domains = ["fiction.example", "jobs.fiction.example"];
  expect(compare("FICTION.example.", domains)).toBe("match");
  expect(compare("jobs.fiction.example", domains)).toBe("match");
  for (const d of [
    "other.fiction.example",
    "fiction.example.evil.com",
    "ficti0n.example",
    "notfiction.example",
  ])
    expect(compare(d, domains)).not.toBe("match");
  expect(host("bücher.example")).toBe("xn--bcher-kva.example");
  expect(scan(examples.url, true).concernLevel).toBe("Caution");
  expect(search("tcs")).toEqual(search("Tata Consultancy Services"));
  expect(search("Tata").map((e) => e.id)).toEqual(
    expect.arrayContaining(["tcs", "tatasteel"]),
  );
});
it("rejects invalid inputs", () => {
  for (const s of [
    "",
    "javascript:alert(1)",
    "file:///etc",
    "https://u@host.test",
    "data:text/html,test",
  ])
    expect(validate(s, true)).toBeTruthy();
  expect(validate("x".repeat(30001), false)).toBeTruthy();
});
it("extracts contacts and payment context", () => {
  const fields = extract(
    "Recruiter: Priya\nCompany: Fiction\nPhone 9876543210. Registration fee ₹500 via test@upi. Salary 5 LPA. Send Aadhaar. Visit https://fiction.example or hr@fiction.example",
  );
  for (const key of [
    "Company",
    "Recruiter",
    "Phone",
    "Purpose",
    "Amount",
    "Payment ID",
    "Salary",
    "Documents",
    "URL",
    "Email",
  ])
    expect(fields[key].length).toBeGreaterThan(0);
});
it("tailors advice", () => {
  expect(advise(options[5], "Offer", true)[0]).toContain("do not share");
  expect(advise(options[2], "Applied", false)[0]).toContain("official exam");
  expect(advise(options[3], "Applied", true)).not.toEqual(
    advise(options[3], "Onboarding", true),
  );
});

it.each([
  "No registration fee but pay ₹500",
  "Never share OTP. Send your PIN",
  "No interview and pay ₹900",
  "No fees, send CVV",
])("keeps independent demands: %s", (text) =>
  expect(scan(text).concernLevel).toBe("High concern"),
);
it("does not mistake employer pay for a fee", () =>
  expect(scan("We pay ₹50000 monthly").findings).toHaveLength(0));
it("ignores job URL path text", () =>
  expect(
    scan("https://fiction.example/pay-registration-fee", true).findings,
  ).toHaveLength(0));
it.each([
  "Send Aadhaar before interview",
  "Last chance",
  "Guaranteed job",
  "No interview",
])("detects contextual signals: %s", (text) =>
  expect(scan(text).concernLevel).toBe("Caution"),
);
