import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import argon2 from "argon2";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import assert from "node:assert/strict";
const folder = await mkdtemp(join(tmpdir(), "aj-community-"));
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port,
  origin = "http://127.0.0.1:" + port;
socket.close();
const key = () => randomBytes(32).toString("hex"),
  password = key();
const server = spawn(
  process.execPath,
  ["server/index.mjs", "--serve", "dist"],
  {
    env: {
      ...process.env,
      RESEARCH_PROVIDER: "simulated",
      HOST: "127.0.0.1",
      PORT: String(port),
      COMMUNITY_ORIGIN: origin,
      COMMUNITY_DB: join(folder, "test.sqlite"),
      COMMUNITY_ENCRYPTION: key(),
      COMMUNITY_HMAC: key(),
      COMMUNITY_PASSWORD_HASH: await argon2.hash(password),
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "msedge" });
  const checks = [],
    errors = [];
  async function open(path = "", width = 1100) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().endsWith("/community/check")) checks.push(r.postDataJSON());
    });
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    await page.goto(origin + "/" + path);
    return page;
  }
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const click = (p, name) => button(p, name).click();
  const see = (p, text) => p.getByText(text).first().waitFor();
  const card = (p) => p.locator(".community");
  async function scan(p, text) {
    await p.goto(origin + "/");
    await p.locator("textarea").fill(text);
    await click(p, "Review & scan");
    await click(p, "Run Deep Scan");
    await card(p).waitFor();
  }
  const contact = "jobs@example.test",
    pay = "demo42@upi",
    support = "support@example.test";
  const a = await open("", 360);
  await scan(
    a,
    "Recruiter " +
      contact +
      " asks for a registration fee. Pay via UPI " +
      pay +
      ". Official support " +
      support,
  );
  const form = card(a);
  await button(form, "Report suspicious recruitment").press("Enter");
  await see(a, "Which contact made");
  assert.equal(await form.locator("input:checked").count(), 0);
  const fields = form
    .locator("fieldset")
    .filter({ hasText: "Include contact" });
  assert.equal(await fields.count(), 3);
  for (let i = 0; i < 3; i++) {
    const item = fields.nth(i);
    await item.getByRole("checkbox").check();
    const value = await item.getByLabel("Contact value").inputValue();
    await item
      .getByLabel("Role of contact")
      .selectOption(value === pay ? "Payment recipient" : "Recruiter");
  }
  await a.getByLabel("What happened?").selectOption("fee");
  const facts =
    "Requested a payment before an interview <img onerror=alert(1)>";
  await a.getByLabel("Description ·").fill(facts);
  const buffer = await sharp({
    create: { width: 320, height: 180, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await a
    .locator("input[type=file]")
    .setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer });
  await click(a, "Apply black rectangle");
  await click(a, "Add sanitised image");
  await a.getByAltText("Final screenshot 1").waitFor({ timeout: 45000 });
  assert(
    await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click(a, "Review submission");
  await a.getByLabel("I report in good faith").check();
  // Lose the first response after commit. Retry with the original receipt and key.
  let attempt;
  await a.route(
    "**/api/community/reports",
    async (route) => {
      attempt = route.request().postDataJSON();
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await click(a, "Submit report");
  await see(a, "Retry with the same details");
  await click(a, "Submit report");
  await see(a, "Report received");
  const secret = await form.locator("code").innerText();
  assert.equal(secret.length, 64);
  assert.equal(attempt.secret === secret, true);
  const b = await open();
  const second =
    "Another company invited me. Email " +
    contact +
    ". Payment address UPI " +
    pay +
    ".";
  async function lookup(p, text = second) {
    await scan(p, text);
    for (const box of await card(p).getByRole("checkbox").all())
      await box.check();
    await click(p, "Check community reports");
  }
  await scan(b, second);
  await click(b, "Skip");
  await see(b, "Community reports were not checked.");
  assert.equal(checks.length, 0);
  await lookup(b);
  await see(b, "No matching reviewed reports");
  const mod = await open("#moderation");
  await mod.getByLabel("Moderator password").fill(password);
  await click(mod, "Sign in");
  const first = () => mod.getByRole("button", { name: /^#1 ·/ }).click();
  await first();
  await see(mod, facts);
  await click(mod, "View private screenshot 1");
  const img = mod.getByAltText("Private evidence");
  await img.waitFor();
  const pixels = await sharp(
    Buffer.from((await img.getAttribute("src")).split(",")[1], "base64"),
  )
    .raw()
    .toBuffer();
  assert.equal(pixels[0], 0);
  assert.equal(pixels.at(-1), 255);
  const approve = async (queue = "Reports for review") => {
    await mod
      .getByLabel("Decision reason")
      .fill("Checked the actual payment request against context");
    await click(mod, "Approve selected contacts");
    await see(mod, queue);
  };
  await mod.getByLabel(contact).check();
  await mod.getByLabel(pay).check();
  await approve();
  const fresh = await open("", 360);
  await lookup(fresh);
  await see(fresh, "Caution — 1 reviewed report in total");
  assert.equal(await fresh.locator(".aj-caution h3").count(), 2);
  assert(
    await fresh.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(checks.at(-1), {
    contacts: [
      { type: "email", value: contact, id: "0" },
      { type: "upi", value: pay, id: "1" },
    ],
  });
  const share = await fresh
    .getByRole("link", { name: "Share on WhatsApp" })
    .getAttribute("href");
  await fresh.locator(".verdict summary").click();
  const download = fresh.waitForEvent("download");
  await click(fresh, "Save evidence (.json)");
  const exported = await readFile(await (await download).path(), "utf8");
  for (const v of [secret, facts, "reviewed report"])
    assert(!(decodeURIComponent(share) + exported).includes(v));
  await lookup(b, "Please contact " + support + " for interview help.");
  await see(b, "No matching reviewed reports");
  await fresh
    .getByRole("button", { name: "Dispute this match" })
    .first()
    .click();
  await fresh
    .getByLabel("Reason for correction")
    .fill("Incorrect address was attributed to this request");
  await click(fresh, "Submit dispute");
  await see(fresh, "Correction received");
  await click(mod, "Disputes");
  await see(mod, "Correction requests");
  await first();
  await see(mod, "Resolve dispute");
  await click(mod, "Review report #1");
  await mod.getByLabel(contact).uncheck();
  await approve("Correction requests");
  await lookup(b);
  await see(b, "UPI ID •••42 appeared");
  assert.equal(await b.locator(".aj-caution h3").count(), 1);
  await click(mod, "Reports");
  await first();
  await mod.getByLabel(contact).check();
  await approve();
  await lookup(b);
  await see(b, "Caution — 1 reviewed report");
  assert.equal(await b.locator(".aj-caution h3").count(), 2);
  await click(a, "Use a receipt");
  await a.getByLabel("Receipt secret").fill(secret);
  await click(a, "Withdraw report");
  await click(a, "Confirm permanent withdrawal");
  await see(a, "Report status · withdrawn");
  await lookup(
    b,
    "Pay a registration fee of Rs 5000 to UPI " + pay + " now to get this job.",
  );
  await see(b, "High concern");
  await see(b, "No matching reviewed reports");
  await lookup(b);
  await see(b, "No matching reviewed reports");
  await b.route("**/api/community/check", (r) => r.abort());
  await lookup(
    b,
    "Pay a registration fee of Rs 5000 to UPI " + pay + " now to get this job.",
  );
  await see(b, "High concern");
  await see(b, "Community check unavailable");
  assert.equal(
    await b.getByText("No matching reviewed reports", { exact: false }).count(),
    0,
  );
  await b.route("**/api/community/check", async (r) => {
    await new Promise((f) => setTimeout(f, 300));
    await r.fulfill({
      json: {
        total: 0,
        results: [
          { id: "0", status: "checked", count: 0, categories: [], month: null },
        ],
      },
    });
  });
  await click(b, "Retry community check");
  await click(b, "Skip");
  await b.waitForTimeout(450);
  await see(b, "Community reports were not checked.");
  const standalone = await open("#community", 360);
  const pdf = new PDFDocument({ size: [240, 240], margin: 0 });
  const chunks = [];
  pdf.on("data", (chunk) => chunks.push(chunk));
  const written = once(pdf, "end");
  pdf.text("First page").addPage().rect(0, 0, 240, 240).fill("#000000");
  pdf.end();
  await written;
  await standalone
    .locator("input[type=file]")
    .setInputFiles({
      name: "example.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.concat(chunks),
    });
  await standalone.getByLabel("PDF page (").fill("2");
  await click(standalone, "Load page and reset edits");
  await standalone.waitForFunction(
    () =>
      document
        .querySelector(".community canvas")
        .getContext("2d")
        .getImageData(20, 20, 1, 1).data[0] === 0,
  );
  await click(standalone, "Discard screenshot");
  assert.equal(await standalone.locator(".community img").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Shared reporting, redaction, moderation, correction, withdrawal, stale and unavailable checks passed",
  );
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  await rm(folder, { recursive: true, force: true, maxRetries: 3 });
}
