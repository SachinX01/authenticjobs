import { describe, expect, it } from "vitest";
import { findAuthorPosts, findPoster } from "../server/extract";
import { posterEvidence } from "../src/domain/poster";
import { postDate, readProfile, relatedPosts } from "../server/tavily";
import { buildReport } from "../src/domain/report";
import { scan } from "../src/domain/scan";
import { validateRequest, validateResponse } from "../src/domain/research";

const hit = (path: string, title: string, publishedAt = "2026-12-01") => ({
  title,
  url: "https://www.linkedin.com" + path,
  content: "",
  host: "www.linkedin.com",
  publishedAt,
});
const find = (hits: ReturnType<typeof hit>[], by: "company" | "recruiter" = "company") =>
  relatedPosts(hits, ["Acme Finance"], by, "Asha Rao", "2026-12-27T00:00:00Z").map((p) => p.title);

describe("related public posts", () => {
  it("keeps hiring posts and job pages that name the company in full", () => {
    expect(
      find([
        hit("/posts/a", "Acme Finance is hiring analysts"),
        hit("/posts/b", "Acme FinCorp is hiring analysts"),
        hit("/in/someone", "Hiring lead at Acme Finance"),
        hit("/posts/c", "Acme Finance annual day"),
        { ...hit("/posts/d", "Other Co is hiring"), content: "Alumni of Acme Finance welcome" },
        hit("/jobs/view/1", "Acme Finance job: Accounts Intern"),
      ]),
    ).toEqual(["Acme Finance is hiring analysts", "Acme Finance job: Accounts Intern"]);
  });

  it("requires a recruiter post to name both the recruiter and the company", () => {
    expect(
      find(
        [
          hit("/posts/a", "Asha Rao: we are hiring at Acme Finance"),
          hit("/posts/b", "Asha Rao: we are hiring at Other Co"),
          hit("/posts/c", "Ravi: hiring at Acme Finance"),
          hit("/jobs/view/1", "Asha Rao Acme Finance job"),
        ],
        "recruiter",
      ),
    ).toEqual(["Asha Rao: we are hiring at Acme Finance"]);
  });

  it("returns at most three, newest first", () => {
    const hits = [1, 2, 3, 4].map((n) => hit("/posts/" + n, "Acme Finance hiring " + n, "2026-12-0" + n));
    expect(find(hits)).toEqual(["Acme Finance hiring 4", "Acme Finance hiring 3", "Acme Finance hiring 2"]);
  });

  const requestId = "123e4567-e89b-42d3-a456-426614174000";

  it("accepts a recruiter name and rejects private values", () => {
    const check = (recruiter: string) => validateRequest({ requestId, employer: "Acme Finance", recruiter }).ok;
    expect(check("Asha Rao")).toBe(true);
    expect(check("asha@example.com")).toBe(false);
    expect(check("9876543210")).toBe(false);
  });

  it("drops malformed posts from a response", () => {
    const result = validateResponse(
      {
        requestId,
        mode: "live",
        checks: [],
        posts: [{ by: "company", url: "https://www.linkedin.com/posts/a" }, { by: "nobody", url: "x" }, null],
      },
      requestId,
    );
    expect(result.ok && result.value.posts).toHaveLength(1);
  });
});

