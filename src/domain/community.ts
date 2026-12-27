import {
  parsePhoneNumberFromString,
  findPhoneNumbersInText,
} from "libphonenumber-js/max";
import { z } from "zod";
import { isPaymentAddress } from "./payment.ts";
import { indiaBoards } from "./listings.ts";
import directory from "../data/employers.json" with { type: "json" };

export const labels = {
  phone: "Phone",
  email: "Email",
  host: "Website hostname",
  upi: "UPI ID",
};
export const categories = {
  fee: "Registration or training fees",
  deposit: "Refundable deposits or equipment charges",
  offer: "Fake offer letters",
  impersonation: "Company impersonation",
  tasks: "Paid task scams",
  credentials: "OTP or bank credential requests",
  identity: "Identity document misuse",
  software: "Suspicious software or interview instructions",
  internship: "Fake internships",
  threats: "Threats or penalties",
  other: "Other",
};
export const channels = [
  "Unknown",
  "WhatsApp",
  "Telegram",
  "Email",
  "Phone",
  "Job portal",
  "Social media",
  "Other",
] as const;
export const states = [
  "pending",
  "approved",
  "rejected",
  "duplicate",
  "suspended",
  "withdrawn",
  "expired",
] as const;
export const roles = [
  "Recruiter",
  "Payment recipient",
  "Request website",
] as const;
export const kind = z.enum(Object.keys(labels) as (keyof typeof labels)[]);
export const category = z.enum(
  Object.keys(categories) as (keyof typeof categories)[],
);
export type Kind = keyof typeof labels;
export type Contact = { type: Kind; value: string };
const excluded = [
  ...indiaBoards.map((b) => b.host),
  ..."instahyre.com cutshort.io wellfound.com hirist.com iimjobs.com glassdoor.com jobhai.com naukri.in yahoo.co.uk googlemail.in outlook.in rediff.com protonmail.me mail.com fastmail.com live.in zoho.in forms.office.com docs.google.com bitly.com tiny.cc buff.ly ow.ly rebrand.ly".split(
    " ",
  ),
  ...directory.records.flatMap((r) => [
    ...r.officialDomains,
    ...[r.website, r.careersUrl]
      .filter(Boolean)
      .map((u) => new URL(u).hostname),
  ]),
  ..."gmail.com googlemail.com outlook.com live.com yahoo.com yahoo.in yahoo.co.in ymail.com rediffmail.com proton.me protonmail.com icloud.com aol.com zoho.com hotmail.com google.com goo.gl forms.gle microsoft.com office.com sharepoint.com onedrive.live.com microsoftonline.com github.com github.io telegram.me telegram.org t.me wa.me whatsapp.com facebook.com instagram.com x.com twitter.com youtube.com youtu.be linkedin.com lnkd.in naukri.com indeed.com indeed.co.in internshala.com apna.co shine.com foundit.in monster.com glassdoor.co.in glassdoor.com workday.com myworkdayjobs.com lever.co greenhouse.io bit.ly shorturl.at tinyurl.com t.co is.gd rb.gy cutt.ly linktr.ee zoom.us".split(
    " ",
  ),
];
export function blocked(host: string, extra: string[] = []) {
  return [...excluded, ...extra].some(
    (d) => host === d || host.endsWith("." + d),
  );
}
function hostname(raw: string) {
  if (!raw || /[\s@\\%]/u.test(raw)) return "";
  const host = new URL("https://" + raw).hostname.replace(/\.$/, "");
  return host.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(
      host,
    )
    ? host
    : "";
}
export function canonical({ type, value }: Contact) {
  const s = value.trim();
  if (!s || s.length > 512) return "";
  try {
    switch (type) {
      case "phone": {
        if (!/^\+?[\d ().-]+$/.test(s)) return "";
        const p = parsePhoneNumberFromString(s, {
          defaultCountry: "IN",
          extract: false,
        });
        return p?.isValid() ? p.number : "";
      }
      case "upi":
        return isPaymentAddress(s) ? s.toLowerCase() : "";
      case "email": {
        const [user, domain, ...rest] = s.split("@");
        if (
          rest.length ||
          !domain ||
          /[/:?#]/.test(domain) ||
          user.length > 64 ||
          !/^[a-z0-9!#$%&'*+/=?^_\x60{|}~.-]+$/i.test(user) ||
          /^\.|\.$|\.\./.test(user)
        )
          return "";
        const h = hostname(domain);
        return h && user.length + h.length < 254 ? user + "@" + h : "";
      }
      case "host": {
        if (
          /[\s\\]/.test(s) ||
          (!/^https?:\/\//i.test(s) &&
            !/^([^.\/:?#@]+\.)+[^./:?#@]+(?::\d+)?(?:[/?#]|$)/u.test(s))
        )
          return "";
        const u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
        return u.username || u.password ? "" : hostname(u.hostname);
      }
    }
  } catch {
    return "";
  }
}
export function masked(c: Contact) {
  const v = canonical(c);
  return (
    "•••" +
    (c.type === "upi" || c.type === "email"
      ? v.split("@")[0]
      : c.type === "host"
        ? v.split(".")[0]
        : v
    ).slice(-2)
  );
}
export function candidates(text: string) {
  const found = new Map<string, Contact>();
  let unsupported = false;
  function add(type: Kind, raw: string) {
    const value = canonical({ type, value: raw });
    if (value) found.set(type + ":" + value, { type, value });
    else if (type === "host") unsupported = true;
  }
  const remaining = text
    .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s<>"']+/gi, (url) => {
      add("host", url.replace(/[),.;]+$/, ""));
      return " ";
    })
    .replace(/[^\s<>,:;()@]{1,64}@[^\s<>,:;()@]{1,254}/gu, (v, i, s) => {
      const raw = v.replace(/[.!?]+$/, "");
      if (canonical({ type: "email", value: raw })) add("email", raw);
      else if (
        /\b(upi|pay|payment|transfer|deposit|gpay|phonepe|paytm)\b/i.test(
          s.slice(Math.max(0, i - 70), i) +
            " " +
            s.slice(i + v.length, i + v.length + 30),
        )
      )
        add("upi", raw);
      return " ";
    });
  for (const m of remaining.matchAll(
    /(?<![\w@.-])(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?![\w-])/gu,
  ))
    add("host", m[0]);
  for (const { number } of findPhoneNumbersInText(remaining, "IN"))
    add("phone", number.number);
  return { contacts: [...found.values()], unsupported };
}
export const sensitive = (s: string) =>
  /\b(?:[2-9]\d{3}[- ]?\d{4}[- ]?\d{4}|[a-z]{5}\d{4}[a-z]|(?:\d[ -]?){13,19})\b|\b(?:otp|pin|password|passcode|(?:bank )?account (?:no\.?|number))\s*(?:is\s+|[:=-]\s*)?\d{4,}|\b(?:password|passcode)\s*(?:is\s+|[:=]\s*)\S+/i.test(
    s,
  );
export const localDate = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
const privateText = z
  .string()
  .trim()
  .max(1000)
  .refine((s) => !sensitive(s));
export const meaningful = (s: string) =>
  (s.match(/[\p{L}\d]/gu)?.length ?? 0) >= 12 &&
  new Set(s.toLowerCase()).size >= 6;
const fields = { type: kind, value: z.string().trim().min(1).max(512) };
const valid = (c: Contact) => !!canonical(c);
const role = z.enum(roles);
const link = z
  .strictObject({ ...fields, role })
  .refine(valid)
  .refine((c) =>
    c.type === "upi"
      ? c.role === roles[1]
      : c.type === "host"
        ? c.role === roles[2]
        : c.role !== roles[2],
  );
const token = z.string().regex(/^[a-f0-9]{64}$/);
export const receipt = z.strictObject({ secret: token });
export const submission = z
  .strictObject({
    secret: token,
    key: token,
    contacts: z.array(link).min(1).max(10),
    company: z
      .string()
      .trim()
      .max(120)
      .refine((s) => !sensitive(s)),
    category,
    channel: z.enum(channels),
    date: z.union([z.literal(""), z.iso.date()]),
    offset: z.int().min(-840).max(720),
    description: privateText,
    excerpt: privateText,
    images: z.array(z.string().max(4194304)).max(2),
    confirmed: z.literal(true),
  })
  .refine((s) => s.category !== "other" || meaningful(s.description))
  .refine(
    (s) =>
      new Set(s.contacts.map((c) => c.type + ":" + canonical(c))).size ===
      s.contacts.length,
  );
export const dispute = z
  .strictObject({
    ...fields,
    reason: privateText.refine(meaningful),
    context: privateText,
    key: token,
  })
  .refine(valid);
const id = z.string().regex(/^[a-z0-9]{1,8}$/);
export const lookup = z
  .strictObject({
    contacts: z
      .array(z.strictObject({ ...fields, id }).refine(valid))
      .min(1)
      .max(10),
  })
  .refine(
    (x) => new Set(x.contacts.map((c) => c.id)).size === x.contacts.length,
  );
const count = z.int().nonnegative();
export const answer = z.strictObject({
  total: count,
  results: z
    .array(
      z.strictObject({
        id,
        status: z.enum(["checked", "excluded"]),
        count,
        categories: z.array(category),
        month: z
          .string()
          .regex(/^\d{4}-\d\d$/)
          .nullable(),
      }),
    )
    .max(10),
});
export type Answer = z.infer<typeof answer>;
export const policy = z.strictObject({
  pending: z.int(),
  active: z.int(),
  evidence: z.int(),
  cap: z.int(),
  disputes: z.int(),
  uploads: z.boolean(),
});
export const status = z.strictObject({ status: z.enum(states) });
export const accepted = z.strictObject({ ok: z.literal(true) });
