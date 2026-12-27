// A real Node listener, synthetic Twilio signature and isolated on-disk receipts.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import twilio from "twilio";

const home = await mkdtemp(join(tmpdir(), "aj-whatsapp-"));
const path = "/api/whatsapp/webhook";
const url = "https://test.example.test" + path;
const token = randomBytes(16).toString("hex");
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  WHATSAPP_PORT: "0",
  RESEARCH_PROVIDER: "simulated",
  TWILIO_WEBHOOK_URL: url,
  TWILIO_AUTH_TOKEN: token,
  TWILIO_REPLY_MODE: "trial",
  TWILIO_ACCOUNT_SID: "",
  TWILIO_WHATSAPP_FROM: "",
  TWILIO_TRIAL_RECIPIENT: "",
};
const params = {
  Body: "TCS hiring for Data Analyst in Pune. Pay a registration fee of Rs 5000.",
  From: "whatsapp:+12025550142",
  NumMedia: "0",
  MessageSid: "SM" + randomBytes(16).toString("hex"),
};
async function run() {
  const child = spawn(
    process.execPath,
    ["server/index.mjs", "--whatsapp-only"],
    { env, stdio: ["ignore", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: child.stdout });
  const output = [];
  lines.on("line", (line) => output.push(line));
  try {
    const [line] = await once(lines, "line", {
      signal: AbortSignal.timeout(15000),
    });
    const endpoint = line.split(" ").at(-1);
    assert.equal(new URL(endpoint).pathname, path);
    assert.equal(
      (await fetch(new URL("/api/community/policy", endpoint))).status,
      404,
    );
    assert.equal((await fetch(endpoint)).status, 405);
    const send = (signature) =>
      fetch(endpoint, {
        method: "POST",
        headers: { "X-Twilio-Signature": signature },
        body: new URLSearchParams(params),
      });
    assert.equal((await send("invalid")).status, 403);
    const signed = twilio.getExpectedTwilioSignature(token, url, params);
    assert.equal((await send(signed)).status, 204);
    assert.equal((await send(signed)).status, 204);
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
  return output.join("\n");
}
try {
  assert.equal(
    execFileSync(process.execPath, ["-p", "require('node:os').homedir()"], {
      env,
      encoding: "utf8",
    }).trim(),
    home,
  );
  const first = await run();
  assert.equal(first.match(/High concern/g)?.length, 1);
  assert(!first.includes(params.From) && !first.includes(params.Body));
  assert(!(await run()).includes("Local WhatsApp preview"));
  console.log(
    "Signed webhook, route isolation and restart deduplication passed.",
  );
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 3 });
}
