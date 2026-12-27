import twilio from "twilio";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setImmediate as yieldToIO } from "node:timers/promises";
import { scan, host, limit } from "../src/domain/scan.ts";
import { buildReport, trackerResult } from "../src/domain/report.ts";
import { shareField } from "../src/domain/verdict.ts";
import catalog from "../src/data/rules.json" with { type: "json" };

export const webhookPath = "/api/whatsapp/webhook";
const welcome = [
  "*Welcome to AuthenticateJobs*",
  "Paste a recruitment message in one text, including the company, job title and what the recruiter asks you to do.",
  "Remove personal details, passwords, OTPs and bank information first. Text only. No community report is filed.",
].join("\n");

export function whatsappReply(body, media = 0, live) {
  if (media > 0)
    return "Please paste the recruitment text. Images, audio and documents are not scanned yet.";
  const text = body.trim();
  if (!text || /^(hi|hello|start)[.!]?$/i.test(text)) return welcome;
  if (text.length > limit)
    return (
      "Send a shorter message, up to " +
      limit +
      " characters. Nothing was scanned."
    );
  const start = performance.now();
  const local = scan(text, Boolean(host(text)));
  const report = buildReport(local, text, {
    state: "incomplete",
    reason: "not configured",
  });
  // The website's tracker adapter includes additional local contact findings.
  const findings = trackerResult(report).findings;
  live?.complete(report, findings, performance.now() - start);
  const rules = findings.map((f) => catalog.rules[f.ruleId]);
  const warnings =
    rules.map(([name]) => name).join(" • ") || "None detected in this text.";
  const reasons = rules.slice(0, 3).map(([, reason]) => "• " + reason);
  const actions = new Set([report.nextAction]);
  if (findings.some((f) => f.ruleId === "secret"))
    actions.add("Never share an OTP, PIN or password.");
  if (findings.some((f) => ["fee", "task"].includes(f.ruleId)))
    actions.add("Do not send money or approve payment requests.");
  actions.add(
    "Verify the job independently through the employer’s official careers page.",
  );
  return [
    "*AuthenticateJobs*",
    "*Risk* — " + report.concern,
    "*Company* — " +
      (shareField(local.extractedSummary.Company?.[0]) || "Not identified"),
    "*Position* — " + (shareField(report.details.role) || "Not identified"),
    "",
    "*Warning signs*",
    warnings,
    "",
    "*Why this matters*",
    ...(reasons.length
      ? reasons
      : [
          "Text alone cannot establish who sent this or whether the vacancy exists.",
        ]),
    "",
    "*Safety actions*",
    ...[...actions].map((a) => "• " + a),
    "",
    "Local rules only. This does not prove fraud or verify a recruiter.",
  ].join("\n");
}

const address = /^whatsapp:\+[1-9]\d{6,14}$/;
const sid = /^(SM|MM)[0-9a-f]{32}$/i;
const maxBytes = 256 * 1024;
const week = 7 * 86400000;

function openReceipts() {
  const folder = join(homedir(), ".authenticatejobs");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  return new DatabaseSync(join(folder, "whatsapp.sqlite"));
}

// Claim before analysis or outbound I/O. No phone, scan text or reply is stored.
export function whatsappHandler(env, options = {}) {
  const url = env.TWILIO_WEBHOOK_URL;
  const token = env.TWILIO_AUTH_TOKEN;
  const account = env.TWILIO_ACCOUNT_SID;
  const mode = env.TWILIO_REPLY_MODE || "trial";
  const template = env.TWILIO_TRIAL_CONTENT_SID;
  const sender = env.TWILIO_WHATSAPP_FROM;
  const recipient = env.TWILIO_TRIAL_RECIPIENT;
  let db, sendTemplate;
  try {
    if (
      !token ||
      !url ||
      url !== new URL(url).origin + webhookPath ||
      !url.startsWith("https://") ||
      !["trial", "template", "twiml"].includes(mode)
    )
      throw Error();
    if (mode === "template") {
      if (
        !/^AC[0-9a-f]{32}$/i.test(account) ||
        !/^HX[0-9a-f]{32}$/i.test(template) ||
        !address.test(sender) ||
        !address.test(recipient)
      )
        throw Error();
      const client = twilio(account, token, {
        timeout: 7000,
        autoRetry: false,
      });
      sendTemplate =
        options.sendTemplate ?? ((params) => client.messages.create(params));
    }
    db = options.db ?? openReceipts();
    db.exec(
      "PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS processed (digest TEXT PRIMARY KEY, created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS processed_time ON processed(created)",
    );
  } catch {
    if (options.required)
      throw Error(
        "Check .env.whatsapp.local for your Twilio Auth Token, exact HTTPS webhook URL and reply settings. Check private storage permissions.",
      );
    if (token || url)
      console.warn(
        "WhatsApp disabled. Check the webhook URL, reply settings and private database permissions.",
      );
    return (_req, res) =>
      res.writeHead(503, { "Cache-Control": "no-store" }).end();
  }
  const prune = db.prepare("DELETE FROM processed WHERE created<=?");
  const claim = db.prepare("INSERT OR IGNORE INTO processed VALUES (?,?)");
  return async function handle(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const finish = (status) => res.writeHead(status).end();
    try {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return finish(405);
      }
      if (
        !/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(
          req.headers["content-type"] || "",
        )
      )
        return finish(415);
      const signature = req.headers["x-twilio-signature"];
      if (!signature) return finish(403);
      if (Number(req.headers["content-length"]) > maxBytes) return finish(413);
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBytes) return finish(413);
        chunks.push(chunk);
      }
      const form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
      const params = Object.fromEntries(form);
      if (Object.keys(params).length !== form.size) return finish(400);
      // Signatures cover all fields, including future Twilio additions, and the
      // exact public HTTPS URL. Never derive it from untrusted proxy headers.
      if (!twilio.validateRequest(token, signature, url, params))
        return finish(403);
      const { Body = "", From, MessageSid, NumMedia, To, AccountSid } = params;
      if (
        !address.test(From) ||
        !sid.test(MessageSid) ||
        !/^\d{1,3}$/.test(NumMedia) ||
        (!Object.hasOwn(params, "Body") && Number(NumMedia) === 0)
      )
        return finish(400);
      if (
        (account && AccountSid !== account) ||
        (sender && To !== sender) ||
        (recipient && From !== recipient)
      )
        return finish(403);
      const now = Date.now();
      prune.run(now - week);
      const digest = createHash("sha256")
        .update(MessageSid.toLowerCase())
        .digest("hex");
      if (!claim.run(digest, now).changes) return finish(204);
      const live = options.live?.incoming(Body, From, Number(NumMedia), now);
      // Let Node flush the incoming SSE frame before the synchronous scanner.
      if (live) await yieldToIO();
      let reply;
      try {
        reply = whatsappReply(Body, Number(NumMedia), live);
        live?.notice(reply);
      } catch (error) {
        live?.fail();
        throw error;
      }
      options.preview?.(reply);
      if (mode === "twiml") {
        const response = new twilio.twiml.MessagingResponse();
        response.message(reply);
        res.writeHead(200, { "Content-Type": "text/xml; charset=utf-8" });
        return res.end(response.toString());
      }
      if (sendTemplate) {
        try {
          await sendTemplate({ from: sender, to: From, contentSid: template });
        } catch {
          console.warn(
            "Trial template delivery request failed. Check the Twilio messaging logs.",
          );
          return finish(502);
        }
      }
      return finish(204);
    } catch {
      if (!res.headersSent && !res.destroyed) return finish(500);
    }
  };
}
