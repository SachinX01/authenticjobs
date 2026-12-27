// Measures latency, provider calls (Tavily credits) per scan, cache use and
// failures against a running research server. Spends real credits in live
// mode: about 3 per scan with a role, 0 for cached repeats without one.
//   MEASURE_URL=http://127.0.0.1:8787 npm run measure
const base = process.env.MEASURE_URL || "http://127.0.0.1:8787";
const employers = (process.env.MEASURE_EMPLOYERS || "Tata Consultancy Services|Wipro|Conviction HR").split("|");
const post = async (body) => {
  const t = performance.now();
  try {
    const res = await fetch(base + "/api/research", {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ requestId: crypto.randomUUID(), ...body }),
      signal: AbortSignal.timeout(30000),
    });
    const json = res.ok ? await res.json() : undefined;
    return { ms: Math.round(performance.now() - t), status: res.status, json };
  } catch (e) {
    return { ms: Math.round(performance.now() - t), status: 0, error: e.name };
  }
};
const before = await (await fetch(base + "/api/health")).json();
console.log("Server:", before.provider, before.mode, "· used", before.monthlyUsed, "of", before.monthlyCap ?? "no cap");
const rows = [];
for (const employer of employers) {
  const fresh = await post({ employer, role: "Software Engineer", city: "Pune" });
  const repeat = await post({ employer });
  for (const [kind, r] of [["with role", fresh], ["repeat, no role", repeat]])
    rows.push({
      employer,
      kind,
      status: r.status,
      ms: r.ms,
      calls: r.json?.usage.calls ?? "-",
      complete: r.json?.complete ?? false,
      unavailable: r.json?.checks.filter((c) => c.status === "unavailable").length ?? "-",
      expires: r.json?.checks.find((c) => c.expiresAt)?.expiresAt?.slice(0, 10) ?? "-",
    });
}
console.table(rows);
const live = rows.filter((r) => r.kind === "with role" && r.status === 200).map((r) => r.ms).sort((a, b) => a - b);
const after = await (await fetch(base + "/api/health")).json();
console.log({
  medianMs: live[Math.floor(live.length / 2)],
  maxMs: live.at(-1),
  callsUsed: after.monthlyUsed - before.monthlyUsed,
  callsPerFreshScan: rows.find((r) => r.kind === "with role")?.calls,
  cachedRepeats: rows.filter((r) => r.kind === "repeat, no role" && r.calls === 0).length + "/" + employers.length,
  failures: rows.filter((r) => r.status !== 200 || !r.complete).length,
});
