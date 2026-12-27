// Deep Scan research server. Binds to loopback by default.
//   npm run research:server   API only (use with `npm run dev:research`)
//   npm run demo              builds the app and serves app + API on one port
// Node 26 strips the TypeScript types. Settings come from the environment
// and .env.local (see README). Provider keys never reach the browser.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, renameSync, statSync, createReadStream } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { readConfig } from "./config.ts";
import { selectProvider } from "./providers.ts";
import { tavilyProvider } from "./tavily.ts";
import { createHandler, maxBodyBytes } from "./handler.ts";
import { createExtractHandler } from "./extract.ts";
import { configure } from "./community/api.mjs";
import { webhookPath, whatsappHandler } from "./whatsapp.mjs";
import { createLive } from "./whatsapp-live.mjs";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const config = readConfig(process.env);
const directory = readJson("src/data/employers.json").records;
const provider = selectProvider(config.provider, config.simulatedDelayMs, (id) =>
  id === "tavily" && process.env.TAVILY_API_KEY
    ? tavilyProvider(process.env.TAVILY_API_KEY.trim(), directory)
    : undefined,
);

// Cache of public employer facts and monthly usage, kept across restarts.
const cacheFile = process.env.RESEARCH_CACHE_FILE || ".cache/research.json";
const store = {
  load() {
    try {
      return readJson(cacheFile);
    } catch {
      return undefined;
    }
  },
  save(state) {
    mkdirSync(dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile + ".tmp", JSON.stringify(state));
    renameSync(cacheFile + ".tmp", cacheFile);
  },
};
const handle = createHandler(config, provider, { store });
const handleExtract = createExtractHandler(config, process.env.TAVILY_API_KEY, fetch, handle.spend);
const whatsappOnly = process.argv.includes("--whatsapp-only");
const host = whatsappOnly ? "127.0.0.1" : process.env.HOST || "127.0.0.1";
const port = whatsappOnly ? Number(process.env.WHATSAPP_PORT || 8790) : Number(process.env.PORT || 8787);
const trustProxy = process.env.RESEARCH_TRUST_PROXY === "1";

// Optional static hosting of the built app with the same headers as
// firebase.json, so the app and /api share one origin.
const serveArg = process.argv.indexOf("--serve");
const serveDir = serveArg > 0 ? process.argv[serveArg + 1] : process.env.SERVE_DIR;
const root = serveDir ? resolve(serveDir) : "";
const headers = Object.fromEntries(
  readJson("firebase.json").hosting.headers[0].headers.map((h) => [h.key, h.value]),
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".gz": "application/gzip",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};
function serveStatic(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" }).end();
    return;
  }
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
  let stat;
  try {
    stat = file.startsWith(root + sep) ? statSync(file) : undefined;
  } catch {
    stat = undefined;
  }
  if (!stat?.isFile()) {
    res.writeHead(404, { ...headers, "content-type": "text/plain" }).end("Not found");
    return;
  }
  res.writeHead(200, {
    ...headers,
    "content-type": types[extname(file)] || "application/octet-stream",
    "content-length": stat.size,
    "cache-control": file.includes(sep + "assets" + sep) ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (req.method === "HEAD") res.end();
  else createReadStream(file).pipe(res);
}

const community = !whatsappOnly && configure({ ...process.env, SERVE_DIR: root });
const live = whatsappOnly && process.argv.includes("--live")
  ? createLive({
      root, headers, serveStatic, key: process.env.WHATSAPP_LIVE_KEY,
      remoteOrigin: process.env.WHATSAPP_LIVE_ORIGIN,
      remoteLogin: process.env.WHATSAPP_LIVE_USER,
    })
  : undefined;
const whatsapp = whatsappHandler(process.env, {
  required: whatsappOnly,
  live,
  preview: whatsappOnly && !live ? reply => console.log("\nLocal WhatsApp preview\n" + reply + "\n") : undefined,
});
const server = createServer(async (req, res) => {
  if (req.url === webhookPath) return whatsapp(req,res);
  if (whatsappOnly) return res.writeHead(404).end();
  if (/^\/api\/(admin\/)?community(?:\/|$)/.test(req.url)) return community(req,res);
  if (root && !req.url.startsWith("/api/")) return serveStatic(req, res);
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
        res.writeHead(413, { "content-type": "application/json" }).end('{"error":"too large"}');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
    const reqHeaders = new Headers();
    for (const [k, v] of Object.entries(req.headers))
      if (typeof v === "string") reqHeaders.set(k, v);
    const forwarded = trustProxy
      ? String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()
      : "";
    // Behind a TLS proxy the browser origin is https.
    const scheme = trustProxy && req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
    const request = new Request(scheme + "://" + (req.headers.host || host + ":" + port) + req.url, {
      method: req.method,
      headers: reqHeaders,
      body: chunks.length && req.method !== "GET" && req.method !== "HEAD" ? Buffer.concat(chunks) : undefined,
      signal: controller.signal,
    });
    const isExtract = new URL(request.url).pathname === "/api/extract";
    const client = { ip: forwarded || req.socket.remoteAddress || "unknown" };
    const response = await (isExtract ? handleExtract : handle)(request, client);
    if (res.destroyed) return;
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    if (!res.headersSent && !res.destroyed)
      res.writeHead(500, { "content-type": "application/json" }).end('{"error":"server"}');
  }
});
server.listen(port, host, () => {
  if (whatsappOnly) {
    live?.start(Number(process.env.WHATSAPP_LIVE_PORT || 8791));
    console.log("WhatsApp webhook only on http://127.0.0.1:" + server.address().port + webhookPath);
    console.log("Reply mode: " + (process.env.TWILIO_REPLY_MODE || "trial") + ". Keep this preview terminal private.");
    return;
  }
  console.log(
    JSON.stringify({
      event: "listening",
      url: "http://" + host + ":" + port + (root ? "/" : "/api/research"),
      app: root ? "served from " + root : "not served",
      provider: provider.id,
      mode: provider.mode,
      paidCalls: config.paidCallsEnabled,
      monthlyCap: config.monthlyCallCap,
      keyLoaded: config.provider !== "tavily" || !!process.env.TAVILY_API_KEY,
    }),
  );
});
if (config.provider === "tavily" && !process.env.TAVILY_API_KEY)
  console.warn("RESEARCH_PROVIDER=tavily but TAVILY_API_KEY is empty. Research will be unavailable.");
