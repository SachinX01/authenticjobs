// Employee ratings from public search results. A page counts only when its
// address names exactly this company, so a similar name is never shown.
import { coreName } from "../src/domain/poster.ts";
import type { CompanyRating } from "../src/domain/research.ts";

const compact = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function readRatings(hits: { url: string; title: string; content: string }[], company: string[]): CompanyRating[] {
  const wanted = company.map((c) => compact(coreName(c))).filter((c) => c.length >= 3);
  const found = new Map<CompanyRating["site"], CompanyRating>();
  for (const h of hits) {
    let u: URL;
    try {
      u = new URL(h.url);
    } catch {
      continue;
    }
    const ambition = /(^|\.)ambitionbox\.com$/.test(u.hostname)
      ? u.pathname.match(/^\/(?:reviews\/([\w-]+?)-reviews|overview\/([\w-]+?)-overview)\/?$/i)
      : null;
    const glass = /(^|\.)glassdoor\.(?:co\.in|com)$/.test(u.hostname)
      ? u.pathname.match(/^\/Reviews\/([\w-]+?)-Reviews-E\d+\.htm$/i)
      : null;
    const slug = ambition?.[1] ?? ambition?.[2] ?? glass?.[1];
    if (!slug || !wanted.includes(compact(slug))) continue;
    const site = ambition ? "AmbitionBox" : "Glassdoor";
    const text = h.title + " " + h.content;
    const rating = Number(
      (ambition
        ? text.match(/(?:Rated|Overall Rating[^\d]{0,12})\s*([1-5](?:\.\d)?)\s*\/\s*5/i)
        : text.match(/([1-5](?:\.\d)?) out of 5/i))?.[1],
    );
    const reviews = text.match(/based on ([\d.,]+k?) (?:company )?reviews/i)?.[1];
    if (rating && !found.has(site)) found.set(site, { site, rating, reviews, url: h.url });
  }
  return [...found.values()];
}
