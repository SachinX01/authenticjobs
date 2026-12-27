import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import { randomBytes } from "node:crypto";
import twilio from "twilio";
import {
  whatsappHandler,
  whatsappReply,
  webhookPath,
} from "../server/whatsapp.mjs";
import { buildReport, trackerResult } from "../src/domain/report.ts";
import { scan } from "../src/domain/scan.ts";
import rules from "../src/data/rules.json" with { type: "json" };

const env = {
  TWILIO_WEBHOOK_URL: "https://jobs.example.test" + webhookPath,
  TWILIO_AUTH_TOKEN: randomBytes(16).toString("hex"),
};
const high =
  "TCS hiring for Data Analyst in Pune. Pay registration fee Rs 5000 and send OTP now.";
const form = {
  Body: high,
  From: "whatsapp:+12025550142",
  To: "whatsapp:+12025550143",
  AccountSid: "AC" + "1".repeat(32),
  MessageSid: "SM" + "2".repeat(32),
  NumMedia: "0",
  Extra: "a+b & café",
};
let db, preview, sendTemplate;
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  preview = vi.fn();
  sendTemplate = vi.fn();
});
afterEach(() => db.close());
function handler(extra = {}) {
  return whatsappHandler({ ...env, ...extra }, { db, preview, sendTemplate });
}
async function deliver(handle, params = form, overrides = {}) {
  const headers = {
    "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
    "x-twilio-signature": twilio.getExpectedTwilioSignature(
      env.TWILIO_AUTH_TOKEN,
      env.TWILIO_WEBHOOK_URL,
      params,
    ),
    ...overrides,
  };
  const req = Object.assign(
    Readable.from([Buffer.from(new URLSearchParams(params).toString())]),
    { method: "POST", headers },
  );
  const res = {
    setHeader() {},
    writeHead(code, values) {
      this.status = code;
      this.headers = values;
      return this;
    },
    end(text) {
      this.text = text;
    },
  };
  await handle(req, res);
  return res;
}
it.each(["Hi", " hello! ", "START"])("welcomes %s", (body) => {
  expect(whatsappReply(body)).toContain("Welcome to AuthenticateJobs");
});
it.each([
  [high, "High concern"],
  ["ok", "Insufficient information"],
  ["Send Aadhaar immediately", "Caution"],
  [
    "TCS hiring for Data Analyst in Pune. Apply on the official careers portal.",
    "No major warning signs detected",
  ],
])("matches local website policy for %s", (body, level) => {
  const report = buildReport(scan(body), body, {
    state: "incomplete",
    reason: "not configured",
  });
  const result = whatsappReply(body);
  expect(Object.keys(rules.rules)).toHaveLength(13);
  expect(report.concern).toBe(level);
  expect(result).toContain("*Risk* — " + report.concern);
  for (const finding of trackerResult(report).findings)
    expect(result).toContain(finding.category);
  expect(result).toContain(report.nextAction);
});
it("previews signed inbound text once across retries and handler restarts, with empty trial responses", async () => {
  const a = handler();
  const responses = await Promise.all([
    deliver(a),
    deliver(a),
    deliver(handler()),
  ]);
  for (const r of responses) {
    expect(r.status).toBe(204);
    expect(r.text).toBeUndefined();
  }
  expect(sendTemplate).not.toHaveBeenCalled();
  expect(preview).toHaveBeenCalledTimes(1);
  const [reply] = preview.mock.calls[0];
  expect(reply).toContain("Tata Consultancy Services");
  expect(reply).toContain("Data Analyst");
  expect(reply).toContain("Credential request");
  expect(reply).toContain("Recruitment payment");
  expect(reply).not.toContain("5000");
  const row = db.prepare("SELECT * FROM processed").get();
  expect(Object.keys(row)).toEqual(["digest", "created"]);
  expect(row.digest).toMatch(/^[a-f0-9]{64}$/);
});
it("fails closed on missing config, malformed inputs, wrong public URL or any unsigned change", async () => {
  expect((await deliver(whatsappHandler({}))).status).toBe(503);
  const a = handler();
  expect(
    (await deliver(a, form, { "content-type": "application/json" })).status,
  ).toBe(415);
  expect((await deliver(a, form, { "content-length": "500000" })).status).toBe(
    413,
  );
  expect((await deliver(a, form, { "x-twilio-signature": "" })).status).toBe(
    403,
  );
  const signature = twilio.getExpectedTwilioSignature(
    env.TWILIO_AUTH_TOKEN,
    env.TWILIO_WEBHOOK_URL,
    form,
  );
  expect(
    (
      await deliver(
        a,
        { ...form, Extra: "changed" },
        { "x-twilio-signature": signature },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await deliver(
        handler({
          TWILIO_WEBHOOK_URL: "https://other.example.test" + webhookPath,
        }),
      )
    ).status,
  ).toBe(403);
  for (const patch of [
    { From: "sms" },
    { MessageSid: "" },
    { NumMedia: "bad" },
  ])
    expect((await deliver(a, { ...form, ...patch })).status).toBe(400);
  expect(preview).not.toHaveBeenCalled();
  expect((await deliver(a)).status).toBe(204);
});
it("never retrieves media or scans its caption", async () => {
  await deliver(handler(), {
    ...form,
    NumMedia: "1",
    MediaUrl0: "https://example.test/file",
  });
  expect(preview).toHaveBeenCalledWith(
    expect.stringContaining("not scanned yet"),
  );
});
it("uses only an allowlisted trial template and verified recipient", async () => {
  const contentSid = "HX" + "a".repeat(32);
  const a = handler({
    TWILIO_REPLY_MODE: "template",
    TWILIO_ACCOUNT_SID: form.AccountSid,
    TWILIO_WHATSAPP_FROM: form.To,
    TWILIO_TRIAL_RECIPIENT: form.From,
    TWILIO_TRIAL_CONTENT_SID: contentSid,
  });
  expect(
    (await deliver(a, { ...form, From: "whatsapp:+12025550144" })).status,
  ).toBe(403);
  await deliver(a);
  await deliver(a);
  expect(sendTemplate.mock.calls).toEqual([
    [{ from: form.To, to: form.From, contentSid }],
  ]);
});
it("generates dynamic XML only on explicit TwiML selection", async () => {
  const a = handler({ TWILIO_REPLY_MODE: "twiml" });
  const response = await deliver(a);
  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toContain("text/xml");
  expect(response.text).toContain("<Message>*AuthenticateJobs*");
  expect(response.text).toContain("High concern");
  expect((await deliver(a)).status).toBe(204);
  expect(sendTemplate).not.toHaveBeenCalled();
});
