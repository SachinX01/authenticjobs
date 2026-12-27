import { describe, expect, it } from "vitest";
import { cleanExtractedPost } from "../server/extract";
import { buildReport, extractDetails } from "../src/domain/report";
import { extract, scan } from "../src/domain/scan";

// Page shapes returned for LinkedIn posts, with names and addresses replaced.
const url = "https://lnkd.in/p/example";
const signup = (tag: string) =>
  "[#" + tag + "](https://www.linkedin.com/signup/cold-join?session_redirect=x&trk=public_post-text)";
const fetched = (page: string) => url + "\n\n" + cleanExtractedPost(page, url).text;
const header = "# Asha Rao's Post\n\n![View profile for Asha Rao]()\n\n";

describe("reading fetched LinkedIn pages", () => {
  const muthoot =
    header +
    "\ud83d\udce2 Muthoot Finance is Hiring | MIS / Product Executive\nJoin our team in Mumbai.\n" +
    "Share resumes at:\n[jobs@example.com](mailto:jobs@example.com?trk=public_post-text)\n" +
    signup("MuthootFinance") + " " + signup("Hiring");

  it("finds the headline below the page header without a role label", () => {
    const text = fetched(muthoot);
    expect(extract(text).Company).toEqual(["Muthoot Finance"]);
    expect(extractDetails(text).role).toBe("MIS / Product Executive");
  });

  it("removes hashtag links and duplicate email addresses", () => {
    const fields = extract(fetched(muthoot));
    expect(fields.Email).toEqual(["jobs@example.com"]);
    expect(fields.URL).toEqual([url]);
  });

  it("reads hyphenated labels and a 'Hiring:' headline", () => {
    const text = fetched(
      header +
        signup("We") + "'re Hiring: HR Associate \ud83d\udce2\nCompany- Bajaj life insurance company limited\n" +
        "Location- Mumbai, Sion\nAbout the Role-\nWe are looking for a proactive HR Associate to support operations.",
    );
    expect(extract(text).Company).toEqual(["Bajaj life insurance company limited"]);
    expect(extractDetails(text)).toMatchObject({ role: "HR Associate", city: "Mumbai" });
  });

  it("keeps application form links", () => {
    const page = header + "We are hiring. Apply using [this form](https://forms.gle/example) before Friday.";
    expect(cleanExtractedPost(page, url).text).toContain("https://forms.gle/example");
  });

  const clean = "Company: Infosys\nRole: Analyst\nInterview for the analyst role. Send your resume to hr@infosys.com";

  it("does not warn about the LinkedIn link a post was read from", () => {
    const text = url + "\n\n" + clean;
    const result = scan(text);
    expect(result.findings).toEqual([]);
    expect(buildReport(result, text, { state: "incomplete", reason: "declined" }).concern).toBe(
      scan(clean).concernLevel,
    );
  });

  it("still warns about a look-alike link", () => {
    const result = scan("https://infosys-careers.com/job\n\n" + clean);
    expect(result.findings.map((f) => f.ruleId)).toContain("impersonation");
  });
});
