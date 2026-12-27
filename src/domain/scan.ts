import { corroborated } from "./policy";
import { decide } from "./decision";
import { cleanField } from "./research";
import catalog from "../data/rules.json";
import { directory, names } from "../services/directory";
import type { Finding, ScanResult, Status } from "./types";
export const limit = catalog.limit;
type Rule = keyof typeof catalog.rules;
export function host(raw: string) {
  const s = raw.trim();
  if (
    /[\s\\@\p{Cc}]/u.test(s) ||
    (/^[a-z]+:/i.test(s) && !/^https?:\/\//i.test(s))
  )
    return "";
  try {
    const h = new URL(
      /^https?:\/\//i.test(s) ? s : "https://" + s,
    ).hostname.replace(/\.$/, "");
    return h.includes(".") &&
      h.split(".").every((x) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x))
      ? h
      : "";
  } catch {
    return "";
  }
}
export function compare(domain: string, approved: string[]) {
  const h = host(domain);
  if (!h) return "unknown";
  if (approved.some((d) => host(d) === h)) return "match";
  const skeleton = (x: string) =>
    x.replace(/0/g, "o").replace(/[1i]/g, "l").replace(/-/g, "");
  if (
    h.includes("xn--") ||
    approved.some(
      (d) =>
        skeleton(h).includes(skeleton(d)) ||
        h.startsWith(d.split(".")[0] + "-"),
    )
  )
    return "look-alike";
  return approved.length ? "mismatch" : "unknown";
}
export function validate(text: string, url: boolean) {
  if (!text.trim()) return "Enter a message or job link first.";
  if (text.length > limit)
    return "Shorten your input to 30,000 characters. Nothing has been scanned.";
  if (url && !host(text))
    return "Enter a valid web address. Use HTTP or HTTPS without login details.";
  return "";
}
const patterns = {
  Email: /\b[\w.+-]{1,64}@[\p{L}\d.-]+\.[\p{L}]{2,}/giu,
  Phone: /(?:\+?91[- ]?)?[6-9](?:[ -]?\d){9}\b/g,
  URL: /(?<![@\w.-])(?:https?:\/\/[^\s<>"']+|(?:[\p{L}\d-]{1,63}\.)+(?:com|in|org|net|example|co|io|jobs|dev|info)\b(?:\/\S*)?)/giu,
  Salary:
    /(?:salary|ctc|stipend|earn)\b[^\n;]{0,40}|\d+(?:\.\d+)?\s*(?:lpa|per month)/gi,
  Amount: /(?:₹|\b(?:rs\.?|inr)\b)\s*[\d,]+(?:\.\d+)?|\d+\s*rupees\b/gi,
  Purpose:
    /\b(?:training|equipment|registration|interview|onboarding|security|processing|exam(?:ination)?)\s+(?:fees?|charges?|deposit|payment)/gi,
  Documents:
    /\b(?:aadhaar|aadhar|pan card|passport|bank details|bank account|identity proof|id proof)\b/gi,
  "Payment ID": /\b[\w.-]{2,64}@[a-z]{2,30}\b(?!\.[a-z])/gi,
};
export function extract(text: string) {
  const fields: Record<string, string[]> = {};
  for (const [key, re] of Object.entries(patterns))
    fields[key] = [...text.matchAll(re)].map((m) =>
      m[0].replace(/[.,!?)]+$/, ""),
    );
  const prose = text.replace(
    /\S+@\S+|(?:https?:\/\/|www\.)\S+|\b[\w-]+\.[a-z]{2,}\S*/gi,
    " ",
  );
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim();
  const parts = [normalize(prose)];
  const known = directory.filter((e) =>
    names(e).some((n) =>
      parts.some((p) => (" " + p + " ").includes(" " + normalize(n) + " ")),
    ),
  );
  const explicit = text
    .match(/(?:company|employer)\s*[:=-]\s*((?:dr\.\s*)?[^\n,.;]{1,70})/i)?.[1]
    ?.trim();
  const companyCap = "([A-Z][\\w&-]*(?: [A-Z][\\w&-]*){0,4})";
  const skipNames = /^(?:we|they|you|i|he|she|it|our|our team|this|that|who|currently|urgently|also|here|please|candidates?|freshers?|smes?|msmes?|startups?|mncs?|enterprises?|companies|company|businesses|clients?|partners?|customers?|applicants?|graduates?|teams?|roles?|positions?|india|bangalore|bengaluru|mumbai|pune|hyderabad|chennai|delhi|noida|gurugram|gurgaon|kolkata|southeast asia|sea)$/i;
  const pickCompany = (s: string | undefined) => {
    const c = s ? cleanField(s).replace(/\s+(?:team|hiring)$/i, "") : "";
    return c && !skipNames.test(c) ? c : "";
  };
  const nonEmployerHosts = /^(?:www\.)?(?:linkedin|lnkd|naukri|indeed|internshala|apna|foundit|shine|glassdoor|instahyre|cutshort|wellfound|hirist|iimjobs|gmail|googlemail|outlook|hotmail|yahoo|ymail|rediffmail|proton|protonmail|icloud|bit|tinyurl|docs\.google|forms\.gle|whatsapp|wa|t|telegram)\./i;
  const domainFallback = (fields.URL ?? [])
    .map((u) => host(u))
    .find((h) => h && !nonEmployerHosts.test(h))
    ?.replace(/^www\./, "")
    .split(".")[0];
  const domainCompany = domainFallback && domainFallback.length >= 3
    ? domainFallback.charAt(0).toUpperCase() + domainFallback.slice(1)
    : "";
  const inferred =
    known.length === 1
      ? known[0].name
      : known.length > 1
        ? ""
        : pickCompany(
            prose.match(/\babout\s+([A-Z][\w&-]*(?: [A-Z][\w&-]*){0,3})(?:\s*\n|\s+is\b|\s+provides\b|\s+builds\b|\s+has\b|\s+-)/i)?.[1],
          ) ||
          pickCompany(
            prose.match(new RegExp("\\b(?:we['’]re|we are)\\s+" + companyCap + "(?:\\s*\\([^)]{2,80}\\))?\\s+(?:is\\s+)?hiring\\b", "i"))?.[1],
          ) ||
          pickCompany(
            prose.match(new RegExp("\\bjoin\\s+the\\s+" + companyCap + "\\s+team\\b", "i"))?.[1],
          ) ||
          pickCompany(
            prose.match(new RegExp("\\b" + companyCap + "\\s+(?:is|are)\\s+(?:hiring|looking for)\\b"))?.[1],
          ) ||
          pickCompany(
            prose.match(new RegExp("\\b(?:from|at|join)\\s+" + companyCap))?.[1],
          ) ||
          pickCompany(prose.match(new RegExp("@\\s*" + companyCap))?.[1]) ||
          pickCompany(
            prose.match(/\b([A-Z][\w&-]*(?: [A-Z][\w&-]*){0,4})\s+(?:Pvt\.?\s*Ltd\.?|Private Limited|LLP)\b/)?.[1],
          ) ||
          pickCompany(domainCompany);
  fields.Company = [cleanField(explicit ?? inferred).replace(/\s+(?:team|hiring)$/i, "")].filter(Boolean);
  fields.Recruiter = [
    cleanField(
      text.match(
        /(?:recruiter|hr|my name is)\s*[:=-]?\s+([A-Za-z]+(?: [A-Z][a-z]+)?)/i,
      )?.[1] ?? "",
    ),
  ].filter(Boolean);
  return fields;
}
const rules = {
  secret:
    /\b(?:share|send|give|provide|tell|submit|enter|forward|need|confirm|reveal|request|asking for)\b.{0,55}?\b(?:otp|pin|password|cvv|one[- ]time (?:code|password)|verification code|code (?:sent|texted|delivered) to (?:your |the )?(?:registered )?(?:mobile|phone|email))\b|\b(?:otp|pin|password|cvv|one[- ]time code)\s+(?:required|needed|please)/i,
  fee: /\b(?:registration|interview|training|equipment|onboarding|application|processing|recruitment|joining|security|refundable|upfront|job)\s+(?:fees?|charges?|deposit|payment)\b|\b(?:pay|deposit|transfer|send|remit)\s+(?:(?:a|the|us|an|only|refundable|small|of)\s+){0,4}(?:₹|rs\.?\s*\d|inr|\d|fees?|deposit|money)|\bfees?\s*(?:is |of |: )?(?:₹|rs|inr|\d|required)/i,
  documents:
    /\b(?:send|share|provide|upload|submit|need|required)\b.{0,60}(?:aadhaar|aadhar|pan\b|passport|bank (?:details|account)|id proof|identity proof)/i,
  pressure:
    /\b(?:urgent(?:ly)?|immediately|last chance|act now|within \d+ (?:minutes?|hours?)|today only|pay now)\b/i,
  promise:
    /\b(?:guaranteed? (?:job|selection|income|placement)|100% (?:job|selection)|easy money|earn .{1,25}without work)/i,
  process:
    /\b(?:no (?:interview|screening)(?!\s+(?:fees?|charges?|costs?|deposit)\b)|without (?:an )?interview(?!\s+(?:fees?|charges?)\b)|direct joining|instant selection)\b/i,
};
export function scan(
  text: string,
  url = false,
  company = extract(text).Company[0] ?? "",
): ScanResult {
  const error = validate(text, url);
  if (error) throw Error(error);
  const at = new Date().toISOString(),
    findings: Finding[] = [],
    checks: Record<string, Status> = {};
  const fields = extract(url ? host(text) : text);
  if (url) fields.URL = [text.trim()];
  fields.Company = company ? [company] : [];
  const employer = directory.find((e) =>
    names(e).some((n) => n.toLowerCase() === company.trim().toLowerCase()),
  );
  function flag(key: Rule, start: number, excerpt: string) {
    if (findings.some((f) => f.ruleId === key)) return;
    const [category, explanation, recommendedAction] = catalog.rules[key];
    checks[category] = "concern";
    findings.push({
      id: crypto.randomUUID(),
      ruleId: key,
      category,
      severity:
        key === "secret" ? "critical" : key === "fee" ? "high" : "moderate",
      status: "concern",
      start,
      end: start + excerpt.length,
      evidenceExcerpt: excerpt,
      sourceType: "submitted text",
      sourceRef: key === "domain" ? employer?.sourceUrls[0] : undefined,
      explanation,
      recommendedAction,
      createdAt: at,
    });
  }
  const limitations = [
    "Recruiter identity and vacancy have not been independently confirmed.",
  ];
  if (url)
    limitations.push(
      "Content not inspected. Paste the listing text for a fuller check.",
    );
  const sufficient =
    !url &&
    text.trim().length >= 45 &&
    /\b(job|interview|position|role|vacancy|hiring|application|offer|recruitment|apply)\b/i.test(
      text,
    );
  if (!url && !sufficient)
    limitations.push(
      "Limited recruitment context. Unmatched content checks remain unknown. Include the role and hiring process for a fuller assessment.",
    );
  if (!company && !url)
    limitations.push(
      "No single employer confirmed. Enter the company on the review screen to compare domains.",
    );
  for (const key of Object.keys(rules) as (keyof typeof rules)[]) {
    checks[catalog.rules[key][0]] = url
      ? "not applicable"
      : sufficient
        ? "no issue observed"
        : "unknown";
    if (url) continue;
    for (const part of text.matchAll(/(?:[^.!?;\n]|\.(?=\s*\d))+/g)) {
      const clause = part[0];
      for (const m of clause.matchAll(new RegExp(rules[key], "gi"))) {
        const before = clause.slice(Math.max(0, m.index - 65), m.index);
        const after = clause.slice(m.index + m[0].length);
        if (
          key === "fee" &&
          /^(?:(?:\w+\s+)?(?:fees?|deposit|charges?|payment)|pay|send|transfer|remit)\s*(?:is|of|:|=|-)?\s*(?:rs\.?|inr|₹)?\s*(?:nil|zero|0+(?:\.0+)?(?![\d.,]))\b/i.test(
            clause.slice(m.index),
          )
        )
          continue;
        if (
          /\b(?:never|no|not|avoid|without|don’t|don't|do not|beware of|won't|warning|example)\b[^,]{0,40}$/i.test(
            before.split(/\b(?:but|however|instead|then|and)\b/i).pop()!,
          ) ||
          /^\s*(?:is |are )?(?:not required|not charged|waived|prohibited)/i.test(
            after,
          )
        )
          continue;
        if (
          key === "fee" &&
          /\b(?:we|company|employer|we will|monthly|annual|starting)\s*$/i.test(
            before,
          ) &&
          /^pay\s/i.test(m[0]) &&
          !/fee|deposit/i.test(after)
        )
          continue;
        if (
          key === "fee" &&
          /\b(?:government|official|public|upsc|ssc)\b.{0,40}\bexam(?:ination)?\b/i.test(
            clause,
          ) &&
          !/recruiter|personal|deposit/i.test(clause)
        ) {
          limitations.push(
            "Check any exam fee against the official notification and payment portal.",
          );
          continue;
        }
        const amount =
          key === "fee"
            ? clause
                .slice(m.index)
                .match(
                  /^(?:pay|deposit|transfer|send|remit)\s+(?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d+)?/i,
                )?.[0]
            : undefined;
        flag(key, part.index + m.index, amount ?? m[0]);
      }
    }
  }
  const links = url ? [text.trim()] : fields.URL;
  const contacts = [...fields.Email, ...links];
  checks["Domain warning"] =
    contacts.length && employer ? "no issue observed" : "unknown";
  checks["Personal email"] = fields.Email.length
    ? "no issue observed"
    : "not applicable";
  checks["Employer listing"] = employer ? "no issue observed" : "unknown";
  checks["Recruiter identity"] = "unknown";
  checks["Vacancy"] = "unknown";
  for (const v of contacts) {
    const email = fields.Email.includes(v);
    const d = host(email ? v.split("@")[1] : v);
    if (email && /^(gmail|outlook|yahoo|hotmail)\.com$/.test(d))
      flag("personal", text.indexOf(v), v);
    const approved = (employer ? [employer] : directory).flatMap((e) =>
      email
        ? e.officialDomains
        : [...e.officialDomains, host(e.website), host(e.careersUrl)],
    );
    if (email && employer && !employer.officialDomains.length) {
      if (!findings.some((f) => f.ruleId === "domain"))
        checks["Domain warning"] = "unknown";
      continue;
    }
    const match = compare(d, approved);
    if (match === "look-alike" || (employer && match === "mismatch"))
      flag("domain", text.indexOf(v), v);
    if (!d && !findings.some((f) => f.ruleId === "domain"))
      checks["Domain warning"] = "unknown";
  }
  if (employer && !employer.officialDomains.length && fields.Email.length)
    limitations.push(
      "Hiring email domains are unconfirmed for this employer. Check directly with the careers team.",
    );
  if (
    employer &&
    contacts.length &&
    (!fields.Email.length || employer.officialDomains.length)
  )
    limitations.push(
      "Compared with " +
        employer.name +
        " published hiring and website domains. " +
        (checks[catalog.rules.domain[0]] === "no issue observed"
          ? "Exact domain match."
          : "Check each address independently."),
    );
  if (url) fields.Hostname = [host(text)];
  fields.Phone = fields.Phone.map(
    (v) => "+91" + v.replace(/\D/g, "").slice(-10),
  );
  fields.Email = fields.Email.map((v) => v.toLowerCase());
  const combined = corroborated(findings.map((f) => f.ruleId));
  if (combined)
    limitations.push(
      "An unusual domain, time pressure and a sensitive request occurred together. Pause and verify independently.",
    );
  const statuses = Object.values(checks);
  return {
    id: crypto.randomUUID(),
    inputType: url ? "url" : "message",
    analyzedAt: at,
    rulesVersion: catalog.version,
    extractedSummary: fields,
    findings,
    checks,
    limitations: [...new Set(limitations)],
    completedChecks: statuses.filter(
      (s) => s === "concern" || s === "no issue observed",
    ).length,
    applicableChecks: statuses.filter((s) => s !== "not applicable").length,
    concernLevel: decide({
      severities: findings.map((f) => f.severity),
      ruleIds: findings.map((f) => f.ruleId),
      conflicts: 0,
      sufficient,
    }),
  };
}
