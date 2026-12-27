import { expect, it } from "vitest";
import { redact } from "../server/whatsapp-live.mjs";
import { extractDetails } from "../src/domain/report.ts";
import { whatsappReply } from "../server/whatsapp.mjs";
it("does not truncate comma-grouped amounts or show typed financial details", () => {
  const offer = "Salary Rs 45,000 per month. Pay Rs 2,500 training fee.";
  expect(redact(offer)).toBe(offer);
  expect(
    redact("Send password samplePrivate and card expiry 12/29."),
  ).not.toMatch(/samplePrivate|12\/29/);
});
const sample =
  "Congratulations! You have been selected for a Software Developer position at TCS with 12 LPA salary. No interview required. Pay Rs 2500 registration fees within 30 minutes.";
it.each([
  [sample, "Software Developer"],
  [sample.replace("a Software", "a\nSoftware"), "Software Developer"],
  [
    "Selected for the position of Senior Data Analyst at TCS",
    "Senior Data Analyst",
  ],
  [
    "Shortlisted for a Customer Support Executive role",
    "Customer Support Executive",
  ],
  ["You have been hired as a UX Designer in Pune", "UX Designer"],
  ["You have been selected for an interview tomorrow.", ""],
  [
    "You have been offered the role of Project Manager at TCS",
    "Project Manager",
  ],
  [
    "Company: Example\nRole: Developer\nYou are selected for an Analyst role",
    "Developer",
  ],
])("reads recruitment wording in %s", (s, role) =>
  expect(extractDetails(s).role).toBe(role),
);
it("keeps stated payment and timeline while protecting private numbers", () => {
  expect(redact(sample)).toBe(sample);
  expect(whatsappReply(sample)).toContain("Software Developer");
  expect(whatsappReply(sample)).toContain("High concern");
  const privateText =
    "Mail a@example.test. Phone +1 (202) 555-0142. Aadhaar 2345-6789-1234. PAN ABCDE1234F. UPI user@bank. OTP 876543. Card 4111 1111 1111 1111 CVV 432. Password: sampleSecret";
  expect(redact(privateText)).not.toMatch(/@|\d|ABCDE|sampleSecret/);
});
