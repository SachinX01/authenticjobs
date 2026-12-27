import { beforeEach, afterEach, it, expect } from "vitest";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import argon2 from "argon2";
import sharp from "sharp";
import { communityApi } from "../server/community/api.mjs";
import {
  canonical,
  candidates,
  blocked,
  sensitive,
  submission,
} from "../src/domain/community.ts";
const token = () => randomBytes(32).toString("hex");
const origin = "http://localhost:5173",
  password = token(),
  hash = await argon2.hash(password);
const email = { type: "email", value: "A.tag+2@example.test" },
  upi = { type: "upi", value: "Demo42@upi" };
const data = () => ({
  secret: token(),
  key: token(),
  contacts: [
    { ...email, role: "Recruiter" },
    { ...upi, role: "Payment recipient" },
  ],
  description: "Requested deposit before interview",
  company: "Example",
  excerpt: "",
  date: "",
  offset: 0,
  category: "deposit",
  channel: "Email",
  confirmed: true,
  images: [],
});
const check = {
  contacts: [
    { ...email, id: "a" },
    { ...upi, id: "b" },
    { ...upi, id: "c" },
  ],
};
const decision = {
  id: 1,
  revision: 0,
  status: "approved",
  approved: [1, 2],
  reason: "Payment request matches these contacts",
};
const day = 86400000;
let api, env, now, dir, cookie;
beforeEach(() => {
  now = Date.UTC(2026, 11, 1);
  cookie = "";
  dir = mkdtempSync(join(tmpdir(), "aj-unit-"));
  env = {
    COMMUNITY_ORIGIN: origin,
    COMMUNITY_DB: join(dir, "private.db"),
    COMMUNITY_HMAC: token(),
    COMMUNITY_ENCRYPTION: token(),
    COMMUNITY_PASSWORD_HASH: hash,
  };
  api = communityApi(env, () => now);
});
afterEach(() => {
  api.store.close();
  rmSync(dir, { recursive: true, force: true });
});
async function call(path, body = {}, headers = {}) {
  const req = Object.assign(
    Readable.from([Buffer.from(JSON.stringify(body))]),
    {
      url:
        "/api/" +
        (path.startsWith("!") ? "admin/" : "") +
        "community/" +
        path.replace(/^!/, ""),
      method: "POST",
      socket: { remoteAddress: "127.0.0.1" },
      headers: {
        origin,
        "x-aj": "community",
        "content-type": "application/json",
        cookie,
        ...headers,
      },
    },
  );
  const res = {
    statusCode: 200,
    setHeader(k, v) {
      if (k === "Set-Cookie") cookie = v.split(";")[0];
      this[k] = v;
    },
    end(v) {
      this.json = JSON.parse(v);
    },
  };
  await api.handle(req, res);
  expect(res["Cache-Control"]).toBe("no-store");
  return res.json;
}
it("normalises by type, preserves aliases and never guesses an email domain as a website", () => {
  const phone = (value) => canonical({ type: "phone", value });
  expect(phone("98765 43210")).toBe(phone("+91 98765-43210"));
  expect(phone("+1 202 555 0142")).toBe("+12025550142");
  expect(phone("43210")).toBe("");
  expect(canonical({ ...email, value: " A.tag+2@BÜCHER.example " })).toBe(
    "A.tag+2@xn--bcher-kva.example",
  );
  expect(canonical({ ...upi, type: "email" })).toBe("");
  expect(canonical({ ...email, type: "upi" })).toBe("");
  expect(canonical(upi)).toBe("demo42@upi");
  expect(candidates("hi " + upi.value + " " + email.value).contacts).toEqual([
    email,
  ]);
  expect(candidates("").contacts).toEqual([]);
  expect(candidates("ftp://jobs.example.test")).toEqual({
    contacts: [],
    unsupported: true,
  });
  expect(
    canonical({
      type: "host",
      value: "https://Hire.Example.test.:8080/a?q=1#x",
    }),
  ).toBe("hire.example.test");
  expect(canonical({ type: "host", value: "javascript:alert(1)" })).toBe("");
  for (const host of ["gmail.com", "jobs.tcs.com", "linkedin.com", "bit.ly"])
    expect(blocked(host)).toBe(true);
  expect(blocked("tcs.com.example.test")).toBe(false);
  expect(sensitive("OTP: 123456")).toBe(true);
  expect(submission.safeParse({ ...data(), contacts: [] }).success).toBe(false);
});
it("keeps submissions private, resolves concurrent retries, persists decisions and checks expiry without cleanup", async () => {
  const report = data();
  expect(
    await Promise.all([call("reports", report), call("reports", report)]),
  ).toEqual([{ ok: true }, { ok: true }]);
  expect(await call("reports", { ...report, secret: token() })).toEqual({
    error: 409,
  });
  expect((await call("check", check)).total).toBe(0);
  expect(await call("!login", { password })).toEqual({ ok: true });
  const decisions = await Promise.all([
    call("!decide", decision),
    call("!decide", decision),
  ]);
  expect(decisions).toContainEqual({ error: 409 });
  expect(decisions).toContainEqual({ ok: true });
  api.store.close();
  for (const v of [
    email.value,
    report.secret,
    report.description,
    decision.reason,
  ])
    expect(readFileSync(env.COMMUNITY_DB).includes(v)).toBe(false);
  api = communityApi(env, () => now);
  expect(await call("check", check)).toEqual({
    total: 1,
    results: ["a", "b"].map((id) => ({
      id,
      status: "checked",
      count: 1,
      categories: ["deposit"],
      month: "2026-12",
    })),
  });
  now += 181 * day;
  expect((await call("check", check)).total).toBe(0);
  expect(await call("reports/status", { secret: report.secret })).toEqual({
    status: "expired",
  });
  expect(() =>
    api.store.decide({
      ...decision,
      revision: 1,
      status: "rejected",
      approved: [],
    }),
  ).toThrow();
  api.store.cleanup();
  api.store.cleanup();
  expect(await call("reports/status", { secret: report.secret })).toEqual({
    error: 404,
  });
});
it("enforces support, deduplicates incidents, and rejects stale withdrawal decisions", async () => {
  const a = data(),
    b = { ...data(), company: "Other Example" };
  await call("reports", a);
  await call("reports", b);
  await call("reports", { ...data(), description: "" });
  await call("!login", { password });
  expect(await call("!decide", decision)).toEqual({ ok: true });
  expect(await call("!decide", { ...decision, id: 2 })).toEqual({ error: 409 });
  expect(await call("!decide", { ...decision, id: 3 })).toEqual({ error: 422 });
  expect(await call("reports/withdraw", { secret: token() })).toEqual({
    error: 404,
  });
  await call("reports/withdraw", { secret: a.secret });
  expect(await call("!decide", { ...decision, revision: 1 })).toEqual({
    error: 409,
  });
  expect((await call("check", check)).total).toBe(0);
});
it("denies untrusted requests, enforces sessions, throttles per identifier and validates fields", async () => {
  expect(await call("!queue")).toEqual({ error: 401 });
  expect(await call("!evidence")).toEqual({ error: 401 });
  expect(
    await call("!login", { password }, { origin: "https://example.test" }),
  ).toEqual({ error: 403 });
  await call("!login", { password });
  const old = cookie;
  await call("!logout");
  expect(await call("!queue", {}, { cookie: old })).toEqual({ error: 401 });
  expect(await call("check", { ...check, message: "unselected" })).toEqual({
    error: 400,
  });
  expect(await call("reports", { ...data(), date: "2026-12-03" })).toEqual({
    error: 400,
  });
  expect(
    await call("reports", { ...data(), description: "OTP 123456" }),
  ).toEqual({ error: 400 });
  expect(
    await call("reports", {
      ...data(),
      category: "other",
      description: "none",
    }),
  ).toEqual({ error: 400 });
  env.COMMUNITY_LIMIT_CHECK = "3";
  now += 61000;
  expect((await call("check", check)).total).toBe(0);
  expect(await call("check", check)).toEqual({ error: 429 });
});
it("checks real image contents, size, private access, expiry and audit", async () => {
  const png = async (width) =>
    (
      await sharp({
        create: { width, height: width, channels: 3, background: "white" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
  const a = data();
  for (const [images, error] of [
    [["bad"], 415],
    [["a".repeat(4194305)], 400],
    [["", "", ""], 400],
    [[await png(4001)], 415],
  ])
    expect(await call("reports", { ...a, images })).toEqual({ error });
  expect(await call("reports", { ...a, images: [await png(24)] })).toEqual({
    ok: true,
  });
  const detail = () => api.store.detail({ id: 1, disputes: false });
  const object = detail().images[0];
  expect(await call("!evidence", { object })).toEqual({ error: 401 });
  await call("!login", { password });
  expect((await call("!evidence", { object })).image).toBeTruthy();
  expect(detail().history.at(-1).action).toMatch(/viewed/);
  api.store.decide(decision);
  now += 31 * day;
  expect(detail().images).toEqual([]);
  expect(() => api.store.evidence({ object })).toThrow();
  api.store.cleanup();
  expect(api.store.check(check).total).toBe(1);
});
it("matches only exact hosts and counts distinct incidents sharing an address", async () => {
  const send = async (id, description) => {
    const host = {
      type: "host",
      value: "https://hire.example.test/apply",
      role: "Request website",
    };
    await call("reports", { ...data(), contacts: [host], description });
    api.store.decide({ ...decision, id, approved: [1] });
  };
  await send(1, "Asked for an equipment deposit");
  await send(2, "Another request for a different fee");
  const result = await call("check", {
    contacts: [
      "hire.example.test",
      "example.test",
      "a.hire.example.test",
      "hire.example.test.example",
      "gmail.com",
    ].map((value, i) => ({ type: "host", value, id: String(i) })),
  });
  expect(result.results.map((r) => r.count)).toEqual([2, 0, 0, 0, 0]);
  expect(result.results.at(-1).status).toBe("excluded");
});
it("removes a suspended contact without affecting the other link and closes corrections exactly once", async () => {
  const a = data();
  await call("reports", a);
  await call("!login", { password });
  await call("!decide", decision);
  expect(
    await call("disputes", {
      ...email,
      key: token(),
      reason: "Misattributed mailbox on document",
      context: "",
    }),
  ).toEqual({ ok: true });
  expect(api.store.check(check).results.map((r) => r.count)).toEqual([1, 1]);
  const remove = {
    id: 1,
    revision: 1,
    identifier: 1,
    reason: "Payment unrelated to this mailbox",
  };
  expect(await call("!remove", remove)).toEqual({ error: 409 });
  expect(
    await call("!decide", { ...decision, revision: 1, approved: [2] }),
  ).toEqual({ ok: true });
  expect(await call("!remove", { ...remove, revision: 2 })).toEqual({
    ok: true,
  });
  expect(await call("!decide", { ...decision, revision: 3 })).toEqual({
    error: 422,
  });
  expect(api.store.check(check).results.map((r) => r.count)).toEqual([0, 1]);
  const resolution = { id: 1, reason: remove.reason };
  expect(await call("!resolve", resolution)).toEqual({ ok: true });
  expect(await call("!resolve", resolution)).toEqual({ error: 409 });
  now += 31 * day;
  api.store.cleanup();
  expect(api.store.queue({ disputes: true, page: 0 }).items).toEqual([]);
});
