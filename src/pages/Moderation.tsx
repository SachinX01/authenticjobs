import { useState } from "react";
import { z } from "zod";
import {
  accepted,
  category,
  categories,
  kind,
  labels,
  states,
} from "../domain/community";
import { post } from "../services/community";
const row = z.object({
  id: z.number(),
  created: z.number(),
  category: category.optional(),
  status: z.string(),
});
const queue = z.object({ items: z.array(row) });
const detail = row.extend({
  revision: z.number().optional(),
  details: z.record(z.string(), z.string()).nullable(),
  supported: z.number().optional(),
  images: z.array(z.string()),
  links: z.array(
    z.object({
      id: z.number(),
      report: z.number().nullable(),
      decision: z.string().nullable(),
      type: kind,
      value: z.string(),
      role: z.string().nullable(),
    }),
  ),
  related: z.array(
    z.object({ id: z.number(), status: z.string(), exact: z.number() }),
  ),
  history: z.array(
    z.object({
      created: z.number(),
      reason: z.string().nullable(),
      action: z.string(),
    }),
  ),
});
const initial = { page: 0, category: "", status: "", disputes: false };
function heading(r: z.infer<typeof row>) {
  return (
    "#" +
    r.id +
    " · " +
    r.status +
    " · " +
    (r.category ? categories[r.category] + " · " : "") +
    new Date(r.created).toLocaleString()
  );
}
export function Moderation() {
  const [password, set] = useState(""),
    [logged, login] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [filters, filter] = useState(initial),
    [items, list] = useState<z.infer<typeof row>[]>([]),
    [item, show] = useState<z.infer<typeof detail>>();
  const [reason, explain] = useState(""),
    [approved, select] = useState<number[]>([]),
    [image, preview] = useState("");
  async function run(f: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await f();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function clear() {
    show(undefined);
    preview("");
    select([]);
    explain("");
  }
  async function load(f = filters) {
    clear();
    filter(f);
    list([]);
    list((await post("queue", f, queue, true)).items);
  }
  async function open(id: number, disputes = filters.disputes) {
    clear();
    const r = await post("detail", { id, disputes }, detail, true);
    show(r);
    select(r.links.filter((l) => l.decision === "approved").map((l) => l.id));
  }
  function decide(status: string) {
    if (!item) return;
    run(async () => {
      if (item.revision === undefined)
        await post("resolve", { id: item.id, reason }, accepted, true);
      else
        await post(
          "decide",
          {
            id: item.id,
            revision: item.revision,
            reason,
            status,
            approved: status === "approved" ? approved : [],
          },
          accepted,
          true,
        );
      await load();
    });
  }
  const dispute = item?.revision === undefined;
  return (
    <section className="community">
      <h1>Private moderation</h1>
      <fieldset disabled={busy}>
        {!logged ? (
          <>
            <label>
              Moderator password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <button
              onClick={() =>
                run(async () => {
                  set("");
                  await post("login", { password }, accepted, true);
                  login(true);
                  await load(initial);
                })
              }
            >
              Sign in
            </button>
          </>
        ) : (
          <>
            <div className="aj-row">
              <button onClick={() => run(() => load(initial))}>Reports</button>
              <button
                onClick={() => run(() => load({ ...initial, disputes: true }))}
              >
                Disputes
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    clear();
                    list([]);
                    login(false);
                    await post("logout", {}, accepted, true);
                  })
                }
              >
                Log out
              </button>
            </div>
            {!item ? (
              <>
                <h2>
                  {filters.disputes
                    ? "Correction requests"
                    : "Reports for review"}
                </h2>
                {!filters.disputes && (
                  <div className="aj-grid">
                    <label>
                      Status
                      <select
                        value={filters.status}
                        onChange={(e) =>
                          run(() =>
                            load({
                              ...filters,
                              page: 0,
                              status: e.target.value,
                            }),
                          )
                        }
                      >
                        <option value="">All statuses</option>
                        {states.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Category
                      <select
                        value={filters.category}
                        onChange={(e) =>
                          run(() =>
                            load({
                              ...filters,
                              page: 0,
                              category: e.target.value,
                            }),
                          )
                        }
                      >
                        <option value="">All categories</option>
                        {Object.entries(categories).map(([v, s]) => (
                          <option key={v} value={v}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {!items.length && <p>No items on this page.</p>}
                {items.map((r) => (
                  <p key={r.id}>
                    <button onClick={() => run(() => open(r.id))}>
                      {heading(r)}
                    </button>
                  </p>
                ))}
                <div className="aj-row">
                  <button
                    disabled={!filters.page}
                    onClick={() =>
                      run(() => load({ ...filters, page: filters.page - 1 }))
                    }
                  >
                    Previous page
                  </button>
                  Page {filters.page + 1}
                  <button
                    disabled={items.length < 20}
                    onClick={() =>
                      run(() => load({ ...filters, page: filters.page + 1 }))
                    }
                  >
                    Next page
                  </button>
                </div>
              </>
            ) : (
              <>
                <button onClick={() => run(() => load())}>Back to queue</button>
                <h2>{heading(item)}</h2>
                {Object.entries(item.details || {}).map(([k, v]) => (
                  <p key={k}>
                    <strong>{k}</strong> · {v || "—"}
                  </p>
                ))}
                {item.related.map((r) => (
                  <p key={r.id}>
                    {r.exact
                      ? "Likely repeated incident"
                      : "Shared contact only"}{" "}
                    ·{" "}
                    <button onClick={() => run(() => open(r.id, false))}>
                      Review #{r.id} · {r.status}
                    </button>
                  </p>
                ))}
                {item.images.map((object, i) => (
                  <button
                    key={object}
                    onClick={() =>
                      run(async () =>
                        preview(
                          (
                            await post(
                              "evidence",
                              { object },
                              z.object({ image: z.string() }),
                              true,
                            )
                          ).image,
                        ),
                      )
                    }
                  >
                    View private screenshot {i + 1}
                  </button>
                ))}
                {image && (
                  <img
                    alt="Private evidence"
                    src={"data:image/webp;base64," + image}
                  />
                )}
                {!dispute && (
                  <p>
                    Approve only contacts directly supported by the evidence.
                    Verify the category and check for repeated incidents. Shared
                    contact alone is insufficient. Uncheck an approved contact
                    to suspend it. Recheck to reinstate it. Suspend the whole
                    report if none should remain active.
                  </p>
                )}
                {item.links.map((l) => (
                  <label key={l.id + "-" + l.report}>
                    {!dispute && (
                      <input
                        type="checkbox"
                        disabled={l.decision === "removed"}
                        checked={approved.includes(l.id)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...approved, l.id]
                              : approved.filter((n) => n !== l.id),
                          )
                        }
                      />
                    )}
                    #{l.id} · {labels[l.type]} · {l.value} · {l.role} ·{" "}
                    {l.decision}
                  </label>
                ))}
                {dispute &&
                  item.links.map(
                    (l) =>
                      l.report && (
                        <button
                          key={l.report}
                          onClick={() => run(() => open(l.report!, false))}
                        >
                          Review report #{l.report}
                        </button>
                      ),
                  )}
                {["open", "pending", "approved", "suspended"].includes(
                  item.status,
                ) && (
                  <>
                    <label>
                      Decision reason (at least 12 letters or numbers)
                      <textarea
                        maxLength={500}
                        value={reason}
                        onChange={(e) => explain(e.target.value)}
                      />
                    </label>
                    {dispute ? (
                      <button onClick={() => decide("resolved")}>
                        Resolve dispute
                      </button>
                    ) : (
                      <div className="aj-row">
                        <button
                          disabled={!approved.length || !item.supported}
                          onClick={() => decide("approved")}
                        >
                          Approve selected contacts
                        </button>
                        {item.links
                          .filter((l) => l.decision === "suspended")
                          .map((l) => (
                            <button
                              key={l.id}
                              onClick={() =>
                                run(async () => {
                                  await post(
                                    "remove",
                                    {
                                      id: item.id,
                                      revision: item.revision,
                                      identifier: l.id,
                                      reason,
                                    },
                                    accepted,
                                    true,
                                  );
                                  await load();
                                })
                              }
                            >
                              Permanently remove contact #{l.id}
                            </button>
                          ))}
                        {item.status === "approved" && (
                          <button onClick={() => decide("suspended")}>
                            Suspend report
                          </button>
                        )}
                        <button onClick={() => decide("duplicate")}>
                          Mark duplicate
                        </button>
                        <button onClick={() => decide("rejected")}>
                          Reject report
                        </button>
                      </div>
                    )}
                  </>
                )}
                <h3>Audit history</h3>
                {item.history.map((h, i) => (
                  <p key={i}>
                    {new Date(h.created).toLocaleString()} · {h.action} ·{" "}
                    {h.reason}
                  </p>
                ))}
              </>
            )}
          </>
        )}
      </fieldset>
      <p role="alert">{error}</p>
    </section>
  );
}
