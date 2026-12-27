// Contact comparison (Phase 14). Runs locally: submitted contact details are
// never sent anywhere. Values are masked for display.
import { compare, host } from "./scan.ts";
import type { ResearchMode } from "./research";

export type ContactVerdict =
  | "official"
  | "look-alike"
  | "personal mailbox"
  | "different domain"
  | "unknown";
export interface EmailCheck {
  masked: string;
  domain: string;
  verdict: ContactVerdict;
  explanation: string;
}
export interface PhoneCheck {
  masked: string;
  kind: string;
  note: string;
}
export interface OfficialChannel {
  domains: string[];
  // Where the hiring domain came from. Only curated and live sources can
  // support a mismatch finding. Simulated fixtures never do.
  source: "curated directory" | "employer website" | "simulated" | "none";
  origin?: ResearchMode | "local";
  route?: { url: string; label: string };
}
export interface ContactAnalysis {
  official: OfficialChannel;
  emails: EmailCheck[];
  phones: PhoneCheck[];
  messagingOnly: boolean;
  confirmedMismatch: EmailCheck[];
}

export const personalDomains =
  /^(gmail|googlemail|outlook|hotmail|live|yahoo|ymail|rediffmail|proton|protonmail|icloud|aol|zoho)\.(com|me|in|co\.in)$/;

export function mask(value: string) {
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return user.slice(0, 2) + "•••@" + domain;
  }
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10
    ? "+91 " + digits.slice(-10, -8) + "••••••" + digits.slice(-2)
    : "•••";
}

const under = (d: string, domains: string[]) =>
  domains.some((o) => d === o || d.endsWith("." + o));

export function analyzeContacts(input: {
  text: string;
  emails: string[];
  phones: string[];
  urls: string[];
  curated?: { officialDomains: string[]; careersUrl: string; name: string };
  research?: {
    origin?: ResearchMode;
    contactDomains: string[];
    siteDomain?: string;
    careersUrl?: string;
  };
}): ContactAnalysis {
  const r = input.research;
  const official: OfficialChannel = input.curated?.officialDomains.length
    ? {
        domains: input.curated.officialDomains,
        source: "curated directory",
        origin: "local",
        route: { url: input.curated.careersUrl, label: input.curated.name + " careers" },
      }
    : r && (r.contactDomains.length || r.siteDomain)
      ? {
          domains: r.contactDomains.length ? r.contactDomains : [r.siteDomain!],
          source: r.origin === "live" ? "employer website" : "simulated",
          origin: r.origin,
          route: r.careersUrl ? { url: r.careersUrl, label: "Careers page found by research" } : undefined,
        }
      : {
          domains: [],
          source: "none",
          route: input.curated ? { url: input.curated.careersUrl, label: input.curated.name + " careers" } : undefined,
        };
  const emails = [...new Set(input.emails.map((e) => e.toLowerCase()))].map((e): EmailCheck => {
    const domain = host(e.split("@")[1] ?? "") || (e.split("@")[1] ?? "");
    const known = official.domains;
    const verdict: ContactVerdict =
      known.length && under(domain, known)
        ? "official"
        : known.length && compare(domain, known) === "look-alike"
          ? "look-alike"
          : personalDomains.test(domain)
            ? "personal mailbox"
            : known.length
              ? "different domain"
              : "unknown";
    const explanation = {
      official: "Matches the published hiring domain. This does not confirm the sender or the recruiter’s authority.",
      "look-alike": "Resembles the employer’s domain but is different. Look-alike addresses are a common impersonation method.",
      "personal mailbox": "A personal mailbox does not show company affiliation. It does not prove impersonation either.",
      "different domain": `The email is @${domain}, but the company uses @${known[0]}. Ask the company through its website before you send your resume.`,
      unknown: "No published hiring domain is available to compare.",
    }[verdict];
    return { masked: mask(e), domain, verdict, explanation };
  });
  const phones = [...new Set(input.phones)].map((p): PhoneCheck => {
    const d = p.replace(/\D/g, "").slice(-10);
    return {
      masked: mask(p),
      kind: /^[6-9]/.test(d) ? "Indian mobile number" : "Phone number",
      note: "Phone ownership cannot be verified automatically. Use the manual I4C lookup below.",
    };
  });
  const messagingOnly =
    /\b(?:whats\s?app|telegram|signal)\b/i.test(input.text) &&
    !emails.length &&
    !input.urls.length;
  const confirmed = official.source === "curated directory" || official.source === "employer website";
  return {
    official,
    emails,
    phones,
    messagingOnly,
    confirmedMismatch: confirmed ? emails.filter((e) => e.verdict !== "official") : [],
  };
}
