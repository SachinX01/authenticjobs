import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { shareField } from "../src/domain/verdict.ts";
import { parsePay } from "../src/domain/salary.ts";
import catalog from "../src/data/rules.json" with { type: "json" };

const lifetime = 15 * 60_000;
const sessionLife = 2 * 60 * 60_000;
const api = "/api/whatsapp-live/";
const hidden = "[hidden]";

// Redact before constructing any event. A finding's excerpt may itself be a
// fragment of an address, so only use it if it survives in the masked body.
export function redact(value) {
  return (
    value
      .normalize("NFKC")
      .replace(/[\p{Cf}]/gu, "")
      .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link]")
      .replace(
        /(?<![^\s,;<>@])[^\s,;<>@]+[ \t]*@[ \t]*[^\s,;<>@]+/gu,
        "[address]",
      )
      .replace(
        /\b[a-z]{5}[ -]?\d{4}[ -]?[a-z]\b|\b[a-z]{4}0[a-z\d]{6}\b/gi,
        hidden,
      )
      .replace(
        /\b(password|passcode|pin|cvv|otp|one[- ]time (?:password|code)|verification code|security code|ifsc|account(?: number| no\.?)?|a\/c|card(?: number| no\.?)?|aadhaar|aadhar|pan)(?:\s+(?:is|number|no\.?))?\s*[:=#-]?\s*((?:\d[ -]?){2,18}\d(?!\w)|[^\s,;]*\d[^\s,;]*)/gi,
        "$1 " + hidden,
      )
      .replace(
        /\b(password|passcode|secret|token|iban|routing number|card expiry|expiry date|valid thru)\b\s*(?:(?:is|:|=)\s*)?\S+/gi,
        "$1 " + hidden,
      )
      .replace(/(?:\+?\(?\p{Nd}[ \t()./-]*){5,}\p{Nd}/gu, hidden)
      // Keep amounts intact (e.g. Rs 2,500). Redacting only the final group
      // could make the pay parser show a smaller amount than the actual demand.
      .replace(/\b\d+(?:,\d+)*(?:\.\d+)?\b/g, (digits, index, s) => {
        const length = digits.replace(/\D/g, "").length;
        if (length < 3) return digits;
        const before = s.slice(Math.max(0, index - 20), index);
        const after = s.slice(index + digits.length);
        const amount =
          /(?:₹|\brs\.?|\binr)\s*$/i.test(before) ||
          /^\s*rupees\b/i.test(after) ||
          (/\b(?:salary|ctc|stipend)\s*[:=-]?\s*$/i.test(before) &&
            /^\s*(?:per month|per year|monthly|annually)\b/i.test(after));
        return amount && length <= 5 ? digits : hidden;
      })
  );
}
function safeField(value) {
  const field = shareField(value);
  return field && redact(field) === field ? field : undefined;
}
function payment(text) {
  const money =
    /(?:₹|\brs\.?|\binr)\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s*rupees\b/gi;
  for (const m of text.matchAll(money)) {
    const before = text.slice(Math.max(0, m.index - 55), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 55);
    if (
      /\b(?:pay|transfer|send|remit|deposit|fees?|charges?|payment)\s*(?:(?:of|a|the|only|is|:)\s*){0,3}$/i.test(
        before,
      ) ||
      /^\s*(?:(?:as|for|a|the|registration|training|security|refundable|equipment|joining|interview)\s+){0,5}(?:fees?|deposit|charges?)\b/i.test(
        after,
      )
    )
      return m[0];
  }
}
export function resultData(message, report, findings, duration) {
  const { details, scan, employer } = report;
  const warnings = findings.map((f) => {
    const phrase = redact(f.evidenceExcerpt || "").trim();
    return {
      title: f.category,
      severity: f.severity,
      phrase:
        phrase && message.includes(phrase) && !phrase.includes("[")
          ? phrase
          : undefined,
      reason: catalog.rules[f.ruleId][1],
    };
  });
  const actions = [
    ...new Set([
      report.nextAction,
      ...findings.map((f) => catalog.rules[f.ruleId][2]),
    ]),
  ];
  return {
    risk: report.concern,
    company: safeField(scan.extractedSummary.Company?.[0]),
    position: safeField(details.role),
    salary: parsePay(message)?.text,
    location: safeField(details.city),
    payment: findings.some((f) => f.ruleId === "fee")
      ? payment(message)
      : undefined,
    evidence: report.evidence.label,
    ms: Math.round(duration * 100) / 100,
    warnings,
    actions,
    careers: employer?.careersUrl?.startsWith("https://")
      ? employer.careersUrl
      : undefined,
  };
}

export function createLive({
  root,
  headers,
  serveStatic,
  key,
  remoteOrigin,
  remoteLogin,
  clock = Date.now,
}) {
  // Only Tailscale Serve can be configured for remote access. The listener
  // remains loopback-only. Never infer the allowed origin from a request.
  let remoteHost;
  if (remoteOrigin || remoteLogin) {
    if (
      !remoteLogin?.trim() ||
      !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net(?::[0-9]{1,5})?$/.test(
        remoteOrigin || "",
      ) ||
      URL.parse(remoteOrigin)?.origin !== remoteOrigin
    ) {
      throw Error(
        "Set both WHATSAPP_LIVE_ORIGIN (exact HTTPS ts.net origin) and WHATSAPP_LIVE_USER, or leave both empty.",
      );
    }
    remoteHost = new URL(remoteOrigin).host;
  }
  const access = key || randomBytes(16).toString("base64url");
  if (access.length < 16)
    throw Error("WHATSAPP_LIVE_KEY must be at least 16 characters");
  const index = readFileSync(join(root, "index.html"), "utf8").replace(
    "</head>",
    '<meta name="aj-live" content="local"></head>',
  );
  let session = "",
    remoteSession = "",
    generation = 0,
    expires = 0,
    history = [],
    attempts = [];
  const streams = new Set();
  const send = (res, event, data, id = "") => {
    if (res.writableEnded || res.destroyed) return;
    if (res.writableLength > 1024 * 1024) return res.destroy();
    res.write(
      (id ? "id: " + id + "\n" : "") +
        "event: " +
        event +
        "\ndata: " +
        JSON.stringify(data) +
        "\n\n",
    );
  };
  function emit(event, data, id) {
    for (const res of streams) send(res, event, data, id);
  }
  function close() {
    generation++;
    session = "";
    remoteSession = "";
    history = [];
    for (const res of streams) {
      send(res, "locked", {});
      res.end();
    }
    streams.clear();
  }
  function prune() {
    const now = clock();
    if (session && now >= expires) close();
    if (history.some((x) => now - x.at >= lifetime)) {
      history = history.filter((x) => now - x.at < lifetime);
      emit("snapshot", history);
    }
  }
  function incoming(body, from, media, at) {
    prune();
    if (!session) return;
    const active = generation;
    const entry = {
      id: randomUUID(),
      at,
      sender: "•••• •••• " + from.slice(-2),
      message: media
        ? "Attachment omitted"
        : redact(body.trim()).slice(0, 30000),
    };
    emit("incoming", entry, entry.id + "-start");
    let finished = false;
    function finish(data) {
      if (finished || active !== generation) return;
      finished = true;
      const item = { ...entry, ...data };
      history = [item, ...history].slice(0, 10);
      emit("completed", item, item.id);
    }
    return {
      complete: (report, findings, ms) =>
        finish({ analysis: resultData(entry.message, report, findings, ms) }),
      notice: (reply) => {
        if (!finished) finish({ notice: reply });
      },
      fail: () =>
        finish({ notice: "Analysis unavailable. Please send a new message." }),
    };
  }
  const server = createServer(async (req, res) => {
    const host = "127.0.0.1:" + server.address().port;
    const h = req.headers;
    const proxied =
      !!h.forwarded ||
      Object.keys(h).some(
        (k) => k.startsWith("x-forwarded-") || k.startsWith("tailscale-"),
      );
    const remote =
      !!remoteHost &&
      h["x-forwarded-host"] === remoteHost &&
      h["x-forwarded-proto"] === "https" &&
      h["tailscale-user-login"] === remoteLogin &&
      (h.host === remoteHost || h.host === host);
    const origin = remote ? remoteOrigin : "http://" + host;
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.setHeader("Cache-Control", "no-store");
    const finish = (status) =>
      res
        .writeHead(status, { "Content-Type": "text/plain; charset=utf-8" })
        .end(status === 403 ? "Private dashboard. Access denied." : undefined);
    if (
      req.socket.remoteAddress !== "127.0.0.1" ||
      (!remote && (proxied || h.host !== host)) ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return finish(403);
    if (
      req.url === "/" ||
      req.url === "/whatsapp-live" ||
      req.url === "/index.html"
    ) {
      if (req.method !== "GET") return finish(405);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(index);
    }
    if (!req.url.startsWith(api)) {
      if (req.url.startsWith("/api/")) return finish(404);
      return serveStatic(req, res);
    }
    if (req.headers["sec-fetch-site"] !== "same-origin") return finish(403);
    prune();
    const route = req.url.slice(api.length);
    const name = remote ? "__Host-ajLive" : "ajLive";
    const cookie = (value, age) =>
      name +
      "=" +
      value +
      "; HttpOnly; SameSite=Strict; Max-Age=" +
      age +
      (remote ? "; Secure; Path=/" : "; Path=" + api);
    const authenticated = () =>
      session &&
      req.headers.cookie
        ?.split(/;\s*/)
        .includes(name + "=" + (remote ? remoteSession : session));
    if (route === "events" && req.method === "GET") {
      if (!authenticated()) return finish(401);
      if (streams.size >= 8) return finish(429);
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "X-Accel-Buffering": "no",
      });
      res.write("retry: 1500\n\n");
      streams.add(res);
      res.once("close", () => streams.delete(res));
      send(res, "snapshot", history);
      return;
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers["x-aj-live"] !== "1"
    )
      return finish(403);
    if (route === "unlock") {
      attempts = attempts.filter((t) => clock() - t < 60000);
      if (attempts.length >= 8) return finish(429);
      const chunks = [];
      let length = 0;
      try {
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 512) return finish(413);
          chunks.push(chunk);
        }
      } catch {
        return finish(400);
      }
      const supplied = Buffer.concat(chunks),
        expected = Buffer.from(access);
      if (
        supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected)
      ) {
        attempts.push(clock());
        return finish(401);
      }
      prune();
      if (!session) {
        session = randomBytes(32).toString("hex");
        remoteSession = randomBytes(32).toString("hex");
        expires = clock() + sessionLife;
      }
      res.setHeader(
        "Set-Cookie",
        cookie(remote ? remoteSession : session, 7200),
      );
      return finish(204);
    }
    if (!authenticated()) return finish(401);
    if (route === "clear") {
      generation++;
      history = [];
      emit("snapshot", []);
    } else if (route === "lock") {
      close();
      res.setHeader("Set-Cookie", cookie("", 0));
    } else if (route !== "session") return finish(404);
    finish(204);
  });
  const pulse = setInterval(() => {
    prune();
    emit("pulse", {});
  }, 10000);
  pulse.unref();
  server.on("close", () => {
    clearInterval(pulse);
    close();
  });
  return {
    server,
    incoming,
    start(port) {
      server.listen(port, "127.0.0.1", () => {
        console.log(
          "Private dashboard http://127.0.0.1:" +
            server.address().port +
            "/whatsapp-live",
        );
        if (!key)
          console.log(
            "Local presentation access code (keep private): " + access,
          );
      });
    },
  };
}
