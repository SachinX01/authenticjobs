import { useEffect, useMemo, useRef, useState } from "react";
import {
  answer,
  blocked,
  candidates,
  categories,
  labels,
  masked,
  type Answer,
  type Contact,
} from "../domain/community";
import { post } from "../services/community";
import { ReportForm, Receipt, Correction } from "../pages/Community";
import "../pages/community.css";
const count = (n: number) => n + " reviewed report" + (n === 1 ? "" : "s");
function Check({
  contacts,
  correct,
}: {
  contacts: Contact[];
  correct: (c: Contact) => void;
}) {
  const [selected, set] = useState<number[]>([]),
    [result, save] = useState<Answer>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function reset(s = "") {
    active.current?.abort();
    save(undefined);
    wait(false);
    say(s);
  }
  async function check() {
    reset();
    const controller = new AbortController();
    active.current = controller;
    wait(true);
    try {
      const input = selected.map((i) => ({ ...contacts[i], id: String(i) }));
      const response = await post(
        "check",
        { contacts: input },
        answer,
        false,
        controller.signal,
      );
      if (
        response.results.length !== input.length ||
        input.some((c) => !response.results.some((r) => r.id === c.id))
      )
        throw Error();
      if (!controller.signal.aborted) save(response);
    } catch (e) {
      if (!controller.signal.aborted)
        say(
          "Community check unavailable. Your local scan is still available. " +
            ((e as Error).message.startsWith("Community")
              ? ""
              : (e as Error).message),
        );
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  const excluded = (c: Contact) => c.type === "host" && blocked(c.value);
  const checked = result?.results.filter((r) => r.status === "checked") || [];
  const skip = "Those addresses cannot be checked at domain level.";
  if (!contacts.length)
    return <p>No contact details were available to check.</p>;
  return (
    <>
      {!!result?.total && (
        <p className="aj-caution">
          <strong>Pause before paying</strong> · A reviewed community report
          matched. See the contact details below.
        </p>
      )}
      <p>
        Select only recruitment contacts. Leave out your own details and
        unrelated contacts. Only selected values, their types and short row
        numbers go to AuthenticateJobs. This is separate from Deep Scan and
        creates no report.
      </p>
      {contacts.map((c, i) =>
        excluded(c) ? (
          <p key={i}>
            {c.value} · skipped. {skip}
          </p>
        ) : (
          <label key={i}>
            <input
              type="checkbox"
              checked={selected.includes(i)}
              disabled={selected.length >= 10 && !selected.includes(i)}
              onChange={(e) => {
                reset();
                set(
                  e.target.checked
                    ? [...selected, i]
                    : selected.filter((v) => v !== i),
                );
              }}
            />
            {labels[c.type]} · {c.value}
          </label>
        ),
      )}
      {contacts.some((c) => !excluded(c)) && (
        <div className="aj-row">
          <button
            className="primary"
            disabled={!selected.length || busy}
            onClick={check}
          >
            {message.includes("unavailable")
              ? "Retry community check"
              : "Check community reports"}
          </button>
          <button
            onClick={() => {
              reset("Community reports were not checked.");
              set([]);
            }}
          >
            Skip
          </button>
        </div>
      )}
      <div role="status">
        {busy ? "Checking community reports…" : message}
        {result && (
          <>
            {result.results
              .filter((r) => r.status === "excluded")
              .map((r) => (
                <p key={r.id}>
                  {masked(contacts[+r.id])} · skipped. {skip}
                </p>
              ))}
            {checked.length > 0 &&
              (result.total === 0 ? (
                <p>
                  No matching reviewed reports found. This does not establish
                  that the offer is genuine.
                </p>
              ) : (
                <div className="aj-caution">
                  <strong>Caution — {count(result.total)} in total</strong>
                  {checked
                    .filter((r) => r.count)
                    .map((r) => {
                      const c = contacts[+r.id];
                      return (
                        <div key={r.id}>
                          <h3>
                            {labels[c.type]} {masked(c)} appeared in{" "}
                            {count(r.count)}
                          </h3>
                          <p>
                            Reports mentioned{" "}
                            {r.categories.map((k) => categories[k]).join(", ")}.
                            Most recent report in{" "}
                            {new Date(
                              r.month + "-01T00:00Z",
                            ).toLocaleDateString("en", {
                              month: "long",
                              year: "numeric",
                              timeZone: "UTC",
                            })}
                            .
                          </p>
                          <button onClick={() => correct(c)}>
                            Dispute this match
                          </button>
                        </div>
                      );
                    })}
                  <p>
                    These reports concern the selected identifiers. They do not
                    establish fraud, who controls them or whether the employer
                    was involved. Counts refer to reports, not unique people.
                    Pause payment and verify through the employer’s official
                    contact.
                  </p>
                  <a href="#employers">Find official employer contacts</a> ·{" "}
                  <a href="#recovery">Recovery and official reporting</a>
                </div>
              ))}
          </>
        )}
      </div>
    </>
  );
}
export function CommunityCard({ text }: { text?: string }) {
  const { contacts, unsupported } = useMemo(
    () => candidates(text || ""),
    [text],
  );
  const [view, set] = useState(text === undefined ? "report" : ""),
    [contact, select] = useState<Contact>();
  const panel = useRef<HTMLDivElement>(null);
  function open(name: string, c?: Contact) {
    select(c);
    set(name);
    requestAnimationFrame(() => panel.current?.focus());
  }
  return (
    <section className="community" aria-label="Community reports">
      {text === undefined ? (
        <h1>Community reports</h1>
      ) : (
        <>
          <h2>Community reports</h2>
          {unsupported && (
            <p>
              Unsupported addresses were skipped. They cannot be checked at
              domain level.
            </p>
          )}
          {(!unsupported || contacts.length > 0) && (
            <Check contacts={contacts} correct={(c) => open("correction", c)} />
          )}
        </>
      )}
      <div className="aj-row">
        <button onClick={() => open("report")}>
          Report suspicious recruitment
        </button>
        <button onClick={() => open("receipt")}>Use a receipt</button>
        <button onClick={() => open("correction")}>Request correction</button>
      </div>
      <div ref={panel} tabIndex={-1}>
        {view === "report" && <ReportForm contacts={contacts} />}
        {view === "correction" && (
          <Correction key={contact?.value} contact={contact} />
        )}
        {view === "receipt" && <Receipt />}
        {view && (
          <div className="aj-row">
            <button onClick={() => open("")}>Close and clear form</button>
            <a href="#recovery">Recovery and official reporting</a>
          </div>
        )}
      </div>
    </section>
  );
}
