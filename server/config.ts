// Research server settings. Every value comes from the server environment.
// Provider keys are read here and never returned to the browser.
export interface ResearchConfig {
  provider: string;
  paidCallsEnabled: boolean;
  perScanCallCap: number;
  monthlyCallCap: number;
  rateLimitPerMinute: number;
  providerTimeoutMs: number;
  cacheTtlDays: number;
  allowedOrigins: string[];
  simulatedDelayMs: number;
}

type Env = Record<string, string | undefined>;
const number = (v: string | undefined, fallback: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : fallback;
};

export function readConfig(env: Env): ResearchConfig {
  return {
    provider: env.RESEARCH_PROVIDER || "simulated",
    // Paid calls stay off until a provider, budget and cap are approved.
    paidCallsEnabled: env.RESEARCH_PAID_CALLS === "enabled",
    perScanCallCap: number(env.RESEARCH_PER_SCAN_CALLS, 6, 20),
    monthlyCallCap: number(env.RESEARCH_MONTHLY_CALLS, 0, 100000),
    rateLimitPerMinute: number(env.RESEARCH_RATE_PER_MINUTE, 10, 120),
    providerTimeoutMs: number(env.RESEARCH_TIMEOUT_MS, 8000, 30000),
    cacheTtlDays: number(env.RESEARCH_CACHE_DAYS, 7, 30),
    allowedOrigins: (env.RESEARCH_ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    simulatedDelayMs: number(env.RESEARCH_SIMULATED_DELAY_MS, 700, 20000),
  };
}
