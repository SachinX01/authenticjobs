import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import twilio from "twilio";
import { httpsFixture } from "./live-https.mjs";
const home = await mkdtemp(join(tmpdir(), "aj-live-"));
const random = () => randomBytes(16).toString("hex");
const key = random(),
  token = random(),
  url = "https://jobs.example.test/api/whatsapp/webhook";
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  WHATSAPP_PORT: "0",
  WHATSAPP_LIVE_PORT: "0",
  WHATSAPP_LIVE_KEY: key,
  WHATSAPP_LIVE_ORIGIN: "",
  WHATSAPP_LIVE_USER: "",
  RESEARCH_PROVIDER: "simulated",
  TWILIO_WEBHOOK_URL: url,
  TWILIO_AUTH_TOKEN: token,
  TWILIO_REPLY_MODE: "trial",
  TWILIO_ACCOUNT_SID: "",
  TWILIO_WHATSAPP_FROM: "",
  TWILIO_TRIAL_RECIPIENT: "",
};
let browser, child, proxy;
try {
  if (process.argv.includes("--remote")) {
    proxy = await httpsFixture(home);
    env.WHATSAPP_LIVE_ORIGIN = proxy.origin;
    env.WHATSAPP_LIVE_USER = proxy.user;
  }
  assert.equal(
    execFileSync(process.execPath, ["-p", "require('node:os').homedir()"], {
      env,
      encoding: "utf8",
    }).trim(),
    home,
  );
  child = spawn(
    process.execPath,
    ["server/index.mjs", "--whatsapp-only", "--live", "--serve", "dist"],
    { env, stdio: ["ignore", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: child.stdout });
  let webhook, dashboard;
  const logs = [];
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Start timeout")), 15000);
    lines.on("line", (s) => {
      logs.push(s);
      if (s.startsWith("WhatsApp webhook only")) webhook = s.split(" ").at(-1);
      if (s.startsWith("Private dashboard")) dashboard = s.split(" ").at(-1);
      if (webhook && dashboard) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  await ready;
  const origin = new URL(dashboard).origin;
  const stream = origin + "/api/whatsapp-live/events";
  assert.equal(
    (await fetch(new URL("/api/whatsapp-live/events", webhook))).status,
    404,
  );
  assert.equal((await fetch(new URL("/whatsapp-live", webhook))).status, 404);
  assert.equal(
    (await fetch(stream, { headers: { "sec-fetch-site": "same-origin" } }))
      .status,
    401,
  );
  assert.equal(
    (
      await fetch(stream, {
        headers: {
          Origin: "https://example.test",
          "sec-fetch-site": "same-origin",
        },
      })
    ).status,
    403,
  );
  assert.equal(
    (await fetch(dashboard, { headers: { "x-forwarded-for": "192.0.2.1" } }))
      .status,
    403,
  );
  async function send(Body, MessageSid = "SM" + random(), valid = true) {
    const params = {
      From: "whatsapp:+12025550142",
      Body,
      NumMedia: "0",
      MessageSid,
    };
    const sig = twilio.getExpectedTwilioSignature(token, url, params);
    const r = await fetch(webhook, {
      method: "POST",
      body: new URLSearchParams(params),
      headers: { "X-Twilio-Signature": valid ? sig : "wrong" },
    });
    assert.equal(r.status, valid ? 204 : 403);
  }
  browser = await chromium.launch({
    channel: "msedge",
    args: proxy
      ? [
          "--no-proxy-server",
          "--host-resolver-rules=MAP " + proxy.host + " 127.0.0.1",
        ]
      : [],
  });
  const p = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    ignoreHTTPSErrors: !!proxy,
  });
  p.setDefaultTimeout(9000);
  const events = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => logs.push(e.text()));
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Network.enable");
  cdp.on("Network.eventSourceMessageReceived", (e) => events.push(e));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const see = (text) => p.getByText(text, { exact: true }).first().waitFor();
  const shot = async (name) => {
    if (process.env.SHOTS)
      await p.screenshot({
        path: ".cache/live-" + name + ".png",
        fullPage: true,
      });
  };
  if (proxy) {
    proxy.setTarget(origin);
    for (const login of ["", "stranger@example.test"]) {
      proxy.setLogin(login);
      assert.equal(
        (await p.goto(proxy.origin + "/whatsapp-live")).status(),
        403,
      );
    }
    proxy.setLogin(proxy.user);
  }
  await p.goto(proxy?.origin || origin);
  await click("WhatsApp Live");
  await p.getByLabel("Access code").fill("incorrect");
  await click("Open live scanner");
  await see("Check the private access code and try again.");
  await p.getByLabel("Access code").fill(key);
  await click("Open live scanner");
  await see("Connected");
  if (proxy) {
    const cookie = (await p.context().cookies()).find(
      (c) => c.name === "__Host-ajLive",
    );
    assert(cookie?.secure && cookie.httpOnly && cookie.sameSite === "Strict");
    assert.equal(
      await p.evaluate(
        async () =>
          (
            await fetch("/api/whatsapp-live/session", {
              method: "POST",
              headers: { "X-AJ-Live": "1" },
            })
          ).status,
      ),
      204,
    );
  }
  await see("Waiting for incoming WhatsApp messages");
  await shot("waiting");
  const high =
    "Congratulations! You have been selected for a Software Developer position at TCS with 12 LPA salary. No interview required. Pay Rs 2500 registration fees within 30 minutes.";
  const sid = "SM" + random();
  await send(high, sid, false);
  await send(high, sid);
  await send(high, sid);
  await see("High concern");
  await see("Software Developer");
  await see("Rs 2500");
  await see("12 LPA");
  await see("3 warnings");
  await see("1 / 10");
  assert.equal(await p.locator("mark").count(), 3);
  await click("Present fullscreen");
  await see("Exit fullscreen");
  await p.waitForTimeout(500);
  await shot("presentation");
  const height = await p
    .locator(".wl-grid")
    .evaluate((el) => el.getBoundingClientRect().bottom);
  console.log("Presentation content bottom", height);
  assert(height <= 768);
  await click("Exit fullscreen");
  await send(
    "TCS hiring for Data Analyst in Pune. Apply on the official careers portal.",
  );
  await see("No major warning signs detected");
  await see("Pune");
  await send("ok");
  await see("Insufficient information");
  await send("Send Aadhaar immediately");
  await see("Caution");
  await see("4 / 10");
  await p.locator(".wl-list button").last().click();
  await see("Software Developer");
  await click("Clear current result");
  await see("Waiting for incoming WhatsApp messages");
  await see("4 / 10");
  await send(
    "Call +91 98765 43210 or user@example.test. Aadhaar 2345 6789 0123 PAN ABCDE1234F OTP 347892 account 112233445566 IFSC ABCD0001234 pay via demo42@upi. <img onerror=alert(1)>",
  );
  await see("5 / 10");
  const bubble = await p.locator(".wl-bubble").textContent();
  assert(bubble.includes("[hidden]") && bubble.includes("<img"));
  assert.equal(await p.locator(".wl-bubble img").count(), 0);
  await p.setViewportSize({ width: 360, height: 800 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.setViewportSize({ width: 1366, height: 768 });
  if (proxy) proxy.disconnect();
  else await p.context().setOffline(true);
  await see("Reconnecting");
  await send("Hiring for Software Engineer in Hyderabad at TCS");
  await p.context().setOffline(false);
  await see("Connected");
  await see("Hyderabad");
  await see("6 / 10");
  for (let i = 0; i < 8; i++)
    await send("Company: Example " + i + "\nRole: Developer");
  await see("10 / 10");
  await see("Example 7");
  assert.equal(await p.locator(".wl-list button").count(), 10);
  assert.equal(
    events.filter(
      (e) => e.eventName === "incoming" && e.data.includes("Congratulations"),
    ).length,
    1,
  );
  assert.equal(
    events.filter(
      (e) => e.eventName === "completed" && e.data.includes("Congratulations"),
    ).length,
    1,
  );
  for (const sensitive of [
    "98765",
    "user@example",
    "ABCDE1234F",
    "347892",
    "112233445566",
    "ABCD0001234",
    "demo42@upi",
    "12025550142",
    token,
    key,
    sid,
  ])
    assert(!JSON.stringify([...events, ...logs]).includes(sensitive));
  await click("Clear history");
  await see("0 / 10");
  await send(high);
  await see("1 / 10");
  await click("Reset");
  await see("0 / 10");
  await click("Lock");
  await p.getByLabel("Access code").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Live authentication, signed SSE, four outcomes, deduplication, history, privacy, presentation and reconnect passed",
  );
} finally {
  await browser?.close();
  proxy?.close();
  if (child && child.exitCode === null) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
  await rm(home, { recursive: true, force: true, maxRetries: 3 });
}
