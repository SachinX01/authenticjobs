// Posting context. The same contact detail means different things depending
// on who is hiring: a Gmail address is routine for a small Indian staffing
// agency or a personal LinkedIn post, but a strong impersonation signal when
// the message presents itself as a large employer that recruits through its
// own domain and ATS.
import { host } from "./scan.ts";

export type ContextKind = "enterprise" | "agency" | "personal-post" | "general";
export interface PostContext {
  kind: ContextKind;
  label: string;
  // What is normal for this kind of post, shown to the user.
  normal: string;
  // Curated employer the message presents itself as, or names as a client.
  employer?: string;
}

const agencyName =
  /\b(?:hr|consult(?:ancy|ants?|ing)|staffing|placements?|manpower|recruit(?:ers?|ment|ing)|resourcing)\b/i;
const agencyText =
  /\b(?:consultancy|staffing (?:agency|firm|company|partner|solutions)|placement (?:agency|consultancy|services)|manpower (?:agency|consultancy|services|supply)|recruitment (?:agency|firm|consultancy|partner|services)|hr (?:solutions|services|consultancy|consultants)|(?:hiring|recruiting) (?:for|on behalf of) (?:our|one of our|a leading|a reputed|an?) (?:\w+ ){0,2}(?:clients?|mncs?|company)|for (?:our|one of our) (?:\w+ )?clients?|on behalf of (?:our |a )?client|client (?:company|of ours)|(?:third[- ]party|3rd[- ]party|contract) payroll|on (?:the )?payroll of)\b/i;
const personalPostLink = /(?:^|\.)linkedin\.com$|(?:^|\.)lnkd\.in$/;
const personalPostText =
  /\b(?:dm (?:me|for details|for more)|(?:send|drop) (?:me )?(?:a )?(?:dm|message)|comment ["“']?interested|drop your (?:cv|resume) (?:in|below)|my (?:team|company|friend['’]s|network)|i['’]m hiring|i am hiring|referrals? (?:welcome|open))\b/i;

export function readContext(input: {
  text: string;
  company: string;
  employer?: { name: string };
  urls: string[];
}): PostContext {
  const { text, company, employer } = input;
  const agency = agencyText.test(text) || (!employer && !!company && agencyName.test(company));
  if (agency)
    return {
      kind: "agency",
      label: "Staffing agency or consultancy",
      normal:
        "Indian staffing agencies often recruit through LinkedIn posts, mobile numbers, DMs and sometimes a personal mailbox. A fee, an early Aadhaar, PAN or OTP request, or a false claim to hire for a known brand is not normal.",
      employer: employer?.name,
    };
  if (employer)
    return {
      kind: "enterprise",
      label: "Large employer (" + employer.name + ")",
      normal:
        "Large employers recruit through their own careers portal and corporate email domain. A personal mailbox, a look-alike domain or any fee is not normal.",
      employer: employer.name,
    };
  const linkedinPost = input.urls.some((u) => {
    const h = host(u);
    return personalPostLink.test(h) && (/lnkd\.in$/.test(h) || /\/(?:posts|feed)\//i.test(u));
  });
  if (linkedinPost || personalPostText.test(text))
    return {
      kind: "personal-post",
      label: "Personal or social media hiring post",
      normal:
        "Personal hiring posts often lack an ATS link, a requisition ID or a salary, and ask you to DM for details. Payment requests, Telegram task work or no identifiable company are not normal.",
    };
  return {
    kind: "general",
    label: "General recruitment message",
    normal: "No specific posting context identified, so standard checks apply.",
  };
}
