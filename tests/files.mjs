import { chromium } from "playwright";
import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const origin = process.env.APP_URL || "http://127.0.0.1:5173";
  const page = await browser.newPage({ viewport: { width: 360, height: 830 } });
  const bad = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith(origin + "/") ||
      r.method() !== "GET" ||
      r.postData()
    )
      bad.push(r.url());
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.setDefaultTimeout(18000);
  await page.goto(origin);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const file = (name, mimeType, buffer) =>
    page.locator("input[type=file]").setInputFiles({ name, mimeType, buffer });
  const message = "Pay a registration fee today";
  const shot = await page.evaluate((text) => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 200;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, 900, 200);
    g.font = "bold 48px Arial";
    g.fillStyle = "black";
    g.fillText(text, 30, 105);
    return ["png", "jpeg", "webp"].map((f) => c.toDataURL("image/" + f));
  }, message);
  const doc = await browser.newPage();
  const pdf = async (html) => {
    await doc.setContent(html);
    return doc.pdf();
  };
  const many = await pdf(
    Array.from(
      { length: 11 },
      (_, i) =>
        '<div style="break-before:page">' +
        message +
        " Item " +
        (i + 1) +
        "</div>",
    ).join(""),
  );
  const scanned = await pdf('<img width="680" src="' + shot[0] + '">');
  const mixed = await pdf(
    '<div>First page</div><div style="break-before:page"><img width="680" src="' +
      shot[0] +
      '"></div>',
  );
  const hybrid = await pdf(
    '<div>Interview details</div><img width="680" src="' + shot[0] + '">',
  );
  const locked = await new Promise((resolve) => {
    const pdf = new PDFDocument({ userPassword: "synthetic-fixture" });
    const chunks = [];
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.text("Synthetic test only").end();
  });
  await doc.close();
  await click("File");
  const review = async () => {
    await page.locator("textarea,[role=alert]").first().waitFor();
    if (await page.locator("[role=alert]").count())
      throw Error(await page.locator("[role=alert]").innerText());
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    return page.locator("textarea").inputValue();
  };
  for (const [type, data] of [
    ["empty", Buffer.alloc(0)],
    ["Unsupported", Buffer.from("fake")],
    ["exceeds", Buffer.alloc(10000001)],
    ["damaged", Buffer.from("%PDF-1.5 corrupt")],
    ["Password-protected", locked],
  ]) {
    await file("bad.pdf", "application/pdf", data);
    await page.getByRole("alert").filter({ hasText: type }).waitFor();
  }
  console.log("invalid files passed");
  await page.clock.install();
  await page.route(
    "**/ocr/eng.traineddata.gz",
    async (route) => {
      await page.clock.fastForward(121000);
      await route.continue();
    },
    { times: 1 },
  );
  const image = (i) =>
    file(
      "photo." + ["png", "jpeg", "webp"][i],
      "image/" + ["png", "jpeg", "webp"][i],
      Buffer.from(shot[i].split(",")[1], "base64"),
    );
  await image(0);
  await page.getByText(/Reading timed out/).waitFor();
  console.log("timeout passed");
  await image(0);
  await click("Cancel");
  await page.getByText(/Reading cancelled/).waitFor();
  for (const i of [0, 1, 2]) {
    await image(i);
    assert.match(await review(), /registration fee/i);
    await click("Clear");
  }
  console.log("image OCR and cancellation passed");
  await file("long.pdf", "application/pdf", many);
  const body = await review();
  assert.match(body, /Item 10/);
  assert.doesNotMatch(body, /Item 11/);
  await page.getByText(/were omitted/).waitFor();
  await click("Run Deep Scan");
  await page.getByText("High concern", { exact: true }).waitFor();
  await click("Back");
  await page
    .locator("textarea")
    .fill("No registration fee. Your job interview is scheduled for Monday.");
  await click("Run Deep Scan");
  await page
    .getByText("No major warning signs detected", { exact: true })
    .waitFor();
  await click("Start a new scan");
  await click("File");
  console.log("page bounds and corrections passed");
  await file("mixed.pdf", "application/pdf", mixed);
  await click("Use selectable text only");
  assert.match(await review(), /First page/);
  await page.getByText(/No text included from pages 2/).waitFor();
  await click("Clear");
  await file("scan.pdf", "application/pdf", scanned);
  await click("Run OCR");
  assert.match(await review(), /registration fee/i);
  await click("Clear");
  await file("hybrid.pdf", "application/pdf", hybrid);
  assert.match(await review(), /Interview details/);
  await page.getByText(/Images on pages/).waitFor();
  await click("Clear");
  await page.getByLabel(/Also read images/).check();
  await file("hybrid.pdf", "application/pdf", hybrid);
  assert.match(await review(), /registration fee/i);
  await click("Run Deep Scan");
  await page.getByText("High concern", { exact: true }).waitFor();
  assert.deepEqual(bad, []);
  assert.deepEqual(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await indexedDB.databases()).length,
    ]),
    [0, 0, 0],
  );
  console.log("mixed and scanned PDF, storage and network passed");
} finally {
  await browser.close();
}
