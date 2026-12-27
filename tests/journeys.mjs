import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge" });
const origin = process.env.APP_URL || "http://127.0.0.1:5173";
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const problems = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("request", (r) => {
      if (
        r.url().startsWith("http") &&
        (!r.url().startsWith(origin + "/") || r.method() !== "GET")
      )
        problems.push(r.url());
    });
    page.on("dialog", (d) => d.accept());
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const see = (text) => page.getByText(text).first().waitFor();
    const fit = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await page.goto(origin);
    await page.locator("textarea").waitFor();
    await page.keyboard.press("Tab");
    assert(
      await page.evaluate(() => document.activeElement.tagName === "BUTTON"),
    );
    await fit();
    const scan = async (text) => {
      await page.locator("textarea").fill(text);
      await click("Review & scan");
      await click("Run Deep Scan");
      await page.getByText("More posts and full details", { exact: true }).click();
      await see("Manual contact lookup");
      await fit();
    };
    const ordinary =
      "Your job interview for the analyst role is on Friday. Wipro hr@wipro.com";
    await scan(ordinary);
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw Error("denied");
          },
        },
      }),
    );
    await click("Copy selected value");
    await see(/Clipboard unavailable/);
    assert.equal(
      await page.locator('.fulldetails a[href="https://cybercrime.gov.in/"]').count(),
      1,
    );
    assert.equal(await page.locator('.act a[href="https://cybercrime.gov.in/"]').count(), 1);
    await see(/wipro.com .match./);
    await page
      .locator("select[name=outcome]")
      .selectOption({ label: "No match" });
    await click("Record outcome");
    await see(/No match · User-reported/);
    assert.equal(
      await page.evaluate(async () => (await indexedDB.databases()).length),
      0,
    );
    const save = async (fresh) => {
      await click("Save to tracker");
      if (fresh) await page.getByLabel("Job title").fill("Analyst");
      else await page.getByLabel("Save to").selectOption({ index: 1 });
      await click("Save on this device");
      await see("Scan a new message or offer");
    };
    await save(true);
    await page.reload();
    await see("Analyst");
    const stale = await page.context().newPage();
    await stale.goto(origin + "/#tracker");
    await stale.getByText("Edit job or stage").click();
    const tryStale = async () => {
      await stale.getByLabel("Job title").fill("Stale edit");
      await stale.getByText("Update job").click();
      await stale
        .getByText(/changed in another tab/)
        .waitFor({ timeout: 5000 });
    };
    const bad =
      "Wipro onboarding deposit required. Contact private@wipro.com.evil.example <img src=x onerror=alert(1)>";
    for (const text of [bad, bad, ordinary]) {
      await click("Scan a new message or offer");
      await scan(text);
      assert.equal(await page.locator("img").count(), 0);
      await save(false);
    }
    await see("Repeated · Recruitment payment");
    await see(/2 unresolved/);
    await tryStale();
    await stale.reload();
    await stale.getByText("Edit job or stage").click();
    assert.equal(await page.locator(".job h3").innerText(), "High concern");
    await fit();
    await page.getByText("Edit job or stage").click();
    await page.getByLabel("Job title").fill("Designer");
    await page.getByLabel("Company label").fill("Private 9988776655");
    await page.getByLabel("Hiring stage").selectOption("offer");
    await click("Update job");
    await see("Designer");
    await page.getByText("Record verification").click();
    await page.getByLabel("Task").selectOption("fee");
    await page
      .getByLabel("Outcome")
      .selectOption({ label: "Resolved with evidence" });
    await page.getByLabel("Evidence source").fill("Company desk");
    await page
      .getByLabel("Redacted evidence")
      .fill("New letter replaces offer private@fiction.example");
    await click("Save verification");
    await see(/1 unresolved/);
    const downloading = page.waitForEvent("download");
    await click("Export JSON");
    const download = await downloading;
    const data = await readFile(await download.path(), "utf8");
    assert(!/private@|hr@|onerror|9988776655/.test(data));
    assert.equal(JSON.parse(data).jobs.length, 1);
    await click("Delete job");
    await see(/No jobs saved/);
    await tryStale();
    await stale.close();
    await page.reload();
    await see(/No jobs saved/);
    await click("Scan a new message or offer");
    await scan(ordinary);
    await save(true);
    await click("Clear all jobs");
    await see(/No jobs saved/);
    await page.reload();
    await see(/No jobs saved/);
    await click("Recovery");
    await page.getByLabel("Paid money").check();
    await page.getByLabel("Disclosed credentials").check();
    await page.getByLabel("Progress note").selectOption({ index: 1 });
    await fit();
    await page.emulateMedia({ media: "print" });
    assert((await page.locator("body").innerText()).includes("Bank contacted"));
    assert.equal(await page.locator("input:visible").count(), 0);
    assert((await page.pdf()).length > 5000);
    await page.emulateMedia({ media: "screen" });
    await page.goto(origin + "/#employers");
    await see("Employer directory");
    await fit();
    await click("Scanner");
    await scan("Pay a fee to sample@upi");
    await see(/Payment ID lookup support/);
    assert.equal(await page.locator("select[name=outcome]").count(), 0);
    await page.evaluate(() =>
      Object.defineProperty(window, "indexedDB", {
        get: () => {
          throw Error("disabled");
        },
      }),
    );
    await click("Tracker");
    await see(/Browser storage unavailable/);
    await page.context().setOffline(true);
    await see(/Offline/);
    await click("Scanner");
    await scan("Send your password now");
    await see("High concern");
    assert.deepEqual(problems, []);
    console.log(
      width,
      "lookup, save, history, export, deletion, recovery, print and offline passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
