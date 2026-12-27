import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
const browser = await chromium.launch({ channel: "msedge" });
const origin = process.env.APP_URL || "http://127.0.0.1:5173";
try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 840 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const check = async (name) => {
    const tree = await page.locator("main").ariaSnapshot();
    assert.match(tree, /heading/);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    console.log(
      name,
      violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    );
    if (violations.length) process.exitCode = 1;
    if (process.env.SHOTS)
      await page.screenshot({
        path: join(tmpdir(), "authenticatejobs-" + name + ".png"),
      });
  };
  await page.goto(origin);
  await page.locator("textarea").waitFor();
  await check("mobile");
  const activate = async (name) => {
    const button = page.getByRole("button", { name, exact: true });
    await button.focus();
    await page.keyboard.press("Enter");
  };
  await activate("Try a synthetic example");
  await activate("Review & scan");
  await check("review");
  await activate("Run Deep Scan");
  await page.getByRole("heading", { name: "Stop. Do not pay or share anything" }).waitFor();
  await page.getByText("More posts and full details", { exact: true }).click();
  assert.match(
    await page.locator("main").ariaSnapshot(),
    /Manual contact lookup/,
  );
  await check("results");
  await activate("Save to tracker");
  await page.getByLabel("Job title").fill("Analyst");
  await activate("Save on this device");
  await page.locator(".job").waitFor();
  await check("tracker");
  await page.setViewportSize({ width: 1280, height: 850 });
  for (const path of ["scanner", "employers", "quick", "privacy", "recovery"]) {
    await activate(
      path === "quick" ? "Quick check" : path[0].toUpperCase() + path.slice(1),
    );
    await page.locator("nav [aria-current]").waitFor();
    await page.waitForFunction(
      (p) =>
        document
          .querySelector("nav [aria-current]")
          .textContent.toLowerCase()
          .includes(p),
      path,
    );
    if (path === "recovery") {
      for (const label of ["Paid money", "Disclosed credentials"]) {
        await page.getByLabel(label).focus();
        await page.keyboard.press("Space");
      }
    }
    await check(path);
  }
  await page.emulateMedia({ media: "print" });
  await check("print");
} finally {
  await browser.close();
}
