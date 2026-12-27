import { describe, expect, it, vi } from "vitest";
import { readConfig } from "../server/config";
import { createExtractHandler } from "../server/extract";
import { createHandler } from "../server/handler";
import { selectProvider } from "../server/providers";

const setup = (env: Record<string, string> = {}) => {
  const config = readConfig({
    RESEARCH_PROVIDER: "tavily",
    RESEARCH_PAID_CALLS: "enabled",
    RESEARCH_MONTHLY_CALLS: "100",
    ...env,
  });
  const tavily = vi.fn(async () =>
    new Response(JSON.stringify({ results: [{ raw_content: "We are hiring a Software Engineer in Mumbai. Apply now." }] })),
  );
  const research = createHandler(config, selectProvider("simulated", 0), { log: () => {} });
  const extract = createExtractHandler(config, "tvly-test", tavily as unknown as typeof fetch, research.spend);
  return { research, extract, tavily };
};
const request = (headers: Record<string, string> = {}) =>
  new Request("http://127.0.0.1/api/extract", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ url: "https://example.com/jobs/1" }),
  });

describe("link reading limits", () => {
  it("rejects other sites and non-JSON requests before any paid call", async () => {
    const { extract, tavily } = setup();
    expect((await extract(request({ origin: "https://evil.example" }))).status).toBe(403);
    expect((await extract(request({ "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await extract(request({ "content-type": "text/plain" }))).status).toBe(415);
    expect(tavily).not.toHaveBeenCalled();
  });

  it("limits requests per address each minute", async () => {
    const { extract, tavily } = setup({ RESEARCH_RATE_PER_MINUTE: "2" });
    const call = async (ip: string) => (await extract(request(), { ip })).status;
    expect([await call("a"), await call("a"), await call("a"), await call("b")]).toEqual([200, 200, 429, 200]);
    expect(tavily).toHaveBeenCalledTimes(3);
  });

  it("stops at the monthly cap shared with research", async () => {
    const { research, extract, tavily } = setup({ RESEARCH_MONTHLY_CALLS: "1" });
    expect((await extract(request())).status).toBe(200);
    expect((await extract(request())).status).toBe(429);
    expect(tavily).toHaveBeenCalledTimes(1);
    const health = await research(new Request("http://127.0.0.1/api/health"), { ip: "a" });
    expect(((await health.json()) as { monthlyUsed: number }).monthlyUsed).toBe(1);
  });

  it("makes no paid call without a monthly cap", async () => {
    const { extract, tavily } = setup({ RESEARCH_MONTHLY_CALLS: "0" });
    expect((await extract(request())).status).toBe(429);
    expect(tavily).not.toHaveBeenCalled();
  });
});
