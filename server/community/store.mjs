import { DatabaseSync } from "node:sqlite";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
  createHmac,
} from "node:crypto";
import { readFileSync, realpathSync, existsSync } from "node:fs";
import { resolve, sep, dirname, isAbsolute } from "node:path";
import {
  canonical,
  masked,
  meaningful,
  blocked,
  answer,
} from "../../src/domain/community.ts";

const day = 86400000;
export function ensure(ok, code = 400) {
  if (!ok) throw Object.assign(new Error("Community request failed"), { code });
}
export const digest = (s) => createHash("sha256").update(s).digest("hex");
const month = (time) => new Date(time).toISOString().slice(0, 7);
export function openStore(env, clock = Date.now) {
  ensure(isAbsolute(env.COMMUNITY_DB));
  const file = resolve(env.COMMUNITY_DB);
  const location =
    realpathSync(existsSync(file) ? file : dirname(file)).toLowerCase() + sep;
  for (const root of [process.cwd(), env.SERVE_DIR].filter(Boolean)) {
    ensure(!location.startsWith(realpathSync(root).toLowerCase() + sep));
  }
  const key = Buffer.from(env.COMMUNITY_ENCRYPTION, "hex");
  const secret = Buffer.from(env.COMMUNITY_HMAC, "hex");
  ensure(key.length === 32 && secret.length === 32 && !key.equals(secret));
  const mac = (...values) =>
    "v1:" +
    createHmac("sha256", secret).update(JSON.stringify(values)).digest("hex");
  const extra = (env.COMMUNITY_EXCLUDE || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const excluded = (c) => c.type === "host" && blocked(canonical(c), extra);
  const days = (k, d) => {
    const v = Number(env["COMMUNITY_" + k + "_DAYS"] ?? d);
    ensure(Number.isInteger(v) && v > 0 && v <= 365);
    return v;
  };
  const policy = {
    pending: days("PENDING", 30),
    active: days("ACTIVE", 180),
    evidence: days("EVIDENCE", 30),
    cap: days("CAP", 60),
    disputes: days("DISPUTES", 60),
    uploads: env.COMMUNITY_UPLOADS !== "0",
  };
  ensure(policy.pending <= policy.active);
  function seal(value) {
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, nonce);
    return Buffer.concat([
      nonce,
      cipher.update(JSON.stringify(value)),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
  }
  function read(b) {
    if (!b) return null;
    const cipher = createDecipheriv("aes-256-gcm", key, b.slice(0, 12));
    cipher.setAuthTag(b.slice(-16));
    return JSON.parse(
      Buffer.concat([
        cipher.update(b.slice(12, -16)),
        cipher.final(),
      ]).toString(),
    );
  }
  const db = new DatabaseSync(file);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function transaction(fn, write = true) {
    db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  try {
    db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000",
    );
    transaction(() => {
      if (!one("PRAGMA user_version").user_version)
        db.exec(readFileSync(new URL("./001.sql", import.meta.url), "utf8"));
      ensure(one("PRAGMA user_version").user_version === 1);
      const check = mac("config", key.toString("hex"));
      run("INSERT OR IGNORE INTO settings VALUES('check',?)", check);
      ensure(
        one("SELECT value FROM settings WHERE name='check'").value === check,
      );
    });
  } catch (e) {
    db.close();
    throw e;
  }
  function event(report, dispute, action, reason) {
    run(
      "INSERT INTO events(report,dispute,created,action,reason) VALUES(?,?,?,?,?)",
      report,
      dispute,
      clock(),
      action,
      reason ? seal(reason) : null,
    );
  }
  function identify(c) {
    ensure(!excluded(c), 422);
    const value = canonical(c),
      lookup = mac(c.type, value);
    run(
      "INSERT OR IGNORE INTO identifiers(type,lookup,label,private) VALUES(?,?,?,?)",
      c.type,
      lookup,
      masked(c),
      seal(value),
    );
    return one(
      "SELECT id FROM identifiers WHERE type=? AND lookup=?",
      c.type,
      lookup,
    ).id;
  }
  function insert(data, images) {
    const now = clock(),
      request = digest(data.key),
      payload = mac("payload", data);
    const report = !!images;
    const prior = one(
      report
        ? "SELECT payload FROM reports WHERE request=?"
        : "SELECT payload FROM disputes WHERE request=?",
      request,
    );
    if (prior) {
      ensure(prior.payload === payload, 409);
      return { ok: true };
    }
    if (!report) {
      run(
        "INSERT INTO disputes(identifier,request,payload,details,created,expires) VALUES(?,?,?,?,?,?)",
        identify(data),
        request,
        payload,
        seal({ reason: data.reason, context: data.context }),
        now,
        now + policy.disputes * day,
      );
      return { ok: true };
    }
    const { company, channel, date, description, excerpt, category, contacts } =
      data;
    ensure(
      !date ||
        date <= new Date(now - data.offset * 60000).toISOString().slice(0, 10),
    );
    const receipt = digest(data.secret);
    ensure(!one("SELECT id FROM reports WHERE receipt=?", receipt), 409);
    const ids = contacts.map(identify);
    const incident = mac(
      "incident",
      contacts.map((c) => [c.type, canonical(c)]).sort(),
      category,
      date,
      [description, excerpt]
        .join(" ")
        .toLowerCase()
        .replace(/[^\p{L}\d]/gu, ""),
      images.map(digest).sort(),
    );
    const supported = Number(
      meaningful(description) || meaningful(excerpt) || images.length > 0,
    );
    const id = run(
      "INSERT INTO reports(status,category,created,expires,receipt,request,payload,incident,details,supported) VALUES('pending',?,?,?,?,?,?,?,?,?)",
      category,
      now,
      now + policy.pending * day,
      receipt,
      request,
      payload,
      incident,
      seal({ company, date, channel, description, excerpt }),
      supported,
    ).lastInsertRowid;
    ids.forEach((i, n) =>
      run(
        "INSERT INTO links(report,identifier,role) VALUES(?,?,?)",
        id,
        i,
        contacts[n].role,
      ),
    );
    for (const image of images)
      run(
        "INSERT INTO evidence VALUES(?,?,?,?)",
        randomBytes(24).toString("hex"),
        id,
        seal(image),
        now + policy.cap * day,
      );
    event(id, null, "submitted");
    return { ok: true };
  }
  function receipt({ secret }, withdraw) {
    const now = clock();
    const r = one(
      "SELECT id,status,expires FROM reports WHERE receipt=?",
      digest(secret),
    );
    ensure(r, 404);
    if (r.expires <= now) return { status: "expired" };
    if (!withdraw || r.status === "withdrawn") return { status: r.status };
    run(
      "UPDATE reports SET status='withdrawn',withdrawn=?,details=NULL,revision=revision+1,expires=min(expires,?) WHERE id=?",
      now,
      now + policy.pending * day,
      r.id,
    );
    run("DELETE FROM evidence WHERE report=?", r.id);
    run("DELETE FROM links WHERE report=?", r.id);
    event(r.id, null, "withdrawn");
    orphan();
    return { status: "withdrawn" };
  }
  function check({ contacts }) {
    const now = clock(),
      seen = new Set(),
      reports = new Set(),
      results = [];
    for (const c of contacts) {
      const lookup = mac(c.type, canonical(c));
      if (seen.has(lookup)) continue;
      seen.add(lookup);
      const skip = excluded(c);
      const rows = skip
        ? []
        : all(
            `SELECT DISTINCT r.id,r.category,r.created FROM identifiers i JOIN links l ON i.id=l.identifier JOIN reports r ON r.id=l.report
 WHERE i.type=? AND i.lookup=? AND l.decision='approved' AND r.status='approved' AND r.supported=1 AND r.expires>? ORDER BY r.created DESC`,
            c.type,
            lookup,
            now,
          );
      rows.forEach((r) => reports.add(r.id));
      results.push({
        id: c.id,
        status: skip ? "excluded" : "checked",
        count: rows.length,
        categories: [...new Set(rows.map((r) => r.category))],
        month: rows.length ? month(rows[0].created) : null,
      });
    }
    return answer.parse({ total: reports.size, results });
  }
  const summary =
    "id,category,created,reviewed,withdrawn,expires,revision,CASE WHEN expires<=? THEN 'expired' ELSE status END AS status";
  function queue({ page, status, category, disputes }) {
    const now = clock();
    if (disputes)
      return {
        items: all(
          "SELECT id,created,CASE WHEN resolved IS NULL THEN 'open' ELSE 'resolved' END status FROM disputes WHERE expires>? ORDER BY resolved IS NULL DESC,id DESC LIMIT 20 OFFSET ?",
          now,
          page * 20,
        ),
      };
    return {
      items: all(
        `SELECT * FROM (SELECT ${summary} FROM reports) WHERE (?='' OR status=?) AND (?='' OR category=?) ORDER BY id DESC LIMIT 20 OFFSET ?`,
        now,
        status,
        status,
        category,
        category,
        page * 20,
      ),
    };
  }
  function detail({ id, disputes }) {
    const now = clock();
    const r = disputes
      ? one(
          "SELECT id,created,expires,details,identifier,CASE WHEN resolved IS NULL THEN 'open' ELSE 'resolved' END status FROM disputes WHERE id=? AND expires>?",
          id,
          now,
        )
      : one(
          "SELECT " + summary + ",details,supported FROM reports WHERE id=?",
          now,
          id,
        );
    ensure(r, 404);
    const active = r.expires > now;
    const links = active
      ? all(
          `SELECT i.id,i.type,i.private,l.report,l.role,l.decision FROM identifiers i LEFT JOIN links l ON i.id=l.identifier WHERE ${disputes ? "i.id=?" : "l.report=?"}`,
          disputes ? r.identifier : id,
        ).map(({ private: b, ...l }) => ({ ...l, value: read(b) }))
      : [];
    const history = all(
      "SELECT action,created,reason FROM events WHERE " +
        (disputes ? "dispute" : "report") +
        "=? ORDER BY id",
      id,
    ).map((e) => ({ ...e, reason: read(e.reason) }));
    const images =
      disputes || !active
        ? []
        : all(
            "SELECT object FROM evidence WHERE report=? AND expires>?",
            id,
            now,
          ).map((x) => x.object);
    const related =
      disputes || !active
        ? []
        : all(
            `SELECT DISTINCT r.id,r.status,r.incident=s.incident AS exact FROM reports s JOIN links a ON a.report=s.id JOIN links b ON b.identifier=a.identifier JOIN reports r ON r.id=b.report WHERE s.id=? AND r.id!=s.id AND r.expires>? ORDER BY exact DESC,r.id DESC LIMIT 30`,
            id,
            now,
          );
    return {
      ...r,
      details: active ? read(r.details) : null,
      links,
      history,
      images,
      related,
    };
  }
  function evidence({ object }) {
    const now = clock();
    const e = one(
      "SELECT data,report FROM evidence JOIN reports ON reports.id=evidence.report WHERE object=? AND evidence.expires>? AND reports.expires>?",
      object,
      now,
      now,
    );
    ensure(e, 404);
    event(e.report, null, "viewed screenshot " + object.slice(0, 8));
    return { image: read(e.data) };
  }
  function decide({ id, revision, status, approved, reason }) {
    const now = clock(),
      r = one("SELECT * FROM reports WHERE id=?", id);
    ensure(r && r.revision === revision && r.expires > now, 409);
    const transitions = {
      pending: ["approved", "rejected", "duplicate"],
      approved: ["approved", "suspended", "rejected", "duplicate"],
      suspended: ["approved", "rejected", "duplicate"],
    };
    ensure(transitions[r.status]?.includes(status), 409);
    const links = all(
      "SELECT identifier,decision,type,private FROM links JOIN identifiers ON identifiers.id=links.identifier WHERE report=?",
      id,
    );
    const include = (l) => approved.includes(l.identifier);
    if (status === "approved") {
      ensure(
        r.supported &&
          approved.length &&
          links.filter(include).length === approved.length,
        422,
      );
      if (!r.reviewed) {
        const d = read(r.details);
        ensure(
          meaningful(d.description) ||
            meaningful(d.excerpt) ||
            one(
              "SELECT object FROM evidence WHERE report=? AND expires>?",
              id,
              now,
            ),
          422,
        );
      }
      ensure(
        !one(
          "SELECT id FROM reports WHERE incident=? AND id!=? AND status IN ('approved','suspended') AND expires>?",
          r.incident,
          id,
          now,
        ),
        409,
      );
      for (const l of links)
        if (include(l))
          ensure(
            l.decision !== "removed" &&
              !excluded({ type: l.type, value: read(l.private) }),
            422,
          );
    } else ensure(!approved.length);
    const changes = [];
    for (const l of links) {
      if (l.decision === "removed") continue;
      const next =
        status === "approved"
          ? include(l)
            ? "approved"
            : l.decision === "approved" || l.decision === "suspended"
              ? "suspended"
              : "excluded"
          : status === "suspended" && l.decision === "approved"
            ? "suspended"
            : status === "suspended"
              ? l.decision
              : "excluded";
      if (next !== l.decision) {
        run(
          "UPDATE links SET decision=? WHERE report=? AND identifier=?",
          next,
          id,
          l.identifier,
        );
        changes.push(l.identifier + " " + l.decision + " → " + next);
      }
    }
    ensure(changes.length || status !== r.status, 409);
    run(
      "UPDATE reports SET revision=revision+1,status=?,reviewed=coalesce(reviewed,?),expires=? WHERE id=?",
      status,
      now,
      r.created + policy.active * day,
      id,
    );
    run(
      "UPDATE evidence SET expires=min(expires,?) WHERE report=?",
      now + policy.evidence * day,
      id,
    );
    event(id, null, status + " " + changes.join(", "), reason);
    return { ok: true };
  }
  function remove({ id, revision, identifier, reason }) {
    const now = clock();
    ensure(
      run(
        "UPDATE reports SET revision=revision+1 WHERE id=? AND revision=? AND expires>? AND status IN ('approved','suspended')",
        id,
        revision,
        now,
      ).changes,
      409,
    );
    ensure(
      run(
        "UPDATE links SET decision='removed' WHERE report=? AND identifier=? AND decision='suspended'",
        id,
        identifier,
      ).changes,
      409,
    );
    run(
      "UPDATE reports SET status='rejected' WHERE id=? AND NOT EXISTS(SELECT 1 FROM links WHERE report=? AND decision IN ('approved','suspended'))",
      id,
      id,
    );
    event(id, null, "removed contact " + identifier, reason);
    return { ok: true };
  }
  function resolveDispute({ id, reason }) {
    const now = clock();
    ensure(
      run(
        "UPDATE disputes SET resolved=?,expires=min(expires,?) WHERE id=? AND resolved IS NULL AND expires>?",
        now,
        now + policy.pending * day,
        id,
        now,
      ).changes,
      409,
    );
    event(null, id, "resolved", reason);
    return { ok: true };
  }
  function orphan() {
    run(
      "DELETE FROM identifiers WHERE NOT EXISTS(SELECT 1 FROM links WHERE identifier=identifiers.id) AND NOT EXISTS(SELECT 1 FROM disputes WHERE identifier=identifiers.id)",
    );
  }
  function cleanup() {
    for (const table of ["evidence", "reports", "disputes"])
      run("DELETE FROM " + table + " WHERE expires<=?", clock());
    orphan();
  }
  return {
    policy,
    close: () => db.close(),
    insert: (...a) => transaction(() => insert(...a)),
    receipt: (...a) => transaction(() => receipt(...a)),
    check: (a) => transaction(() => check(a), false),
    queue,
    detail: (a) => transaction(() => detail(a), false),
    decide: (a) => transaction(() => decide(a)),
    remove: (a) => transaction(() => remove(a)),
    resolve: (a) => transaction(() => resolveDispute(a)),
    evidence: (a) => transaction(() => evidence(a)),
    cleanup: () => transaction(cleanup),
  };
}
