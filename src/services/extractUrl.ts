// Client helper for optional server-side Job URL extraction.
// Falls back cleanly when extraction is unavailable or blocked by login walls.
export interface Poster {
  name: string;
  // The LinkedIn profile name from the address, for example "asha-rao".
  profile: string;
}
export type ExtractResult =
  | { ok: true; url: string; text: string; truncated: boolean; filtered: boolean; poster?: Poster }
  | { ok: false; error: string };

export const extractConfigured = () =>
  Boolean(import.meta.env.VITE_RESEARCH_URL);

export async function extractUrl(url: string, signal?: AbortSignal): Promise<ExtractResult> {
  if (!extractConfigured()) {
    return {
      ok: false,
      error: "Automatic link reading is unavailable in this build. Paste the job text or upload a screenshot instead.",
    };
  }
  try {
    const res = await fetch("/api/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      url?: string;
      text?: string;
      truncated?: boolean;
      filtered?: boolean;
      poster?: Poster;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.text) {
      return {
        ok: false,
        error: data.error || "Could not fetch details from this link. Paste the post text instead.",
      };
    }
    return {
      ok: true,
      url: data.url || url,
      text: data.text,
      truncated: Boolean(data.truncated),
      filtered: Boolean(data.filtered),
      poster: data.poster,
    };
  } catch {
    return {
      ok: false,
      error: "Could not reach the link extractor. Check your connection or paste the post text instead.",
    };
  }
}
