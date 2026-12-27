import {
  cleanField,
  validateRequest,
  validateResponse,
  type ResearchRequest,
  type ResearchResponse,
} from "../domain/research";

export type IncompleteReason =
  | "not configured"
  | "declined"
  | "offline"
  | "cancelled"
  | "timeout"
  | "quota"
  | "unavailable"
  | "invalid response"
  | "partial";
export type ResearchState =
  | { state: "pending" }
  | { state: "complete"; response: ResearchResponse }
  | { state: "incomplete"; reason: IncompleteReason; response?: ResearchResponse };

// The endpoint must be a same-origin path so the CSP (connect-src 'self')
// applies and no third party receives the request directly.
const configuredUrl = String(import.meta.env.VITE_RESEARCH_URL ?? "").trim();
export const endpoint = /^\/api\/[\w/-]+$/.test(configuredUrl)
  ? configuredUrl
  : "";
export const researchConfigured = !!endpoint;
export const destinations = String(
  import.meta.env.VITE_RESEARCH_DESTINATIONS ||
    "AuthenticateJobs research service (simulated fixtures, no external providers)",
)
  .split("|")
  .map((s) => s.trim())
  .filter(Boolean);
export const timeoutMs = 20000;

export const reasonText: Record<IncompleteReason, string> = {
  "not configured": "Public research is not available in this build.",
  declined: "You chose not to send research fields.",
  offline: "You are offline. Nothing was sent.",
  cancelled: "Research was cancelled.",
  timeout: "Research timed out.",
  quota: "The research limit has been reached. Try again later.",
  unavailable: "The research service is unavailable.",
  "invalid response": "The research service returned an unusable response.",
  partial: "Some research sources did not respond.",
};
export const retryable = (r: IncompleteReason) =>
  !["not configured", "declined"].includes(r);

export interface ResearchFields {
  employer: string;
  role: string;
  city: string;
  vacancyId: string;
  recruiter?: string;
  posterProfile?: string;
}

// Builds the exact payload shown in the consent preview.
export function payload(fields: ResearchFields, requestId: string) {
  const body: ResearchRequest = {
    requestId,
    employer: cleanField(fields.employer),
  };
  for (const key of ["role", "city", "vacancyId", "recruiter", "posterProfile"] as const) {
    // A profile address may end in a hyphen, which tidying would remove.
    const v = key === "posterProfile" ? (fields[key] ?? "").trim() : cleanField(fields[key] ?? "");
    if (v) body[key] = v;
  }
  return validateRequest(body);
}

export async function runResearch(
  request: ResearchRequest,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Exclude<ResearchState, { state: "pending" }>> {
  if (!endpoint) return { state: "incomplete", reason: "not configured" };
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return { state: "incomplete", reason: "offline" };
  const timeout = AbortSignal.timeout(timeoutMs);
  let res: Response;
  try {
    res = await fetcher(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch {
    if (signal.aborted) return { state: "incomplete", reason: "cancelled" };
    if (timeout.aborted) return { state: "incomplete", reason: "timeout" };
    return {
      state: "incomplete",
      reason:
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "offline"
          : "unavailable",
    };
  }
  if (res.status === 429) return { state: "incomplete", reason: "quota" };
  if (!res.ok) return { state: "incomplete", reason: "unavailable" };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    if (signal.aborted) return { state: "incomplete", reason: "cancelled" };
    return { state: "incomplete", reason: "invalid response" };
  }
  const checked = validateResponse(body, request.requestId);
  if (!checked.ok) return { state: "incomplete", reason: "invalid response" };
  const response = checked.value;
  if (!response.complete)
    return {
      state: "incomplete",
      reason:
        response.reason === "timeout" || response.reason === "unavailable"
          ? response.reason
          : "partial",
      response,
    };
  return { state: "complete", response };
}
