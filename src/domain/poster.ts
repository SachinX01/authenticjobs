// What the poster's own recent posts say about who they recruit for. These are
// self-written, so they never change the concern level.
export interface AuthorPost {
  url: string;
  text: string;
}
export interface Author {
  name: string;
  // The LinkedIn profile name from the address.
  profile: string;
  posts: AuthorPost[];
}

const compact = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hiring = /\b(?:hiring|vacanc(?:y|ies)|openings?|walk-?in|recruit\w*)\b/i;
export const recruitingWords = /\b(?:hr|human resources?|talent acquisition|recruit(?:er|ment|ing))\b/i;
// People usually write a company without its legal ending.
export const coreName = (s: string) =>
  s.replace(/(?:[\s,]+\(?(?:pvt|private|ltd|limited|llp|llc|inc)\b\.?\)?)+\s*$/i, "").trim();
const maxAge = 183 * 86400000;
// A LinkedIn post ID carries its creation time.
const created = (url: string) => {
  const id = url.match(/(?:activity|share|ugcPost)-(\d{19})/i)?.[1];
  return id ? Number(BigInt(id) >> 22n) : NaN;
};

export function posterEvidence(author: Author, company: string, now = Date.now()) {
  const wanted = compact(coreName(company));
  if (wanted.length < 3) return { posts: 0, title: "" };
  const recent = author.posts.filter(
    (p) => now - created(p.url) <= maxAge && compact(p.text).includes(wanted) && hiring.test(p.text),
  );
  // A sign-off such as "Regards, Asha Rao, HR Manager, Acme".
  const signOff = new RegExp(
    "regards[\\s,*]*(?:" + escape(author.name) + "[\\s,*]+)?([^\\n,]{2,60}?)[\\s,*]+" + escape(coreName(company)),
    "i",
  );
  const title =
    recent.map((p) => p.text.match(signOff)?.[1]?.trim() ?? "").find((t) => recruitingWords.test(t)) ?? "";
  return { posts: recent.length, title };
}
