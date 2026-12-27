import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (const width of [1280, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    const external = [];
    page.on("request", (req) => {
      if (
        !req
          .url()
          .startsWith((process.env.APP_URL || "http://127.0.0.1:5173") + "/")
      )
        external.push(req.url());
    });
    page.on("pageerror", (e) => console.error(e.message));
    page.setDefaultTimeout(6000);
    await page.goto((process.env.APP_URL || "http://127.0.0.1:5173") + "/");
    assert.match(await page.title(), /^AuthenticateJobs/);
    assert.equal(await page.locator(".brand").textContent(), "AuthenticateJobs");
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const check = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await page.locator("textarea").waitFor();
    await page.emulateMedia({ colorScheme: "dark" });
    for (const selector of ["body", "header", ".scanner-art .panel", ".entry"]) {
      assert.equal(
        await page.locator(selector).evaluate(el => getComputedStyle(el).backgroundColor),
        selector === "body" ? "rgb(250, 248, 242)" : "rgb(255, 255, 255)",
      );
    }
    await page.evaluate(() => document.fonts.ready);
    await check();
    if (process.env.SHOTS)
      await page.screenshot({
        path: "dist/home" + width + ".png",
        fullPage: true,
      });
    await click("Try an example");
    await click("Review & scan");
    await click("Run Deep Scan");
    await page.getByText("High concern", { exact: true }).waitFor();
    const share = page.getByRole("link", { name: "Share on WhatsApp" });
    await share.waitFor({ state: "visible" });
    // Warnings come first, so the share card sits below the overview.
    // It must still be fully reachable on screen once scrolled to.
    await share.scrollIntoViewIfNeeded();
    const bounds = await share.boundingBox();
    const viewport = page.viewportSize();
    assert(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height);
    await check();
    await page.locator(".verdict summary").click();
    const card = await page.locator(".verdict-preview").textContent();
    const shareUrl = new URL(await page.locator(".verdict-tools a").getAttribute("href"));
    assert.equal(shareUrl.origin, "https://wa.me");
    assert.equal(shareUrl.searchParams.get("text"), card);
    assert.match(card, /TCS[\s\S]*High concern/);
    assert.doesNotMatch(card, /1930|cybercrime\.gov\.in/);
    const saving = page.waitForEvent("download");
    await click("Save evidence (.json)");
    const file = await saving;
    const record = JSON.parse(await readFile(await file.path(), "utf8"));
    assert.equal(record.card, card);
    assert.equal(record.scannedText, undefined);
    await page.locator(".verdict input").check();
    const privateDownload = page.waitForEvent("download");
    await click("Save evidence (.json)");
    const privateFile = await privateDownload;
    const privateRecord = JSON.parse(await readFile(await privateFile.path(), "utf8"));
    assert.ok(privateRecord.scannedText.length);
    assert.equal(await page.locator(".verdict-tools a").getAttribute("href"), shareUrl.href);
    await check();
    await click("Start a new scan");
    await click("Job URL");
    await page.locator("textarea").fill("https://unknown.example/path");
    await click("Review & scan");
    await click("Run Deep Scan");
    await page.getByText(/Content not inspected/).waitFor();
    await click("Quick check");
    await page.locator("select").first().selectOption({ index: 5 });
    await page.getByText(/Critical/).waitFor();
    await check();
    assert.deepEqual(external, []);
    assert.equal(
      await page.evaluate(() => localStorage.length + sessionStorage.length),
      0,
    );
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
