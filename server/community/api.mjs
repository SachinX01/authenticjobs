import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
import argon2 from "argon2";
import sharp from "sharp";
import { z } from "zod";
import {
  submission,
  dispute,
  receipt,
  lookup,
  states,
  category,
  meaningful,
  sensitive,
} from "../../src/domain/community.ts";
import { openStore, ensure, digest } from "./store.mjs";

const id = z.int().positive();
const reason = z
  .string()
  .trim()
  .max(500)
  .refine(meaningful)
  .refine((s) => !sensitive(s));
const admin = {
  queue: z.strictObject({
    page: z.int().min(0).max(100000),
    status: z.union([z.literal(""), z.enum(states)]),
    category: z.union([z.literal(""), category]),
    disputes: z.boolean(),
  }),
  detail: z.strictObject({ id, disputes: z.boolean() }),
  evidence: z.strictObject({ object: z.string().regex(/^[0-9a-f]{48}$/) }),
  decide: z.strictObject({
    id,
    revision: z.int().nonnegative(),
    status: z.enum(["approved", "rejected", "duplicate", "suspended"]),
    approved: z.array(id).max(10),
    reason,
  }),
  resolve: z.strictObject({ id, reason }),
  remove: z.strictObject({
    id,
    revision: z.int().nonnegative(),
    identifier: id,
    reason,
  }),
};
const login = z.strictObject({ password: z.string().min(1).max(256) });
const limits = {
  reports: 6,
  check: 60,
  receipt: 15,
  disputes: 6,
  evidence: 30,
  login: 5,
  admin: 120,
  policy: 60,
};
async function sanitise(encoded) {
  try {
    const bytes = Buffer.from(encoded, "base64");
    ensure(bytes.length <= 3145728 && bytes.toString("base64") === encoded);
    const img = sharp(bytes, { limitInputPixels: 16000000, failOn: "warning" });
    const meta = await img.metadata();
    ensure(
      ["png", "jpeg", "webp"].includes(meta.format) &&
        !meta.isPaletteAnimated &&
        !(meta.pages > 1),
    );
    const output = await img
      .rotate()
      .flatten({ background: "white" })
      .webp({ lossless: true })
      .toBuffer();
    ensure(output.length <= 3145728);
    return output.toString("base64");
  } catch {
    ensure(false, 415);
  }
}
export function communityApi(env, clock = Date.now) {
  const origin = env.COMMUNITY_ORIGIN;
  const url = new URL(origin);
  ensure(
    url.origin === origin &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname))),
  );
  const store = openStore(env, clock);
  const sessions = new Map(),
    buckets = new Map();
  const secure = url.protocol === "https:";
  const name = secure ? "__Host-aj" : "ajLocal";
  const cookie = (token, age) =>
    name +
    "=" +
    token +
    "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
    age +
    (secure ? "; Secure" : "");
  function charge(group, ip, n = 1) {
    const now = clock();
    for (const map of [sessions, buckets])
      for (const [k, v] of map) if (v.until <= now) map.delete(k);
    const key = group + digest(ip);
    const bucket = buckets.get(key) ?? { until: now + 60000, n: 0 };
    const max = Number(
      env["COMMUNITY_LIMIT_" + group.toUpperCase()] ?? limits[group],
    );
    ensure(buckets.size < 10000 && (bucket.n += n) <= max, 429);
    buckets.set(key, bucket);
  }
  let decoding = 0,
    verifying = 0;
  async function handle(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (data) => res.end(JSON.stringify(data));
    try {
      ensure(
        req.method === "POST" &&
          req.headers.origin === origin &&
          req.headers["content-type"] === "application/json" &&
          req.headers["x-aj"] === "community",
        403,
      );
      const match = /^\/api\/(admin\/)?community\/([a-z]+(?:\/[a-z]+)?)$/.exec(
        req.url,
      );
      ensure(match, 404);
      const [, restricted, action] = match;
      const ip =
        env.COMMUNITY_TRUST_PROXY === "1"
          ? String(req.headers["x-real-ip"] || "")
          : req.socket.remoteAddress;
      ensure(isIP(ip), 403);
      const group = restricted
        ? ["login", "evidence"].includes(action)
          ? action
          : "admin"
        : action.startsWith("reports/")
          ? "receipt"
          : action;
      ensure(Object.hasOwn(limits, group), 404);
      charge(group, ip);
      const token =
        (req.headers.cookie || "")
          .split(/;\s*/)
          .find((c) => c.startsWith(name + "="))
          ?.slice(name.length + 1) || "";
      if (restricted) {
        ensure(env.COMMUNITY_PASSWORD_HASH?.startsWith("$argon2id$"), 403);
        if (action !== "login") ensure(sessions.has(digest(token)), 401);
      }
      const cap = !restricted && action === "reports" ? 8500000 : 32768;
      ensure(Number(req.headers["content-length"] ?? 0) <= cap, 413);
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        ensure(length <= cap, 413);
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString());
      if (restricted) {
        if (action === "login") {
          const { password } = login.parse(body);
          ensure(verifying < 2, 429);
          verifying++;
          try {
            ensure(
              await argon2.verify(env.COMMUNITY_PASSWORD_HASH, password),
              401,
            );
          } finally {
            verifying--;
          }
          const secret = randomBytes(32).toString("hex");
          sessions.delete(digest(token));
          sessions.set(digest(secret), { until: clock() + 1800000 });
          res.setHeader("Set-Cookie", cookie(secret, 1800));
          return send({ ok: true });
        }
        ensure(sessions.get(digest(token))?.until > clock(), 401);
        if (action === "logout") {
          sessions.delete(digest(token));
          res.setHeader("Set-Cookie", cookie("", 0));
          return send({ ok: true });
        }
        ensure(Object.hasOwn(admin, action), 404);
        return send(store[action](admin[action].parse(body)));
      }
      switch (action) {
        case "policy":
          z.strictObject({}).parse(body);
          return send(store.policy);
        case "reports": {
          const input = submission.parse(body);
          const images = [];
          if (input.images.length) {
            ensure(store.policy.uploads, 503);
            ensure(decoding < 2, 429);
            decoding++;
            try {
              for (const file of input.images)
                images.push(await sanitise(file));
            } finally {
              decoding--;
            }
          }
          return send(store.insert(input, images));
        }
        case "disputes":
          return send(store.insert(dispute.parse(body)));
        case "reports/status":
        case "reports/withdraw":
          return send(
            store.receipt(receipt.parse(body), action.endsWith("withdraw")),
          );
        case "check": {
          const input = lookup.parse(body);
          charge("check", ip, input.contacts.length - 1);
          return send(store.check(input));
        }
        default:
          ensure(false, 404);
      }
    } catch (e) {
      res.statusCode =
        e instanceof z.ZodError || e instanceof SyntaxError
          ? 400
          : [400, 401, 403, 404, 409, 413, 415, 422, 429, 503].includes(e.code)
            ? e.code
            : 503;
      if (res.statusCode === 429) res.setHeader("Retry-After", "60");
      send({ error: res.statusCode });
    }
  }
  return { handle, store };
}
export function configure(env) {
  try {
    return communityApi(env).handle;
  } catch {
    if (env.COMMUNITY_DB)
      console.warn(
        "Community unavailable. Check private storage, keys and origin.",
      );
    return (_, res) =>
      res
        .writeHead(503, {
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        })
        .end('{"error":503}');
  }
}
