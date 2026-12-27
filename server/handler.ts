import {
  checkIds,
  employerFacts,
  validateRequest,
  type RelatedPost,
  type ResearchCheck, type CompanyRating,
  type ResearchResponse,
} from "../src/domain/research.ts";
import type { ResearchConfig } from "./config.ts";
import { QuotaError, type Provider } from "./providers.ts";

// Optional persistence for the cache and monthly usage, so restarts during a
// demo neither repeat paid lookups nor reset the spending cap.
export interface Store {
  load(): { cache?: [string, Cached][]; usage?: { month: string; calls: number } } | undefined;
  save(state: { cache: [string, Cached][]; usage: { month: string; calls: number } }): void;
}
// HTTPS links only, on an approved host or one of its subdomains.
export function allowedLink(url: string, hosts: string[]) {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    return (
      u.protocol === "https:" && !u.username && !u.password && !u.port &&
      hosts.some((d) => h === d || h.endsWith("." + d))
    );
  } catch {
    return false;
  }
}

export const maxBodyBytes = 2048;

// Browsers may call the API only from the app's own origin or an approved one.
export function crossOrigin(request: Request, allowed: string[]) {
  const origin = request.headers.get("origin");
  return (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (!!origin && origin !== new URL(request.url).origin && !allowed.includes(origin))
  );
}
type Log = (event: Record<string, unknown>) => void;
export interface Cached {
  checks: ResearchCheck[];
  ratings?: CompanyRating[];
  expiresAt: number;
}

const json = (status: number, body: unknown, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });

