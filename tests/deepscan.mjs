// Deep Scan exit checks for Phases 10 and 11. Starts the simulated research
// server and a Vite dev server in research mode on free loopback ports.
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as net } from "node:net";
import { createServer } from "vite";
import { tmpdir } from "node:os";
import { join } from "node:path";

const free = () =>
  new Promise((resolve) => {
    const s = net().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const researchPort = await free();
const research = spawn(process.execPath, ["server/index.mjs"], {
  env: {
    ...process.env,
    PORT: String(researchPort),
    RESEARCH_PROVIDER: "simulated",
    RESEARCH_CACHE_FILE: join(tmpdir(), "authenticatejobs-cache-" + researchPort + ".json"),
    RESEARCH_SIMULATED_DELAY_MS: "1200",
    RESEARCH_RATE_PER_MINUTE: "120",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const logs = [];
await new Promise((resolve, reject) => {
  research.stdout.on("data", (d) => {
    logs.push(String(d));
    if (String(d).includes("listening")) resolve();
  });
  research.on("exit", reject);
});
process.env.RESEARCH_PORT = String(researchPort);
process.env.RESEARCH_PROVIDER = "simulated";
const vite = await createServer({
  mode: "research",
  server: { host: "127.0.0.1", port: await free(), strictPort: true },
  logLevel: "error",
});
await vite.listen();
const origin = "http://127.0.0.1:" + vite.config.server.port;
const browser = await chromium.launch({ channel: "msedge" });
const sample =
  "Company: Northwind Talent\nRole: Talent Acquisition Specialist\nJob ID: NW-2041\nLocation: Mumbai. On-site role. Apply to recruiter.nw@gmail.com or call 9876543210.";
try {
  for (const [width, scheme] of [
    [360, "light"],
    [1280, "dark"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 860 },
      colorScheme: scheme,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const api = [];
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(origin + "/")) errors.push("external " + r.url());
      if (r.url().includes("/api/")) api.push(r.postData() ?? "");
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const see = (text) => page.getByText(text).first().waitFor();
    const fit = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "horizontal overflow at " + width,
      );
    const axe = async (name) => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      if (violations.length) {
        console.log(scheme, name, violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]));
        process.exitCode = 1;
      }
    };
    const expand = () => page.getByText("More posts and full details", { exact: true }).click();
    const begin = async (text) => {
      await page.goto(origin + "/#scanner");
      await page.locator("textarea").fill(text);
      await click("Review & scan");
      await click("Run Deep Scan");
      await page.getByRole("heading", { name: "Confirm public research" }).waitFor();
    };

    // Consent preview: declining sends nothing and returns to review.
    await begin(sample);
    await fit();
    await axe("consent");
    const preview = await page.getByLabel("Request preview").innerText();
    assert.match(preview, /Northwind Talent/);
    assert.match(preview, /NW-2041/);
    assert.doesNotMatch(preview, /@|9876543210/);
    await page.getByLabel(/Public employer name/).fill("");
    assert(await page.getByRole("button", { name: "Send and run Deep Scan" }).isDisabled());
    await see("Enter the public employer name to research it.");
    await page.getByLabel(/Public employer name/).fill("hr@northwind.example");
    assert(await page.getByRole("button", { name: "Send and run Deep Scan" }).isDisabled());
    await page.getByLabel(/Public employer name/).fill("Northwind Talent");
    await click("Don’t send · back to review");
    await page.getByRole("heading", { name: "Review your input" }).waitFor();
    assert.deepEqual(api, []);

    // Continue without research: local report marked incomplete, nothing sent.
    await click("Run Deep Scan");
    await click("Continue without public research");
    await see("Deep Scan incomplete");
    await see("You chose not to send research fields.");
    assert.equal(await page.getByRole("button", { name: "Retry research" }).count(), 0);
    assert.deepEqual(api, []);

    // Preview again, send and receive simulated research.
    await click("Preview research fields");
    await click("Send and run Deep Scan");
    await see("Public research in progress.");
    await see(/Research results come from fictional fixtures/);
    await page.locator(".research.pending").waitFor({ state: "detached" });
    assert.equal(api.length, 1);
    const sent = JSON.parse(api[0]);
    assert.deepEqual(Object.keys(sent).sort(), ["city", "employer", "requestId", "role", "vacancyId"]);
    assert.equal(sent.city, "Mumbai");
    assert.doesNotMatch(api[0], /@|9876543210|gmail|Apply/);
    assert.equal(await page.locator("h1").count(), 1);
    await expand();
    await see("Personal mailbox");
    // Report sections mask contact details. Only the manual lookup shows them.
    for (let i = 0; i < 4; i++)
      assert.doesNotMatch(
        await page.locator("details.card").nth(i).innerText(),
        /recruiter\.nw@|9876543210/,
      );
    assert.match(await page.locator(".scoring").innerText(), /\d+ of \d+ applicable checks completed/);
    await fit();
    await axe("report");
    if (process.env.SHOTS)
      await page.screenshot({
        path: join(tmpdir(), "authenticatejobs-deepscan-" + width + "-" + scheme + ".png"),
        fullPage: true,
      });

    // Cancellation leaves an incomplete report with retry, then retry
    // completes inside the same report.
    await begin(sample);
    await click("Send and run Deep Scan");
    await click("Cancel research");
    await see("Research was cancelled.");
    await click("Retry research");
    await page.locator(".research.pending").waitFor({ state: "detached" });
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.getByText("Deep Scan incomplete").count(), 0);

    // Quota reached.
    await begin("Company: Quota Example Co\nInterview for the analyst role in Pune.");
    await click("Send and run Deep Scan");
    await see("The research limit has been reached. Try again later.");
    await page.getByRole("button", { name: "Retry research" }).waitFor();

    // Offline: nothing leaves the browser.
    const before = api.length;
    await begin(sample);
    await context.setOffline(true);
    await click("Send and run Deep Scan");
    await see("You are offline. Nothing was sent.");
    assert.equal(api.length, before);
    await context.setOffline(false);

    // Phase 12: similar directory names need confirmation before sending.
    await begin("Company: Tata\nInterview for the analyst role in Pune next week.");
    await page.getByRole("group", { name: "Which employer do you mean?" }).waitFor();
    assert(await page.getByRole("button", { name: "Send and run Deep Scan" }).isDisabled());
    // Choosing resolves the name, so the choice list disappears.
    await page.getByLabel("Tata Steel").click();
    assert.equal(await page.getByRole("group", { name: "Which employer do you mean?" }).count(), 0);
    assert.match(await page.getByLabel("Request preview").innerText(), /Tata Steel/);
    assert(!(await page.getByRole("button", { name: "Send and run Deep Scan" }).isDisabled()));

    // Phases 13, 15 and 16: grouped listings, edited details and the summary.
    await page.goto(origin + "/#scanner");
    await page.locator("textarea").fill(sample);
    await click("Review & scan");
    await page.getByLabel("City", { exact: true }).fill("Pune");
    await click("Run Deep Scan");
    await page.getByLabel(/^City/).first().fill("Mumbai");
    await click("Send and run Deep Scan");
    await page.locator(".research.pending").waitFor({ state: "detached" });
    await expand();
    await see("One underlying listing across 3 copies");
    assert.equal(await page.locator(".listing").count(), 1);
    // The review edit (Pune) is compared with offices and listings separately:
    // Pune is one of two offices, while the listing is in Mumbai.
    assert.match(await page.locator("article.compare", { hasText: "Location vs employer offices" }).innerText(), /Match/);
    assert.match(await page.locator("article.compare", { hasText: "Location vs vacancy listings" }).innerText(), /Different/);
    assert.match(await page.locator(".summary").innerText(), /^Summary\n/);
    assert.match(await page.locator(".summary").innerText(), /No AI was used/);
    await fit();
    await axe("report-phases");

    // Phase 18: reporting a payment puts recovery first and preselects it.
    await page.getByLabel("I already paid").check();
    assert.match(await page.locator(".ranked li").first().innerText(), /Act on the payment now/);
    await click("Open recovery plan");
    assert(await page.getByLabel("Paid money").isChecked());
    assert.match(await page.locator(".recovery ol").innerText(), /bank or payment provider[\s\S]*1930[\s\S]*Stop replying/);
    await click("Back");

    // Keyboard reaches recovery help from the decision section.
    const help = page.getByRole("button", { name: "Already applied? Get recovery help" });
    await help.focus();
    await page.keyboard.press("Enter");
    await page.getByLabel("Paid money").waitFor();

    assert.deepEqual(errors, []);
    console.log(width, scheme, "consent, payload, cancel, retry, quota, offline passed");
    await context.close();
  }
  assert(!logs.join("").includes("Northwind"), "server logged a submitted field");
} finally {
  await browser.close();
  await vite.close();
  research.kill();
}
