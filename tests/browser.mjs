import { chromium } from "playwright";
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
    await page.evaluate(() => document.fonts.ready);
    await check();
    if (process.env.SHOTS)
      await page.screenshot({
        path: "dist/home" + width + ".png",
        fullPage: true,
      });
    await click("Try a synthetic example");
    await click("Review & scan");
    await click("Run Deep Scan");
    await page.getByText("High concern", { exact: true }).waitFor();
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
    await click("Employers");
    await page.locator("input").fill("unknown");
    await page.getByText(/Unlisted employer/).waitFor();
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