// Creates the Deep Scan research endpoint. It accepts only the confirmed
// public fields in the shared schema, calls one configured provider and
// never fetches arbitrary URLs. Private inputs are never logged.
export function createHandler(
  config: ResearchConfig,
  provider: Provider,
  {
    now = () => Date.now(),
    log = ((e) => console.log(JSON.stringify(e))) as Log,
    store,
  }: { now?: () => number; log?: Log; store?: Store } = {},
) {
  const hits = new Map<string, number[]>();
  const saved = store?.load();
  const cache = new Map<string, Cached>(saved?.cache ?? []);
  const usage = { month: "", calls: 0, ...saved?.usage };
  const persist = () => {
    try {
      store?.save({ cache: [...cache], usage: { month: usage.month, calls: usage.calls } });
    } catch {
      log({ event: "store", error: "save failed" });
    }
  };
  const ttl = config.cacheTtlDays * 86400000;

  function limited(ip: string) {
    const t = now();
    const recent = (hits.get(ip) ?? []).filter((x) => t - x < 60000);
    if (recent.length >= config.rateLimitPerMinute) return true;
    recent.push(t);
    hits.set(ip, recent);
    if (hits.size > 5000) hits.delete(hits.keys().next().value!);
    return false;
  }
  function monthUsage() {
    const month = new Date(now()).toISOString().slice(0, 7);
    if (usage.month !== month) Object.assign(usage, { month, calls: 0 });
    return usage;
  }
  function sanitize(checks: ResearchCheck[], extraHosts: string[] = []) {
    const hosts = [...provider.hosts, ...extraHosts];
    const at = new Date(now()).toISOString();
    const out: ResearchCheck[] = [];
    for (const id of checkIds) {
      const c = checks.find((x) => x.id === id);
      if (!c) {
        out.push({ id, status: "not checked", summary: "Not checked.", sources: [] });
        continue;
      }
      const sources = c.sources.filter((s) => allowedLink(s.url, hosts));
      const dropped =
        sources.length < c.sources.length &&
        !sources.length &&
        (c.status === "matched" || c.status === "conflicting");
      const groups = c.groups
        ?.map((g) => ({ ...g, copies: g.copies.filter((x) => allowedLink(x.url, hosts)) }))
        .filter((g) => g.copies.length);
      out.push({
        ...c,
        groups,
        status: dropped ? "unavailable" : c.status,
        summary: dropped
          ? "A source outside the approved list was removed."
          : c.summary,
        sources,
        checkedAt: c.checkedAt ?? at,
        expiresAt: employerFacts.includes(id)
          ? new Date(now() + ttl).toISOString()
          : undefined,
      });
    }
    return out;
  }

  // Lets another endpoint share the rate limit and the monthly spending cap.
  function spend(ip: string): "rate" | "quota" | undefined {
    if (limited(ip)) return "rate";
    const month = monthUsage();
    if (!config.monthlyCallCap || month.calls + 1 > config.monthlyCallCap) return "quota";
    month.calls += 1;
    persist();
  }

  async function handle(
    request: Request,
    { ip }: { ip: string },
  ): Promise<Response> {
    const started = now();
    const finish = (res: Response, extra: Record<string, unknown> = {}) => {
      log({ event: "research", status: res.status, ms: now() - started, mode: provider.mode, ...extra });
      return res;
    };
    const url = new URL(request.url);
    // Monitoring: configuration and usage only. No submitted fields.
    if (url.pathname === "/api/health" && request.method === "GET") {
      const m = monthUsage();
      return json(200, {
        status: "ok",
        provider: provider.id,
        mode: provider.mode,
        paidCalls: config.paidCallsEnabled,
        monthlyCap: config.monthlyCallCap || null,
        monthlyUsed: m.calls,
        cacheEntries: cache.size,
        ready: !provider.paid || (config.paidCallsEnabled && !!config.monthlyCallCap && provider.callsPerScan > 0),
      });
    }
    if (url.pathname !== "/api/research") return finish(json(404, { error: "not found" }));
    if (request.method !== "POST")
      return finish(json(405, { error: "method" }, { allow: "POST" }));
    if (crossOrigin(request, config.allowedOrigins))
      return finish(json(403, { error: "origin" }));
    if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? ""))
      return finish(json(415, { error: "content type" }));
    if (Number(request.headers.get("content-length") ?? 0) > maxBodyBytes)
      return finish(json(413, { error: "too large" }));
    if (limited(ip)) return finish(json(429, { error: "rate" }, { "retry-after": "60" }));
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > maxBodyBytes)
      return finish(json(413, { error: "too large" }));
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return finish(json(400, { error: "Invalid JSON." }));
    }
    const checked = validateRequest(body);
    if (!checked.ok) return finish(json(400, { error: checked.error }));
    const q = checked.value;

    const calls = provider.callsFor?.(q) ?? provider.callsPerScan;
    // Cost controls apply before any outbound call.
    if (provider.paid && (!config.paidCallsEnabled || !config.monthlyCallCap))
      return finish(json(503, { error: "unavailable" }), { reason: "paid calls disabled" });
    if (calls > config.perScanCallCap)
      return finish(json(503, { error: "unavailable" }), { reason: "per-scan cap" });
    const month = monthUsage();
    if (config.monthlyCallCap && month.calls + calls > config.monthlyCallCap)
      return finish(json(429, { error: "quota" }), { reason: "monthly cap" });

    const key = q.employer.toLowerCase();
    const cached = cache.get(key);
    const fresh = cached && cached.expiresAt > now() ? cached : undefined;
    const respond = (checks: ResearchCheck[], extra: Partial<ResearchResponse>, tag: string) => {
      const incomplete = checks.some((c) => c.status === "unavailable" || c.status === "expired");
      const response: ResearchResponse = {
        requestId: q.requestId,
        provider: provider.id,
        mode: provider.mode,
        complete: !incomplete,
        reason: incomplete ? "partial" : undefined,
        checks,
        usage: {
          calls: tag === "cache" ? 0 : calls,
          perScanCap: config.perScanCallCap,
          monthlyRemaining: config.monthlyCallCap
            ? Math.max(0, config.monthlyCallCap - month.calls)
            : null,
        },
        ...extra,
      };
      const counts: Record<string, number> = {};
      for (const c of checks) counts[c.status] = (counts[c.status] ?? 0) + 1;
      return finish(json(200, response), { source: tag, counts });
    };

    if (fresh && !q.role && !q.vacancyId && !q.recruiter && !q.posterProfile)
      return respond(
        checkIds.map(
          (id) =>
            fresh.checks.find((c) => c.id === id) ?? {
              id,
              status: "not checked",
              summary: "Add a role or vacancy ID to compare listings.",
              sources: [],
            },
        ),
        { ratings: fresh.ratings },
        "cache",
      );

    const timeout = AbortSignal.timeout(config.providerTimeoutMs);
    const signal = AbortSignal.any([request.signal, timeout]);
    month.calls += calls;
    try {
      const result = await provider.research(q, signal);
      const checks = Array.isArray(result)
        ? sanitize(result)
        : sanitize(result.checks, result.hosts);
      cache.set(key, {
        checks: checks.filter(
          (c) =>
            employerFacts.includes(c.id) &&
            ["matched", "conflicting", "no match"].includes(c.status),
        ),
        expiresAt: now() + ttl,
      });
      if (cache.size > 1000) cache.delete(cache.keys().next().value!);
      persist();
      // Posts name people, so they are returned but never cached.
      const posts: RelatedPost[] | undefined = Array.isArray(result)
        ? undefined
        : result.posts?.filter((p) => allowedLink(p.url, provider.hosts));
      const found = Array.isArray(result) ? undefined : result.poster;
      const poster = found && allowedLink(found.url, provider.hosts) ? found : undefined;
      const ratings = Array.isArray(result) ? undefined : result.ratings?.filter((x) => allowedLink(x.url, provider.hosts));
      const entry = cache.get(key);
      if (entry && ratings?.length) {
        entry.ratings = ratings;
        persist();
      }
      return respond(checks, { posts, poster, ratings }, "provider");
    } catch (error) {
      if (request.signal.aborted) return finish(new Response(null, { status: 499 }), { reason: "cancelled" });
      if (error instanceof QuotaError)
        return finish(json(429, { error: "quota" }), { reason: "provider quota" });
      persist();
      const reason = timeout.aborted ? "timeout" : "unavailable";
      // Serve dated but expired employer facts rather than nothing.
      const stale = cached?.checks ?? [];
      const checks = checkIds.map((id): ResearchCheck => {
        const old = stale.find((c) => c.id === id);
        if (old && fresh) return old;
        return old
          ? { ...old, status: "expired", summary: "Last checked " + old.checkedAt?.slice(0, 10) + ". " + old.summary }
          : { id, status: "unavailable", summary: "The research provider did not respond.", sources: [] };
      });
      return respond(checks, { complete: false, reason }, reason);
    }
  }
  return Object.assign(handle, { spend });
}
