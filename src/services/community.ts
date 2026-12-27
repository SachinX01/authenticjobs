import type { ZodType } from "zod";
export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function post<T>(
  action: string,
  body: unknown,
  schema: ZodType<T>,
  admin = false,
  signal?: AbortSignal,
): Promise<T> {
  const timeout = AbortSignal.timeout(20000);
  const unavailable =
    "Community service unavailable. Your local scan is still available.";
  try {
    const res = await fetch(
      "/api/" + (admin ? "admin/" : "") + "community/" + action,
      {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "X-AJ": "community" },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );
    if (!res.ok) {
      const errors: Record<number, string> = {
        400: "Check the fields and remove sensitive information.",
        401: "Sign in again or check your password.",
        403: "Access unavailable for this origin or account.",
        404: "Receipt or record unavailable.",
        409: "Conflicting or repeated request. Refresh the record before deciding.",
        413: "Upload too large.",
        415: "Image rejected. Redact and resize it or explicitly remove it to send text only.",
        422: "Check the selected contacts and supporting details. Shared or official hosts may be excluded.",
        429: "Too many attempts. Wait one minute and retry.",
      };
      throw new Error(errors[res.status] || unavailable);
    }
    return schema.parse(await res.json());
  } catch (e) {
    if (timeout.aborted) throw Error("Request timed out. Retry when ready.");
    if (e instanceof Error && e.constructor === Error) throw e;
    throw Error(unavailable);
  }
}
