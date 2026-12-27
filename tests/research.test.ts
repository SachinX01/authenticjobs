import { afterEach, expect, it, vi } from "vitest";
import { createHandler } from "../server/handler";
import { readConfig } from "../server/config";
import {
  simulatedProvider,
  unapprovedProvider,
  type Provider,
} from "../server/providers";
import { validateRequest } from "../src/domain/research";

const id = () => crypto.randomUUID();
const config = (env: Record<string, string> = {}) =>
  readConfig({ RESEARCH_SIMULATED_DELAY_MS: "0", ...env });
const post = (body: unknown, init: RequestInit = {}) =>
  new Request("http://127.0.0.1:5173/api/research", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:5173" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
const ip = { ip: "127.0.0.1" };
const quiet = { log: () => {} };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("accepts only confirmed public fields", () => {
  const ok = validateRequest({ requestId: id(), employer: "Northwind Talent", role: "Analyst", city: "Pune", vacancyId: "NW-2041" });
  expect(ok.ok).toBe(true);
  for (const bad of [
    { requestId: id(), employer: "Northwind", message: "full text" },
    { requestId: id(), employer: "hr@northwind.example" },
    { requestId: id(), employer: "Northwind", role: "call 9876543210" },
    { requestId: id(), employer: "Northwind", city: "https://evil.example" },
    { requestId: id(), employer: "Northwind", vacancyId: "9876543210" },
    { requestId: id(), employer: "Northwind", vacancyId: "123412341234" },
    { requestId: id(), employer: "x".repeat(81) },
    { requestId: "1", employer: "Northwind" },
    { requestId: id() },
    [],
  ])
    expect(validateRequest(bad).ok).toBe(false);
});

it("returns labelled simulated research with approved links only", async () => {
  const events: Record<string, unknown>[] = [];
  const handle = createHandler(config(), simulatedProvider(0), { log: (e) => events.push(e) });
  const requestId = id();
  const res = await handle(post({ requestId, employer: "Northwind Talent", vacancyId: "NW-2041" }), ip);
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const body = await res.json();
  expect(body).toMatchObject({ requestId, mode: "simulated", complete: true });
  expect(body.checks).toHaveLength(9);
  expect(body.checks.find((c: { id: string }) => c.id === "listings").status).toBe("matched");
  for (const c of body.checks)
    for (const s of c.sources) expect(new URL(s.url).hostname).toMatch(/\.example$/);
  // Logs carry status and timing only, never submitted fields.
  expect(JSON.stringify(events)).not.toMatch(/Northwind|NW-2041/);
});

it("rejects unsafe requests before research", async () => {
  const handle = createHandler(config({ RESEARCH_RATE_PER_MINUTE: "3" }), simulatedProvider(0), quiet);
  const good = { requestId: id(), employer: "Northwind" };
  expect((await handle(new Request("http://127.0.0.1:5173/api/research"), ip)).status).toBe(405);
  expect((await handle(post(good, { headers: { "content-type": "text/plain" } }), ip)).status).toBe(415);
  expect((await handle(post(good, { headers: { "content-type": "application/json", origin: "https://evil.example" } }), ip)).status).toBe(403);
  expect((await handle(post(good, { headers: { "content-type": "application/json", "sec-fetch-site": "cross-site" } }), ip)).status).toBe(403);
  expect((await handle(post("{" + " ".repeat(3000) + "}"), { ip: "10.0.0.2" })).status).toBe(413);
  expect((await handle(post("not json"), { ip: "10.0.0.3" })).status).toBe(400);
  expect((await handle(post({ ...good, extra: 1 }), { ip: "10.0.0.4" })).status).toBe(400);
  const limited = createHandler(config({ RESEARCH_RATE_PER_MINUTE: "2" }), simulatedProvider(0), quiet);
  expect((await limited(post({ ...good, requestId: id() }), ip)).status).toBe(200);
  expect((await limited(post({ ...good, requestId: id() }), ip)).status).toBe(200);
  expect((await limited(post({ ...good, requestId: id() }), ip)).status).toBe(429);
});

it("enforces cost controls and keeps paid providers disabled", async () => {
  const capped = createHandler(config({ RESEARCH_MONTHLY_CALLS: "3" }), simulatedProvider(0), quiet);
  expect((await capped(post({ requestId: id(), employer: "Northwind", role: "Analyst" }), ip)).status).toBe(200);
  expect((await capped(post({ requestId: id(), employer: "Northwind", role: "Analyst" }), ip)).status).toBe(429);
  const paid = createHandler(config({ RESEARCH_PROVIDER: "tavily" }), unapprovedProvider("tavily"), quiet);
  expect((await paid(post({ requestId: id(), employer: "Northwind" }), ip)).status).toBe(503);
  const quota = createHandler(config(), simulatedProvider(0), quiet);
  expect((await quota(post({ requestId: id(), employer: "Quota Example Co" }), ip)).status).toBe(429);
});

it("marks timeouts unavailable and stops on cancellation", async () => {
  const handle = createHandler(config({ RESEARCH_TIMEOUT_MS: "30" }), simulatedProvider(0), quiet);
  const res = await handle(post({ requestId: id(), employer: "Slowbridge Systems" }), ip);
  const body = await res.json();
  expect(body).toMatchObject({ complete: false, reason: "timeout" });
  expect(body.checks.every((c: { status: string }) => c.status === "unavailable")).toBe(true);
  const controller = new AbortController();
  const slow = createHandler(config({ RESEARCH_TIMEOUT_MS: "5000" }), simulatedProvider(0), quiet);
  const pending = slow(post({ requestId: id(), employer: "Slowbridge Systems" }, { signal: controller.signal }), ip);
  setTimeout(() => controller.abort(), 20);
  expect((await pending).status).toBe(499);
});

it("caches public employer facts and serves expired facts when the provider fails", async () => {
  let time = Date.parse("2026-12-27T00:00:00Z");
  let fail = false;
  const at = new Date(time).toISOString();
  const provider: Provider = {
    id: "fixture",
    mode: "simulated",
    paid: false,
    callsPerScan: 1,
    hosts: ["ok.example"],
    async research() {
      if (fail) throw new Error("down");
      return [
        { id: "website", status: "matched", summary: "Found.", sources: [{ title: "Site", url: "https://ok.example/", publisher: "OK", checkedAt: at }] },
        { id: "careers", status: "matched", summary: "Found.", sources: [{ title: "Bad", url: "https://not-approved.example/", publisher: "X", checkedAt: at }] },
      ];
    },
  };
  const handle = createHandler(config({ RESEARCH_CACHE_DAYS: "1" }), provider, { now: () => time, log: () => {} });
  const first = await (await handle(post({ requestId: id(), employer: "Cache Co" }), ip)).json();
  const careers = first.checks.find((c: { id: string }) => c.id === "careers");
  expect(careers.status).toBe("unavailable");
  expect(careers.sources).toEqual([]);
  expect(first.checks.find((c: { id: string }) => c.id === "press").status).toBe("not checked");
  const cached = await (await handle(post({ requestId: id(), employer: "cache co" }), ip)).json();
  expect(cached.usage.calls).toBe(0);
  time += 2 * 86400000;
  fail = true;
  const stale = await (await handle(post({ requestId: id(), employer: "Cache Co" }), ip)).json();
  expect(stale.complete).toBe(false);
  expect(stale.checks.find((c: { id: string }) => c.id === "website").status).toBe("expired");
});

it("client sends exactly the previewed fields and maps failures to incomplete", async () => {
  vi.stubEnv("VITE_RESEARCH_URL", "/api/research");
  const { runResearch, payload } = await import("../src/services/research");
  const handle = createHandler(config(), simulatedProvider(0), quiet);
  const sent: string[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push(String(init.body));
    return handle(post(String(init.body), { signal: init.signal }), ip);
  }) as unknown as typeof fetch;
  const req = payload({ employer: " Northwind  Talent ", role: "", city: "Mumbai", vacancyId: "" }, id());
  expect(req.ok).toBe(true);
  if (!req.ok) return;
  const done = await runResearch(req.value, new AbortController().signal, fetcher);
  expect(done.state).toBe("complete");
  expect(Object.keys(JSON.parse(sent[0])).sort()).toEqual(["city", "employer", "requestId"]);
  expect(JSON.parse(sent[0]).employer).toBe("Northwind Talent");
  const status = (code: number) => (async () => new Response("{}", { status: code })) as unknown as typeof fetch;
  const signal = new AbortController().signal;
  expect(await runResearch(req.value, signal, status(429))).toMatchObject({ reason: "quota" });
  expect(await runResearch(req.value, signal, status(503))).toMatchObject({ reason: "unavailable" });
  expect(await runResearch(req.value, signal, status(200))).toMatchObject({ reason: "invalid response" });
  const broken = (async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
  expect(await runResearch(req.value, signal, broken)).toMatchObject({ reason: "unavailable" });
  const aborted = new AbortController();
  aborted.abort();
  const respectful = (async (_: string, init: RequestInit) => {
    init.signal?.throwIfAborted();
    return new Response("{}");
  }) as unknown as typeof fetch;
  expect(await runResearch(req.value, aborted.signal, respectful)).toMatchObject({ reason: "cancelled" });
  const timeout = await runResearch(
    { requestId: req.value.requestId, employer: "Slowbridge" },
    signal,
    (async (_: string, init: RequestInit) =>
      createHandler(config({ RESEARCH_TIMEOUT_MS: "20" }), simulatedProvider(0), quiet)(post(String(init.body)), ip)) as unknown as typeof fetch,
  );
  expect(timeout).toMatchObject({ state: "incomplete", reason: "timeout" });
});

it("reports research as not configured by default", async () => {
  const { runResearch, researchConfigured } = await import("../src/services/research");
  expect(researchConfigured).toBe(false);
  let called = false;
  const fetcher = (async () => {
    called = true;
    return new Response("{}");
  }) as unknown as typeof fetch;
  expect(await runResearch({ requestId: id(), employer: "Northwind" }, new AbortController().signal, fetcher)).toMatchObject({ reason: "not configured" });
  expect(called).toBe(false);
});

it("reports health without private data and handles missing provider credentials", async () => {
  const { selectProvider } = await import("../server/providers");
  // RESEARCH_PROVIDER=tavily with no key: the live factory returns nothing.
  const provider = selectProvider("tavily", 0, () => undefined);
  const handle = createHandler(config({ RESEARCH_PROVIDER: "tavily", RESEARCH_PAID_CALLS: "enabled", RESEARCH_MONTHLY_CALLS: "600" }), provider, quiet);
  const health = await (await handle(new Request("http://127.0.0.1:5173/api/health"), ip)).json();
  expect(health).toMatchObject({ status: "ok", provider: "tavily", ready: false, monthlyUsed: 0 });
  const body = await (await handle(post({ requestId: id(), employer: "Infosys" }), ip)).json();
  expect(body).toMatchObject({ complete: false, reason: "unavailable" });
  expect(body.checks.every((c: { status: string }) => c.status === "unavailable")).toBe(true);
  vi.stubEnv("VITE_RESEARCH_URL", "/api/research");
  const { runResearch } = await import("../src/services/research");
  const outcome = await runResearch(
    { requestId: id(), employer: "Infosys" },
    new AbortController().signal,
    (async (_: string, init: RequestInit) => handle(post(String(init.body)), ip)) as unknown as typeof fetch,
  );
  expect(outcome).toMatchObject({ state: "incomplete", reason: "unavailable" });
  const ok = createHandler(config(), simulatedProvider(0), quiet);
  await ok(post({ requestId: id(), employer: "Northwind Talent", role: "Analyst" }), ip);
  const h2 = await (await ok(new Request("http://127.0.0.1:5173/api/health"), ip)).json();
  expect(h2).toMatchObject({ ready: true, mode: "simulated", monthlyUsed: 3, cacheEntries: 1 });
  expect(JSON.stringify(h2)).not.toMatch(/Northwind|Analyst/);
});
