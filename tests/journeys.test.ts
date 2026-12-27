import { expect, it } from "vitest";
import { scan } from "../src/domain/scan";
import { attach, verify, openRules, clean } from "../src/domain/tracker";
import { plan } from "../src/domain/recovery";
import { directory } from "../src/services/directory";
import { permitted } from "../src/components/Official";
it("retains serious findings and deduplicates repeat scans", () => {
  const ordinary = scan(
    "Your job interview is scheduled for Tuesday at our office.",
  );
  const bad =
    "Wipro onboarding deposit requested. Contact private@wipro.com.fake.test";
  let job = attach(undefined, "Developer", "Wipro", "interview", ordinary, []);
  expect(job.currentConcern).toBe("No major warning signs detected");
  for (const text of [
    bad,
    bad,
    "Your job interview is scheduled for Tuesday at our office.",
  ])
    job = attach(job, "", "", "offer", scan(text), []);
  expect(openRules(job)).toEqual(["fee", "impersonation"]);
  expect(job.entries[2].repeated).toContain("fee");
  expect(job.currentConcern).toBe("High concern");
  expect(JSON.stringify(job)).not.toContain("private@");
  expect(() => verify(job, "fee", "Overridden", "self", "test")).toThrow();
  expect(() => verify(job, "fee", "Resolved with evidence", "", "")).toThrow();
  expect(() =>
    verify(job, "fee", "Resolved with evidence", "1234567890", "self"),
  ).toThrow();
  job = verify(
    job,
    "fee",
    "Resolved with evidence",
    "Official desk",
    "Corrected letter",
  );
  expect(job.currentConcern).toBe("Caution");
  expect(openRules(attach(job, "", "", "offer", scan(bad), []))).toContain(
    "fee",
  );
});
it("limits persistent fields", () =>
  expect(
    clean("secret@fake.com 9000000000 https://fake.com otp:123"),
  ).not.toMatch(/fake|9000|123/));
it("prioritizes recovery and merges shared actions", () => {
  const list = plan([3, 0, 2, 1]);
  expect(list[0]).toContain("bank");
  expect(list[1]).toContain("1930");
  expect(list.filter((s) => s.includes("Review account"))).toHaveLength(1);
});
it("uses curated links only", () => {
  for (const e of directory) {
    expect([e.website, e.careersUrl, ...e.sourceUrls].every(permitted)).toBe(
      true,
    );
    const result = scan(
      e.name +
        (e.officialDomains.length ? " hr@" + e.officialDomains[0] : "") +
        " " +
        e.careersUrl,
      false,
      e.name,
    );
    if (!e.officialDomains.length)
      expect(
        scan("hr@fiction.example", false, e.name).checks["Domain warning"],
      ).toBe("unknown");
    expect(result.checks["Recruiter identity"]).toBe("unknown");
    expect(result.checks["Domain warning"]).toBe("no issue observed");
  }
  for (const link of [
    "javascript:foo",
    "https://www.tcs.com.evil.test",
    "http://www.infosys.com",
    "https://name@cybercrime.gov.in",
  ])
    expect(permitted(link)).toBe(false);
});
