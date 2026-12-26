// Local Deep Scan research server. Binds to loopback by default.
// Run with `npm run research:server`. Node 26 strips the TypeScript types.
import { createServer } from "node:http";
import { readConfig } from "./config.ts";
import { selectProvider } from "./providers.ts";
import { createHandler, maxBodyBytes } from "./handler.ts";

const config = readConfig(process.env);
const provider = selectProvider(config.provider, config.simulatedDelayMs);
const handle = createHandler(config, provider);
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 8787);
const trustProxy = process.env.RESEARCH_TRUST_PROXY === "1";

const server = createServer(async (req, res) => {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) controller.abort();
  });
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBodyBytes) {
        res
          .writeHead(413, { "content-type": "application/json" })
          .end('{"error":"too large"}');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers))
      if (typeof v === "string") headers.set(k, v);
    const forwarded = trustProxy
      ? String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()
      : "";
    const request = new Request(
      "http://" + (req.headers.host || host + ":" + port) + req.url,
      {
        method: req.method,
        headers,
        body:
          chunks.length && req.method !== "GET" && req.method !== "HEAD"
            ? Buffer.concat(chunks)
            : undefined,
        signal: controller.signal,
      },
    );
    const response = await handle(request, {
      ip: forwarded || req.socket.remoteAddress || "unknown",
    });
    if (res.destroyed) return;
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    if (!res.headersSent && !res.destroyed)
      res
        .writeHead(500, { "content-type": "application/json" })
        .end('{"error":"server"}');
  }
});
server.listen(port, host, () =>
  console.log(
    JSON.stringify({
      event: "listening",
      url: "http://" + host + ":" + port + "/api/research",
      provider: provider.id,
      mode: provider.mode,
      paidCalls: config.paidCallsEnabled,
    }),
  ),
);
