import { corroborated } from "./policy.ts";
import { decide } from "./decision.ts";
import { readContext } from "./context.ts";
import { personalDomains } from "./contacts.ts";
import { cleanField } from "./research.ts";
import { paymentPattern } from "./payment.ts";
import { citiesIn, indiaBoards, indianBoard } from "./listings.ts";
import catalog from "../data/rules.json" with { type: "json" };
import { directory, names } from "../services/directory.ts";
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
  Phone: /(?<![\w+])(?<!\+\d{1,3}[ -])(?:(?:\(\+91\)|\+?91|0091|0)[ -]?)?[6-9](?:[ -]?\d){9}\b(?!@)/g,
  URL: /(?<![@\w.-])(?:https?:\/\/[^\s<>"']+|(?:[\p{L}\d-]{1,63}\.)+(?:com|in|org|net|example|co|io|jobs|dev|info)\b(?:\/\S*)?)/giu,
  Salary:
    /(?:salary|ctc|stipend|earn)\b[^\n;]{0,40}|\d+(?:\.\d+)?\s*(?:lpa|per month)/gi,
  Amount: /(?:₹|\b(?:rs\.?|inr)\b)\s*[\d,]+(?:\.\d+)?|\d+\s*rupees\b/gi,
  Purpose:
    /\b(?:training|equipment|registration|interview|onboarding|security|processing|exam(?:ination)?)\s+(?:fees?|charges?|deposit|payment)/gi,
  Documents:
    /\b(?:aadhaar|aadhar|pan(?: card)?|passport|bank details|bank account|identity proof|id proof)\b/gi,
  "Payment ID": paymentPattern,
};
// Company and role reading. Labels are tried first, then the headline, then
// common sentences. A field stays blank when nothing clearly matches.
const word = "(?:\\p{Lu}(?:[\\p{L}\\d&'\u2019-]|\\.(?=[\\p{L}\\d]))*|\\p{Ll}+\\p{Lu}[\\p{L}\\d]*)";
const name = "(" + word + "(?:[ \\t]+(?:(?:of|&)[ \\t]+)?" + word + "){0,4})";
const titleWord =
  /\b(?:developers?|engineers?|executives?|associates?|analysts?|managers?|designers?|interns?|head|lead|consultants?|specialists?|officers?|assistants?|representatives?|coordinators?|administrators?|in-?charge|professionals?|accountants?|recruiters?|operators?|teachers?|trainers?|writers?|editors?|marketers?|architects?|scientists?|technicians?|supervisors?|directors?|president|sde|sdet|boy|trainees?|apprentices?|agents?|advisors?|programmers?|testers?|data entry)\b/i;
const isTitle = (s: string) =>
  s.length <= 80 &&
  s.split(/\s+/).length <= 10 &&
  titleWord.test(s) &&
  !/^(?:we|our|you|now)\b|\bhiring\b/i.test(s);
const notCompany =
  /^(?:we|they|you|i|he|she|it|us|be|our|our team|this|that|who|currently|urgently|urgent|also|here|please|now|hiring|join|job|the (?:job|role|company|team|position|opportunity)|candidates?|freshers?|smes?|msmes?|startups?|mncs?|enterprises?|companies|company|businesses|clients?|partners?|customers?|applicants?|graduates?|teams?|roles?|positions?|india|bangalore|bengaluru|mumbai|navi mumbai|pune|hyderabad|chennai|delhi|noida|gurugram|gurgaon|kolkata|southeast asia|sea|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;
const pickCompany = (s: string | undefined) => {
  const c = s ? cleanField(s).replace(/\s+(?:team|hiring)$/i, "") : "";
  return c && !notCompany.test(c) ? c : "";
};
const compact = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, "");

export function readPost(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/\*\*|__/g, "")
        .replace(/[\p{Extended_Pictographic}\uFE0F\u00AE\u2122\u00A9]/gu, " ")
        .replace(/#[\p{L}\d_-]+/gu, " ")
        .replace(/^[^\p{L}\d]+/u, "")
        .replace(/[\s|]+$/, "")
        .trim(),
    )
    .filter(Boolean);
  const body = lines.join("\n");
  const prose = body.replace(
    /\S+@\S+|(?:https?:\/\/|www\.)\S+|\b[\w-]+\.[a-z]{2,}\S*/gi,
    " ",
  );
  const labelled = (labels: string) => {
    const re = new RegExp("^(?:" + labels + ")\\s*(?:[:=]|[-\u2013\u2014](?=\\s)|\\s[-\u2013\u2014])\\s*(.+)$", "i");
    for (const l of lines) {
      const value = l.match(re)?.[1];
      if (value) return value;
    }
    return "";
  };
  const cut = (s: string) => cleanField(s.split(/[,;|\n]|\.(?:\s|$)/)[0] ?? "");
  const companyLabel =
    labelled("company name|company|employer name|employer|organi[sz]ation|hiring company") ||
    body.match(/\b(?:company|employer)\s*[:=]\s*([^\n]+)/i)?.[1] ||
    "";
  const explicit = cleanField(
    companyLabel.match(/^\s*((?:dr\.\s*)?[^\n,;|.]{1,70})/i)?.[1] ?? "",
  );

  const find = (source: string) => {
    for (const m of prose.matchAll(new RegExp(source, "gu"))) {
      const c = pickCompany(m[1]);
      if (c) return c;
    }
    return "";
  };
  // A registered name such as "RITHVIKA GOLD PVT LTD" on a line of its own.
  const registered = lines
    .map((l) =>
      l.match(/^(?:m\/s\.?\s*)?([\p{L}\d][\p{L}\d&.'\u2019() -]{1,90}?[\s,]+\(?(?:pvt\.?\s*ltd|private\s+limited|limited|ltd|llp)\b\.?\)?)$/iu)?.[1],
    )
    .find((c) => c && c.split(/\s+/).length <= 10 && /^[\p{Lu}\d]/u.test(c) && !/\b(?:hiring|we|our|at|for|with|is|are|join)\b/i.test(c));
  let company =
    pickCompany(registered) ||
    find("[Ww]e(?:['\u2019]re| are)[ \\t]+" + name + "(?:[ \\t]*\\([^)]{2,80}\\))?[ \\t]+(?:is[ \\t]+)?[Hh]iring\\b") ||
    find("\\b(?:[Hh]iring|HIRING)\\b[^.\\n|!?]{0,80}?\\b[Aa]t[ \\t]+" + name) ||
    find(name + "[ \\t]+(?:is|are)[ \\t]+(?:[Nn]ow[ \\t]+)?(?:[Hh]iring|[Ll]ooking for)\\b") ||
    find("\\b[Jj]oin[ \\t]+(?:the[ \\t]+)?" + name + "[ \\t]+[Tt]eam\\b");

  // Headline forms such as "Hiring | Role | Company" or "Role - Company".
  let headRole = "";
  // Fetched pages put a title and the poster's name above the headline, so
  // look for short "hiring" lines anywhere in the post.
  const headlines = lines.filter(
    (l) => l.length <= 150 && /\b(?:hiring|opening|vacancy)\b/i.test(l),
  );
  for (const line of headlines.slice(0, 3)) {
    const announced = line.split("|")[0]!.match(/\bhiring\s*[:!]\s*(.+)$/i)?.[1]?.trim();
    if (announced && isTitle(announced)) headRole ||= announced;
    const segments = line.split(/\s*\|\s*/).map((s) => s.trim());
    for (const segment of segments) {
      const dash = segment.match(/^(.+)\s[-\u2013\u2014]\s(.+)$/);
      // A dash separates a company only when that name appears again.
      if (
        !company &&
        dash &&
        isTitle(dash[1]!) &&
        !isTitle(dash[2]!) &&
        compact(text).split(compact(dash[2]!)).length > 2
      ) {
        company = pickCompany(dash[2]);
        headRole ||= dash[1]!;
      }
      if (!headRole && isTitle(segment) && !/\b(?:opening|vacancy)\b/i.test(segment))
        headRole = segment;
    }
    if (!company && segments.length >= 3)
      company = pickCompany(
        segments.find(
          (s) =>
            new RegExp("^" + name + "$", "u").test(s) &&
            !isTitle(s) &&
            !citiesIn(s).length &&
            !/hiring|opening|vacanc|fresher|lpa|remote|hybrid|on-?site|full[- ]?time|urgent|walk|apply/i.test(s),
        ),
      );
  }
  // Job-page header: "Company \u00b7 City".
  const header = lines[1]?.match(/^(.+?)\s*[\u00b7\u2022]\s*(.+)$/);
  company ||=
    (header && citiesIn(header[2]!).length ? pickCompany(header[1]) : "") ||
    find("(?:^|[.!?][ \\t]+|\\n)At[ \\t]+" + name + ",") ||
    find(name + "[ \\t]+is[ \\t]+(?:a|an|the|India['\u2019]s)[ \\t]+[^.\\n]{0,60}?\\b(?:company|startup|firm|platform|brand|consultancy)\\b") ||
    find("\\b[Aa]bout[ \\t]+" + name + "(?=[ \\t]*\\n|[ \\t]+(?:is|provides|builds|has|-)\\b)") ||
    find("\\b(?:[Ff]rom|[Aa]t|[Jj]oin)[ \\t]+" + name) ||
    find("@[ \\t]*" + name) ||
    find(name + "[ \\t]+(?:Pvt\\.?[ \\t]*Ltd\\.?|Private Limited|LLP)\\b") ||
    find(name + "[ \\t]+(?:me|mein)\\b[^.\\n]{0,50}\\bchahiye\\b");

  const sentence = (lead: string, tail = "") => {
    const end =
      tail || "(?=\\s+(?:to|at|in|for|with|who|on|based|role|position|job)\\b|\\s*[.,!?|(\\n]|\\s+[-\u2013\u2014]\\s|$)";
    for (const m of body.matchAll(new RegExp(lead + "([\\p{L}][^\\n.,!?|()]{1,70}?)" + end, "gu"))) {
      const role = cleanField(m[1]!);
      if (isTitle(role)) return role;
    }
    return "";
  };
  const first = lines[0] ?? "";
  // A forwarded offer may wrap between the article and the title. Only join
  // lines inside an explicit selection phrase, never adjacent labelled fields.
  const offerTitle = body.replace(/\s+/g, " ").match(
    /\b(?:(?:selected|shortlisted|chosen|hired|recruited) (?:for|as)|offered|offer you) (?:(?:a|an|the) )?(?:(?:position|role|post) of )?([\p{L}][\p{L}\d+#/-]*(?: [\p{L}\d+#/-]+){0,6}?)(?= (?:position|role|job|at|with|in|based|starting)\b|[.,!?]|$)/iu,
  )?.[1];
  const role =
    cut(
      labelled("job title|job role|role|position|designation|post|profile") ||
        body.match(/\b(?:role|position|job title|designation|post)\s*[:=]\s*([^\n]+)/i)?.[1] ||
        "",
    ) ||
    (offerTitle && isTitle(offerTitle) ? cleanField(offerTitle) : "") ||
    headRole ||
    (!/[|:.!?]/.test(first) && isTitle(first) ? first : "") ||
    sentence("\\b[Ll]ooking for (?:a|an) ") ||
    sentence("\\b(?:[Nn]eeds?|[Rr]equires?) (?:a|an) ") ||
    sentence("\\b(?:[Oo]pening|[Vv]acancy) (?:for|of) (?:a |an |the )?") ||
    sentence("\\b[Hh]iring (?:for )?(?:a |an |the )?") ||
    sentence("\\b[Ss]elected for (?:a |an |the )?", "(?=\\s+(?:job|role|position)\\b)") ||
    sentence("\\b(?:me|mein) ", "(?=\\s+chahiye\\b)") ||
    sentence("\\b[Ff]or (?:the|a|an) ", "(?=\\s+(?:role|position)\\b)");
  return { explicit, company, role };
}
export function extract(text: string) {
  const fields: Record<string, string[]> = {};
  for (const [key, re] of Object.entries(patterns))
    fields[key] = [...text.matchAll(re)]
      .map((m) => m[0].replace(/[.,!?)]+$/, ""))
      // Technology names such as ASP.NET are not web addresses.
      .filter((v) => !/^(?:asp|vb|ado)\.net$/i.test(v));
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
  const post = readPost(text);
  const nonEmployerHosts = /^(?:www\.)?(?:linkedin|lnkd|workindia|naukri|indeed|internshala|apna|foundit|shine|glassdoor|instahyre|cutshort|wellfound|hirist|iimjobs|gmail|googlemail|outlook|hotmail|yahoo|ymail|rediffmail|proton|protonmail|icloud|bit|tinyurl|docs\.google|forms\.gle|whatsapp|wa|t|telegram)\./i;
  const domainFallback = (fields.URL ?? [])
    .map((u) => host(u))
    .find((h) => h && !indianBoard(h) && !nonEmployerHosts.test(h))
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
        : post.company || pickCompany(domainCompany);
  fields.Company = [
    cleanField(post.explicit || inferred).replace(/\s+(?:team|hiring)$/i, ""),
  ].filter(Boolean);
  fields.Recruiter = [
    cleanField(
      text.match(/(?:recruiter|\bhr)(?:\s+name)?\s*[:=-]\s*([a-z]+(?: [a-z]+)?)\b/i)?.[1] ??
        text.match(/\b[Mm]y name is\s+([A-Z][a-z]+(?: [A-Z][a-z]+)?)/)?.[1] ??
        text.match(/\b(?:I am|I['\u2019]m|[Tt]his is)\s+([A-Z][a-z]+(?: [A-Z][a-z]+)?)(?=\s+(?:from|at)\b)/)?.[1] ??
        "",
    ),
  ].filter(Boolean);
  return fields;
}
const rules = {
  secret:
    /\b(?:share|send|give|provide|tell|submit|enter|forward|need|confirm|reveal|request|asking for)\b.{0,55}?\b(?:otp|pin|password|cvv|one[- ]time (?:code|password)|verification code|code (?:sent|texted|delivered) to (?:your |the )?(?:registered )?(?:mobile|phone|email))\b|\b(?:otp|pin|password|cvv|one[- ]time code)\s+(?:required|needed|please)/i,
  fee: /\b(?:pay|send money|transfer|deposit|make (?:a )?payment)\s+(?:(?:via|using|by|through|to|on)\s+)(?:upi|gpay|phonepe|paytm|[\w.-]+@[a-z]+(?![\w.]))\b|\b(?:approve|accept)\s+(?:the |a |our )?(?:upi )?collect request\b|\bupi payment (?:required|needed|mandatory)\b|\b(?:registration|interview|training|equipment|onboarding|application|processing|recruitment|joining|security|refundable|upfront|job)\s+(?:fees?|charges?|deposit|payment)\b|\b(?:pay|deposit|transfer|send|remit)\s+(?:(?:a|the|us|an|only|refundable|small|of)\s+){0,4}(?:₹|rs\.?\s*\d|inr|\d|fees?|deposit|money)|\bfees?\s*(?:is |of |: )?(?:₹|rs|inr|\d|required)/i,
  documents:
    /\b(?:send|share|provide|upload|submit|need|required|give|forward)\b.{0,60}?\b(?:aadhaar|aadhar|pan|passport|bank (?:details|account)|id proof|identity proof|upi (?:id|address))\b|\b(?:aadhaar|aadhar|pan|upi id)(?: card| copy| number)?\s+(?:is |are )?(?:required|needed|mandatory)\b/i,
  pressure:
    /\b(?:urgent(?:ly)?|immediately|last chance|act now|within \d+ (?:minutes?|hours?)|today only|pay now)\b/i,
  promise:
    /\b(?:guaranteed? (?:job|selection|income|placement)|100% (?:job|selection)|easy money|earn .{1,25}without work)/i,
  process:
    /\b(?:no (?:interview|screening)(?!\s+(?:fees?|charges?|costs?|deposit)\b)|without (?:an )?interview(?!\s+(?:fees?|charges?)\b)|direct joining|instant selection)\b/i,
  task: /\b(?:lik(?:e|ing)|rat(?:e|ing)|subscrib(?:e|ing) to)\s+(?:youtube|instagram|google|hotel|product|amazon|movie)\s*(?:videos?|posts?|reels?|channels?|reviews?|hotels?|products?|pages?)?|\b(?:prepaid|merchant|recharge)\s+tasks?\b|\btask[- ]based\s+(?:jobs?|work|earning|income)\b|\bper task\b/i,
};
// Job boards and social sites host listings for many employers. A link to
// one is not a domain mismatch.
const jobBoards =
  /(?:^|\.)(?:indeed|foundit|shine|glassdoor|instahyre|cutshort|wellfound|hirist|iimjobs|linkedin|lnkd)\.(?:com|in|co\.in|co)$/;
function severity(key: Rule): Finding["severity"] {
  if (key === "secret") return "critical";
  // Impersonation alone is moderate; with any request it is corroborated.
  if (key === "fee" || key === "task") return "high";
  return "moderate";
}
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
  const context = readContext({
    text,
    company,
    employer,
    urls: url ? [text.trim()] : fields.URL,
  });
  function flag(key: Rule, start: number, excerpt: string, note?: string) {
    if (findings.some((f) => f.ruleId === key)) return;
    const [category, standard, recommendedAction] = catalog.rules[key];
    const explanation = note ?? standard;
    checks[category] = "concern";
    findings.push({
      id: crypto.randomUUID(),
      ruleId: key,
      category,
      severity: severity(key),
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
        const note = key === "fee" && /\b(?:upi|gpay|phonepe|paytm|collect request)\b|\w+@\w+/i.test(clause)
          ? "A hiring payment was requested. Do not approve a UPI collect request or enter a UPI PIN to receive money."
          : key === "secret" && /\b(?:upi|otp)\b/i.test(clause)
            ? "Never share an OTP or UPI PIN with a recruiter."
            : undefined;
        flag(key, part.index + m.index, amount ?? m[0], note);
      }
    }
  }
  const links = url ? [text.trim()] : fields.URL;
  // LinkedIn links show where a post was published, not who the employer is.
  const contacts = [
    ...fields.Email,
    ...links.filter((v) => !/(?:^|\.)(?:linkedin\.com|lnkd\.in)$/.test(host(v))),
  ];
  checks["Domain warning"] =
    contacts.length && employer ? "no issue observed" : "unknown";
  checks["Personal email"] = fields.Email.length
    ? "no issue observed"
    : "not applicable";
  checks["Employer listing"] = employer ? "no issue observed" : "unknown";
  checks["Recruiter identity"] = "unknown";
  checks["Vacancy"] = "unknown";
  // One address is one issue: it produces at most one finding, chosen by the
  // posting context, however many checks it fails.
  const domainFlagged = () =>
    findings.some((f) => f.ruleId === "domain" || f.ruleId === "impersonation");
  for (const v of contacts) {
    const email = fields.Email.includes(v);
    const d = host(email ? v.split("@")[1] : v);
    const pos = text.indexOf(v);
    // A branded link can be misleading even without a named employer.
    const board = !email && !indianBoard(d) && indiaBoards.find(({ host }) => {
      const brand = host.split(".")[0];
      return d.split(".").some(label => label === brand || label.startsWith(brand + "-"));
    });
    if (board) {
      flag("domain", pos, v, "This link uses the " + board.platform + " name outside " + board.host + ". Open the platform independently to check the listing.");
      continue;
    }
    const mailbox = email && personalDomains.test(d);
    const approved = (employer ? [employer] : directory).flatMap((e) =>
      email
        ? e.officialDomains
        : [...e.officialDomains, host(e.website), host(e.careersUrl)],
    );
    const unpublished = email && !!employer && !employer.officialDomains.length;
    const match = !d || unpublished ? "unknown" : compare(d, approved);
    const offDomain =
      match === "look-alike" || (!!employer && match === "mismatch" && (email || (!indianBoard(d) && !jobBoards.test(d))));
    // Check states are display only. The finding below is the one deduction.
    if (mailbox) checks["Personal email"] = "concern";
    if (offDomain) checks["Domain warning"] = "concern";
    if (match === "look-alike")
      // A look-alike of a known brand is impersonation in any context.
      flag("impersonation", pos, v);
    else if (mailbox)
      // Routine for agencies and personal posts, not for a large employer.
      flag(
        context.kind === "enterprise" ? "impersonation" : "personal",
        pos,
        v,
        context.kind === "agency" || context.kind === "personal-post"
          ? "Small Indian staffing agencies and individual recruiters often use a personal mailbox. That is common, but it does not show which company they recruit for."
          : undefined,
      );
    else if (offDomain) flag("domain", pos, v);
    if ((!d || unpublished) && !domainFlagged())
      checks["Domain warning"] = "unknown";
  }
  if (context.kind === "agency" && employer)
    limitations.push(
      "This looks like an agency recruiting for " +
        employer.name +
        ". Ask " +
        employer.name +
        " through its official careers page whether it works with this agency.",
    );
  // A personal post that never names the hiring company cannot be checked.
  if (context.kind === "personal-post" && !company && sufficient && !url) {
    const line = text.trim().split(/\r?\n/)[0]!.slice(0, 80);
    flag("anonymous", text.indexOf(line), line);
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
  fields.Phone = [...new Set(fields.Phone.map(
    (v) => "+91" + v.replace(/\D/g, "").slice(-10),
  ))];
  fields.Email = fields.Email.map((v) => v.toLowerCase());
  const ids = findings.map((f) => f.ruleId);
  if (corroborated(ids))
    limitations.push(
      ids.includes("impersonation")
        ? "A contact that does not belong to the named employer appeared together with a request or pressure. Pause and verify independently."
        : "An unusual domain, time pressure and a sensitive request occurred together. Pause and verify independently.",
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
    context,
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
