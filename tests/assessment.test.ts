import { it, expect } from "vitest";
import { scan } from "../src/domain/scan";
import { attach } from "../src/domain/tracker";
import { advise, options } from "../src/domain/advice";
it.each([
  "For this job interview please pay Rs. 500 to book your seat.",
  "To accept this job offer, share your one-time code with HR.",
  "Send your one time code",
  "Registration fee: NIL. Pay Rs. 500 for training.",
  "Pay Rs. 0.50 to reserve a seat",
])("retains an explicit demand %s", (s) => {
  const r = scan(s);
  expect(r.concernLevel).toBe("High concern");
  for (const f of r.findings)
    expect(s.slice(f.start, f.end)).toBe(f.evidenceExcerpt);
});
it.each([
  "Your interview is confirmed. Registration fee: NIL.",
  "Interview fee is zero",
  "Training fee: Rs. 0",
  "Pay ₹0 for registration",
  "Never share your one-time code",
  "Official government examination fee: Rs. 500",
])("distinguishes context %s", (s) => expect(scan(s).findings).toHaveLength(0));
it("does not promote a contact domain to employer", () => {
  const r = scan("Company: Unknown Co. Email hr@wipro.com");
  expect(r.extractedSummary.Company).toEqual(["Unknown Co"]);
  expect(r.checks["Employer listing"]).toBe("unknown");
  expect(scan("hr@wipro.com").extractedSummary.Company).toEqual([]);
  expect(scan("Wipro or Infosys").extractedSummary.Company).toEqual([]);
});
it("leaves unsupported checks unknown", () =>
  expect(scan("Hi").completedChecks).toBe(0));
it("corroborates an immediate sensitive request with a suspicious address", () => {
  const r = scan("Wipro. Send Aadhaar immediately to hr@wipro.com.example");
  expect(r.concernLevel).toBe("High concern");
  expect(attach(undefined, "Role", "", "applied", r, []).currentConcern).toBe(
    r.concernLevel,
  );
  expect(scan("Send Aadhaar immediately").concernLevel).toBe("Caution");
});
it("offers guidance at all stages without collecting actual details", () => {
  for (const request of options)
    for (const stage of [
      "Discovered",
      "Applied",
      "Interview",
      "Offer",
      "Onboarding",
    ])
      for (const verified of [true, false]) {
        const lines = advise(request, stage, verified);
        expect(lines.length).toBeGreaterThanOrEqual(2);
        if (request === options[5]) expect(lines[0]).toContain("do not share");
        if (request === options[2]) expect(lines[0]).toContain("official exam");
      }
});

it("detects a sent phone code without treating application codes as secrets", () => {
  expect(scan("Tell us the code sent to your mobile").concernLevel).toBe(
    "High concern",
  );
  expect(scan("Never share the code sent to your phone").findings).toHaveLength(
    0,
  );
  expect(
    scan("Send the job reference code for your application").findings,
  ).toHaveLength(0);
});