describe("the person who posted", () => {
  const signIn = "[sign in](https://www.linkedin.com/signup?session_redirect=https%3A%2F%2Fwww%2Elinkedin%2Ecom%2Fposts%2Fasha-rao-12a_hiring-activity-1)";
  const page = "![View profile for Asha Rao]()\n\nWe are hiring.\n" + signIn;

  it("is found from a full post link and from a short link's page", () => {
    const expected = { name: "Asha Rao", profile: "asha-rao-12a" };
    expect(findPoster(page, "https://lnkd.in/p/abc")).toEqual(expected);
    expect(findPoster("![View profile for Asha Rao]()", "https://www.linkedin.com/posts/asha-rao-12a_hiring-share-1/")).toEqual(expected);
  });

  it("is not guessed when the name and link disagree", () => {
    expect(findPoster(page.replace("Asha Rao", "Ravi Kumar"), "https://lnkd.in/p/abc")).toBeUndefined();
  });

  const profile = (employer: string) =>
    "# Asha Rao\n\n**Headline:** Talent Acquisition | HR\n**Location:** Pune\n\n## Experience\n" +
    "- **Talent Acquisition - HR** at " + employer + " (Jun 2025 to present)\n- **Intern** at Acme Finance (2023 to 2024)";

  it("compares the current employer on the profile with the company", () => {
    expect(readProfile(profile("Acme Finance Ltd."), ["Acme Finance"])).toEqual({
      name: "Asha Rao",
      title: "Talent Acquisition - HR",
      employer: "Acme Finance Ltd.",
      status: "listed",
      recruits: true,
    });
    expect(readProfile(profile("Other Agency"), ["Acme Finance"]).status).toBe("different");
    expect(readProfile("# Asha Rao", ["Acme Finance"]).status).toBe("unreadable");
  });

  it("accepts a profile name ending in digits", () => {
    const requestId = "123e4567-e89b-42d3-a456-426614174000";
    const check = (posterProfile: string) => validateRequest({ requestId, employer: "Acme", posterProfile }).ok;
    expect(check("asha-rao-9b23b7250")).toBe(true);
    expect(check("asha@example.com")).toBe(false);
    expect(check("9876543210")).toBe(false);
  });
});

describe("recent posts and fetched links", () => {
  it("dates a post from its ID and drops old ones", () => {
    const url = "https://www.linkedin.com/posts/x_y-share-7540772054393061376-ab";
    expect(new Date(postDate(url)).getUTCFullYear()).toBe(2026);
    expect(find([hit("/posts/a", "Acme Finance is hiring", "2024-10-25")])).toEqual([]);
  });

  it("assesses fetched link text like a message", () => {
    const text = "https://lnkd.in/p/abc\n\nCompany: Infosys\nInterview for the analyst role. Send your resume to hr@infosys.com";
    const result = { ...scan(text), inputType: "url" as const };
    expect(buildReport(result, text, { state: "incomplete", reason: "declined" }).concern).toBe("No major warning signs detected");
    const address = scan("https://infosys.com/job", true);
    expect(buildReport(address, "https://infosys.com/job", { state: "incomplete", reason: "declined" }).concern).toBe("Insufficient information");
  });
});

describe("the poster's own posts", () => {
  const post = (slug: string, body: string) =>
    "[](https://www.linkedin.com/posts/" + slug + "_hiring-activity-7540772054393061376-ab)\n\n[](https://in.linkedin.com/in/" + slug +
    "?trk=x)[Name](https://in.linkedin.com/in/" + slug + "?trk=y)\n\n    *   [Report this post](https://www.linkedin.com/uas/login)\n\n" +
    body + "\n\n[Like](https://www.linkedin.com/l)\n\n*   \n";
  const page =
    "We are hiring.\n\nMore Relevant Posts\n\n*   \n" +
    post("asha-rao", "Acme Finance is hiring.\nRegards,\nAsha Rao\nAsst. Manager \u2013 Talent Acquisition\nAcme Finance") +
    post("someone-else", "Acme Finance is hiring interns.");
  const author = { name: "Asha Rao", profile: "asha-rao", posts: findAuthorPosts(page, "asha-rao") };
  const now = Date.parse("2026-12-27T00:00:00Z");

  it("reads only posts written by that profile", () => {
    expect(author.posts).toHaveLength(1);
    expect(author.posts[0]!.text).not.toContain("interns");
  });

  it("counts recent hiring posts for the company and reads the sign-off", () => {
    expect(posterEvidence(author, "Acme Finance", now)).toEqual({ posts: 1, title: "Asst. Manager \u2013 Talent Acquisition" });
    expect(posterEvidence(author, "Other Bank", now).posts).toBe(0);
    expect(posterEvidence(author, "Acme Finance", now + 400 * 86400000).posts).toBe(0);
  });
});

describe("company names without their legal ending", () => {
  it("matches a headline that leaves out Private Limited", () => {
    const page = "# Asha Rao\n\n**Headline:** Director HR at ACME Finance Solutions | Speaker";
    expect(readProfile(page, ["Acme Finance Private Limited"])).toMatchObject({
      status: "listed",
      title: "Director HR at ACME Finance Solutions",
      employer: "",
      recruits: true,
    });
    expect(readProfile(page, ["Other Bank Pvt. Ltd."]).status).not.toBe("listed");
  });
});
