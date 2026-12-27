import { describe, expect, it, vi } from "vitest";
import { cleanExtractedPost, createExtractHandler, validateExtractUrl } from "../server/extract";
import { readConfig } from "../server/config";
import { cleanField } from "../src/domain/research";
import { extractDetails } from "../src/domain/report";
import { extract } from "../src/domain/scan";

describe("URL extraction", () => {
  it("validates public URLs and blocks private/loopback addresses", () => {
    expect(validateExtractUrl("https://www.linkedin.com/posts/example").ok).toBe(true);
    expect(validateExtractUrl("http://localhost:8080/job").ok).toBe(false);
    expect(validateExtractUrl("http://127.0.0.1/secret").ok).toBe(false);
    expect(validateExtractUrl("http://192.168.1.10/admin").ok).toBe(false);
    expect(validateExtractUrl("http://169.254.169.254/latest").ok).toBe(false);
    expect(validateExtractUrl("https://user:pass@example.com/job").ok).toBe(false);
    expect(validateExtractUrl("file:///etc/passwd").ok).toBe(false);
  });

  it("returns 503 with fallback when Tavily is not configured", async () => {
    const config = readConfig({ RESEARCH_PROVIDER: "simulated" });
    const handler = createExtractHandler(config, undefined);
    const res = await handler(
      new Request("http://127.0.0.1/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com/jobs/1" }),
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { ok: boolean; fallback: boolean };
    expect(body.ok).toBe(false);
    expect(body.fallback).toBe(true);
  });

  it("extracts readable text from Tavily Extract", async () => {
    const config = readConfig({
      RESEARCH_PROVIDER: "tavily",
      RESEARCH_PAID_CALLS: "enabled",
      RESEARCH_MONTHLY_CALLS: "100",
    });
    const fakeFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              url: "https://example.com/jobs/1",
              raw_content: "We are hiring a Software Engineer at Example Corp in Mumbai. Send resume to hr@example.com.",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const handler = createExtractHandler(config, "tvly-test", fakeFetch as typeof fetch);
    const res = await handler(
      new Request("http://127.0.0.1/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com/jobs/1" }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; text: string; source: string };
    expect(body.ok).toBe(true);
    expect(body.source).toBe("tavily");
    expect(body.text).toContain("Example Corp");
  });

  it("returns 422 fallback when the page returns too little text", async () => {
    const config = readConfig({
      RESEARCH_PROVIDER: "tavily",
      RESEARCH_PAID_CALLS: "enabled",
      RESEARCH_MONTHLY_CALLS: "100",
    });
    const fakeFetch = vi.fn(async () =>
      new Response(JSON.stringify({ results: [{ url: "https://linkedin.com/posts/x", raw_content: "Sign in" }] }), {
        status: 200,
      }),
    );
    const handler = createExtractHandler(config, "tvly-test", fakeFetch as typeof fetch);
    const res = await handler(
      new Request("http://127.0.0.1/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://linkedin.com/posts/x" }),
      }),
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { ok: boolean; fallback: boolean };
    expect(body.ok).toBe(false);
    expect(body.fallback).toBe(true);
  });

  it("strips markdown markers and punctuation noise from extracted fields", () => {
    expect(cleanField("** HR Service Delivery New Associate")).toBe("HR Service Delivery New Associate");
    expect(cleanField("__Senior Engineer__ — ")).toBe("Senior Engineer");
    expect(cleanField("• `Accenture India` : ")).toBe("Accenture India");
    const details = extractDetails("Role: ** HR Service Delivery New Associate\nLocation: Mumbai");
    expect(details.role).toBe("HR Service Delivery New Associate");
    expect(details.city).toBe("Mumbai");
  });

  it("extracts company names from common Indian LinkedIn post phrasings", () => {
    expect(extract("We’re Xpressbees (BusyBees Logistics Solutions Pvt. Ltd.) Hiring | #LastMile").Company[0]).toBe("Xpressbees");
    expect(extract("Join the Conviction HR Team! We are looking for freshers.").Company[0]).toBe("Conviction HR");
    expect(extract("Conviction HR is looking for passionate individuals.").Company[0]).toBe("Conviction HR");
    expect(extract("HR Executive @ Xpressbees | Corporate Recruiting").Company[0]).toBe("Xpressbees");
  });

  it("drops ALL comments and legal disclaimers on LinkedIn and lnkd.in links", () => {
    const raw = [
      "Skip to main content",
      "By clicking Continue to join or sign in, you agree to LinkedIn’s [User Agreement](/legal/user-agreement?trk=linkedin-tc_auth-button_user-agreement), [Privacy Policy](/legal/privacy-policy?trk=linkedin-tc_auth-button_privacy-policy), and [Cookie Policy](/legal/cookie-policy?trk=linkedin-tc_auth-button_cookie-policy).",
      "We are hiring a Talent Acquisition Specialist at Conviction HR in Mumbai.",
      "Email: kanjarneha8.convictionhr@gmail.com",
      "2 Comments",
      "[Random User](https://in.linkedin.com/in/random-user-123)",
      "Interested! Call me at 9876543210",
      "[Neha Kanjar](https://in.linkedin.com/in/neha-kanjar-4451a0241)",
      "Please share your resume on email.",
      "More Relevant Posts",
      "Unrelated Xpressbees post with phone 9123456789",
    ].join("\n");
    const out = cleanExtractedPost(raw, "https://lnkd.in/p/diEDkNRe");
    expect(out.filtered).toBe(true);
    expect(out.text).toContain("Conviction HR");
    expect(out.text).not.toContain("By clicking Continue");
    expect(out.text).not.toContain("User Agreement");
    expect(out.text).not.toContain("9876543210");
    expect(out.text).not.toContain("9123456789");
    expect(out.text).not.toContain("Please share your resume on email.");
    expect(out.text).not.toContain("Skip to main content");
  });

  it("cuts Tavily headerless LinkedIn comment dumps after ![]() or Interested/CFBR lines", () => {
    const raw = [
      "We’re Xpressbees (BusyBees Logistics Solutions Pvt. Ltd.) Hiring | #LastMile-Operation",
      "Location - Mumbai",
      "Role: Branch Incharge (Associate Executive/Executive)",
      "Email: shubha.shukla@xpressbees.com",
      "#O**p**erationsJobs",
      "#S**u**pplyChain",
      "#H**i**ringN",
      "",
      "![]()",
      "",
      "Intrested 9657189033",
      "Interested as having 10 years of experience in logistics operations",
      "CFBR",
      "Contact 8864040742",
    ].join("\n");
    const out = cleanExtractedPost(
      raw,
      "https://www.linkedin.com/posts/shubha-shukla-_lastmile-share-7540772054393061376-tu-o/",
    );
    expect(out.filtered).toBe(true);
    expect(out.text).toContain("Xpressbees");
    expect(out.text).toContain("shubha.shukla@xpressbees.com");
    expect(out.text).toContain("#OperationsJobs");
    expect(out.text).not.toContain("9657189033");
    expect(out.text).not.toContain("8864040742");
    expect(out.text).not.toContain("CFBR");
    expect(out.text).not.toContain("![]()");
  });

  it("extracts Xendit and Bengaluru accurately instead of SMEs or blank city", () => {
    const jd = [
      "Job Description",
      "Operations Analyst",
      "About Xendit",
      "Xendit provides payment infrastructure across Southeast Asia.",
      "We serve thousands of businesses ranging from SMEs to multinational enterprises.",
      "Job Title: Operations Associate / Analyst (Center of Excellence)",
      "Experience: 2–5 years of full-time corporate experience in Operations.",
      "Hiring Location: Banglore, India",
      "www.xendit.co",
    ].join("\n");
    expect(extract(jd).Company[0]).toBe("Xendit");
    const d = extractDetails(jd);
    expect(d.role).toBe("Operations Associate / Analyst (Center of Excellence)");
    expect(d.city).toBe("Bengaluru");
    expect(d.experience).toBe("2–5 years");
  });
});
