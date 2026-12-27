// Optional server-side URL extraction for Job URL mode.
// Uses Tavily Extract when configured with TAVILY_API_KEY and paid calls
// enabled; never fetches arbitrary private/loopback addresses (SSRF guard).
import type { ResearchConfig } from "./config.ts";
import { crossOrigin } from "./handler.ts";

const maxChars = 30_000;

const cutMarkers = [
  /^\s*(?:#{1,4}\s*)?(?:more relevant posts|explore content categories|people also viewed|related posts|recommended posts|more from linkedin|see more comments|to view or add a comment|sign in to view more content|sign in to view more comments|add a comment\.{0,3}|most recent|most relevant|linkedin\s*©|©\s*\d{4}\s*linkedin)\b/i,
];
const anonymousCommentStart =
  /^\s*(?:!\[[^\]]*\]\(\s*\)|(?:i['’]?m |i am )?int(?:e)?rest(?:ed|ing)\b.*|cfbr\.?|commenting for better reach\.?|please consider\b.*|kindly consider\b.*|sent you a dm\b.*|dm sent\b.*)$/i;
const chromeLine =
  /^\s*(?:skip to main content|agree\s*&\s*join linkedin|join now|sign in|forgot password\??|by clicking continue\b.*|you agree to linkedin[’']s\b.*|report this (?:post|comment)|like|comment|share|repost|send|\d+\s+reactions?|\d+\s+comments?)\s*$/i;

// Unwraps Tavily's stray mid-word bold markers inside hashtags (e.g. #O**p**erationsJobs).
const unwrapInlineBold = (line: string) =>
  line.replace(/(#\S*)\*\*/g, (m) => m.replace(/\*\*/g, ""));

// Detects LinkedIn posts even when submitted via lnkd.in short links or when
// Tavily returns the resolved LinkedIn page content.
function looksLikeLinkedInPost(url: string, raw: string) {
  try {
    const u = new URL(url);
    if (/(^|\.)lnkd\.in$/i.test(u.hostname)) return true;
    if (/(^|\.)linkedin\.com$/i.test(u.hostname) && /^\/(?:posts|feed\/update)\//i.test(u.pathname))
      return true;
  } catch {
    // fall through to content check
  }
  return /linkedin[’']s\s+\[user agreement\]|\/legal\/user-agreement\?trk=linkedin|agree\s*&\s*join linkedin/i.test(raw);
}

// Trims nav chrome, legal/login disclaimers, unrelated posts, and ALL comments.
export function cleanExtractedPost(raw: string, url: string): { text: string; filtered: boolean } {
  const isLinkedInPost = looksLikeLinkedInPost(url, raw);
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  let filtered = false;
  let bodyChars = 0;

  for (const rawLine of lines) {
    const line = unwrapInlineBold(rawLine);
    const t = line.trim();
    if (cutMarkers.some((re) => re.test(t))) {
      filtered = true;
      break;
    }
    if (isLinkedInPost && /^(?:#{1,4}\s*)?\d*\s*comments?\s*$/i.test(t)) {
      filtered = true;
      break;
    }
    if (chromeLine.test(t)) {
      filtered = true;
      continue;
    }
    // Cut at the start of any LinkedIn comment dump (empty image separator or
    // common applicant comment starters like "Intrested", "CFBR", etc.).
    if (isLinkedInPost && bodyChars >= 80 && anonymousCommentStart.test(t)) {
      filtered = true;
      break;
    }
    kept.push(line);
    bodyChars += t.length;
  }

  const text = kept
    .join("\n")
    // Drop avatars, and keep only the words of LinkedIn and email links.
    // Other links, such as application forms, stay visible for checking.
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\((?:mailto:|https?:\/\/(?:[\w-]+\.)?linkedin\.com\/)[^)]*\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: text || raw.trim(), filtered };
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

function isPrivateHost(host: string) {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" || h.startsWith("["))
    return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function validateExtractUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Enter a valid job link." };
  const s = raw.trim();
  if (!s || s.length > 2000) return { ok: false, error: "Enter a valid job link." };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
  } catch {
    return { ok: false, error: "Enter a valid HTTP or HTTPS web address." };
  }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password)
    return { ok: false, error: "Use a public HTTP or HTTPS link without login details." };
  if (!u.hostname.includes(".") || isPrivateHost(u.hostname))
    return { ok: false, error: "Only public web addresses can be extracted." };
  return { ok: true, url: u.toString() };
}

export function createExtractHandler(
  config: ResearchConfig,
  apiKey: string | undefined,
  fetcher: typeof fetch = fetch,
  // Charges one call against the limits shared with research.
  spend?: (ip: string) => "rate" | "quota" | undefined,
) {
  return async function handleExtract(req: Request, { ip = "unknown" } = {}): Promise<Response> {
    if (req.method !== "POST") return json(405, { ok: false, error: "Method not allowed." });
    if (crossOrigin(req, config.allowedOrigins))
      return json(403, { ok: false, error: "Request not allowed from this site.", fallback: true });
    if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? ""))
      return json(415, { ok: false, error: "Invalid request." });
    let body: { url?: unknown };
    try {
      body = (await req.json()) as { url?: unknown };
    } catch {
      return json(400, { ok: false, error: "Invalid request." });
    }
    const checked = validateExtractUrl(body?.url);
    if (!checked.ok) return json(400, { ok: false, error: checked.error, fallback: true });

    if (config.provider !== "tavily" || !config.paidCallsEnabled || !apiKey?.trim()) {
      return json(503, {
        ok: false,
        error: "Automatic link extraction is not configured in this build. Paste the job text instead.",
        fallback: true,
      });
    }

    const blocked = spend?.(ip);
    if (blocked)
      return json(429, {
        ok: false,
        error:
          blocked === "rate"
            ? "Too many link requests. Wait a minute, or paste the job text instead."
            : "The link reading limit for this month is used up. Paste the job text instead.",
        fallback: true,
      });

    const signal = AbortSignal.any([
      req.signal,
      AbortSignal.timeout(Math.min(Math.max(config.providerTimeoutMs, 4000), 15000)),
    ]);

    try {
      const res = await fetcher("https://api.tavily.com/extract", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + apiKey.trim(),
        },
        body: JSON.stringify({ urls: [checked.url] }),
        signal,
      });
      if (!res.ok) {
        return json(502, {
          ok: false,
          error: "Could not read this link automatically (the site may block access or require login).",
          fallback: true,
        });
      }
      const data = (await res.json()) as {
        results?: { url?: string; raw_content?: string }[];
        failed_results?: { url?: string; error?: string }[];
      };
      const raw = data.results?.[0]?.raw_content?.trim() ?? "";
      if (!raw || raw.length < 40) {
        return json(422, {
          ok: false,
          error: "This page returned too little readable text (it may require login). Paste the post text or upload a screenshot instead.",
          fallback: true,
        });
      }
      const cleaned = cleanExtractedPost(raw, checked.url);
      const text = cleaned.text.length > maxChars ? cleaned.text.slice(0, maxChars) : cleaned.text;
      return json(200, {
        ok: true,
        url: checked.url,
        text,
        truncated: cleaned.text.length > maxChars,
        filtered: cleaned.filtered,
        source: "tavily",
      });
    } catch {
      return json(502, {
        ok: false,
        error: "Link extraction timed out or failed. Paste the post text or upload a screenshot instead.",
        fallback: true,
      });
    }
  };
}
