import { useEffect, useMemo, useRef, useState } from "react";
import type { infer as Infer } from "zod";
import directory from "../data/employers.json";
import {
  accepted,
  blocked,
  canonical,
  categories,
  channels,
  labels,
  localDate,
  meaningful,
  policy,
  roles,
  sensitive,
  status,
  submission,
  dispute,
  type Contact,
  type Kind,
} from "../domain/community";
import { post, randomToken } from "../services/community";
import { Evidence } from "../components/Evidence";
import "./community.css";

const warning =
  "Remove Aadhaar, PAN, bank details, passwords, OTPs, signatures and other people’s information. Local checks can miss secrets.";
const exclude =
  "Shared, unsupported or official addresses cannot be checked at domain level.";
const blank: Contact = { type: "email", value: "" };
const empty = () => ({ ...blank, selected: false, role: "" });
type Row = ReturnType<typeof empty>;
const types = Object.entries(labels).map(([value, label]) => (
  <option key={value} value={value}>
    {label}
  </option>
));
const bad = (c: Contact) =>
  !canonical(c)
    ? "Enter a valid " + labels[c.type] + "."
    : c.type === "host" && blocked(canonical(c))
      ? exclude
      : "";
export { ReportForm, Receipt, Correction };
function usePolicy() {
  const [value, set] = useState<Infer<typeof policy>>(),
    [error, fail] = useState("");
  function load() {
    fail("");
    post("policy", {}, policy)
      .then(set)
      .catch((e) => fail(e.message));
  }
  useEffect(load, []);
  return {
    value,
    notice: !value && (
      <div role="status">
        {error ? (
          <>
            {error} <button onClick={load}>Retry connection</button>
          </>
        ) : (
          "Checking availability…"
        )}
      </div>
    ),
  };
}
function ContactInput({
  c,
  update,
}: {
  c: Contact;
  update: (v: Contact) => void;
}) {
  return (
    <div className="aj-grid">
      <label>
        Contact type
        <select
          value={c.type}
          onChange={(e) =>
            update({ type: e.target.value as Kind, value: c.value })
          }
        >
          {types}
        </select>
      </label>
      <label>
        Contact value
        <input
          autoComplete="off"
          maxLength={512}
          value={c.value}
          onChange={(e) => update({ type: c.type, value: e.target.value })}
        />
      </label>
    </div>
  );
}
function Correction({ contact = blank }: { contact?: Contact }) {
  const [c, change] = useState(contact),
    [reason, explain] = useState(""),
    [context, add] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState(false);
  const { value, notice } = usePolicy();
  const key = useMemo(() => randomToken(), [c, reason, context]);
  async function send() {
    const data = { ...c, reason, context, key };
    if (!dispute.safeParse(data).success)
      return fail(
        bad(c) ||
          "Give a specific reason with at least 12 letters or numbers and remove secrets.",
      );
    wait(true);
    try {
      await post("disputes", data, accepted);
      finish(true);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return done ? (
    <p role="status">
      Correction received for private review. No match status is confirmed or
      changed.
    </p>
  ) : (
    <fieldset disabled={busy}>
      <legend>Request a correction</legend>
      <ContactInput c={c} update={change} />
      <p>
        {warning} A moderator will read this request. It does not automatically
        remove a warning. {value && "Kept up to " + value.disputes + " days."}
      </p>
      <label>
        Reason for correction
        <textarea
          value={reason}
          onChange={(e) => explain(e.target.value)}
          maxLength={1000}
        />
      </label>
      <label>
        Redacted supporting context (optional)
        <textarea
          value={context}
          onChange={(e) => add(e.target.value)}
          maxLength={1000}
        />
      </label>
      {notice}
      <button disabled={!value} onClick={send}>
        Submit dispute
      </button>
      <p role="alert">{error}</p>
    </fieldset>
  );
}
function Receipt() {
  const [secret, set] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [confirm, ask] = useState(false);
  async function run(withdraw = false) {
    wait(true);
    say("");
    try {
      const r = await post(
        withdraw ? "reports/withdraw" : "reports/status",
        { secret: secret.trim() },
        status,
      );
      say("Report status · " + r.status);
      ask(false);
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>Private receipt</legend>
      <label>
        Receipt secret
        <input
          autoComplete="off"
          type="password"
          value={secret}
          onChange={(e) => {
            set(e.target.value);
            say("");
            ask(false);
          }}
        />
      </label>
      <div className="aj-row">
        <button onClick={() => run()}>Check status</button>
        <button onClick={() => (confirm ? run(true) : ask(true))}>
          {confirm ? "Confirm permanent withdrawal" : "Withdraw report"}
        </button>
      </div>
      <p role="status">{message}</p>
    </fieldset>
  );
}
function ReportForm({ contacts }: { contacts: Contact[] }) {
  const [rows, set] = useState<Row[]>(() =>
    contacts.length ? contacts.map((c) => ({ ...empty(), ...c })) : [empty()],
  );
  const [company, name] = useState(""),
    [category, choose] = useState(""),
    [channel, where] = useState<string>("Unknown"),
    [date, when] = useState(""),
    [description, describe] = useState(""),
    [excerpt, quote] = useState("");
  const [images, attach] = useState<string[]>([]),
    [editing, edit] = useState(false),
    [confirmed, confirm] = useState(false),
    [preview, show] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState(false);
  const { value: p, notice } = usePolicy();
  const [secret] = useState(randomToken),
    [key, rekey] = useState(randomToken),
    [offset] = useState(() => new Date().getTimezoneOffset());
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, [preview, done]);
  const selected = rows.filter((r) => r.selected);
  const data = {
    contacts: selected.map((c) => ({
      type: c.type,
      value: canonical(c),
      role: c.role,
    })),
    company,
    category,
    channel,
    date,
    description,
    excerpt,
    images,
    secret,
    key,
    offset,
    confirmed: true,
  };
  const problem =
    selected.length < 1 || selected.length > 10
      ? "Choose 1 to 10 contacts."
      : selected.some((c) => bad(c) || !c.role)
        ? "Check selected contacts and confirm each role."
        : new Set(data.contacts.map((c) => c.type + c.value)).size !==
            selected.length
          ? "Remove repeated contacts."
          : !category
            ? "Choose what happened."
            : date > localDate()
              ? "Choose today or an earlier date."
              : [company, description, excerpt].some(sensitive)
                ? "Remove possible secrets from your text."
                : category === "other" && !meaningful(description)
                  ? "Describe what happened with at least 12 letters or numbers."
                  : editing
                    ? "Add or discard the screenshot first."
                    : !submission.safeParse(data).success
                      ? "Check the fields, date and contact roles."
                      : "";
  async function send() {
    if (busy || problem || !confirmed) return;
    wait(true);
    fail("");
    try {
      await post("reports", data, accepted);
      finish(true);
    } catch (e) {
      fail(
        (e as Error).message +
          (images.length
            ? " If screenshot storage is unavailable, edit the report and remove each screenshot to confirm text-only submission."
            : "") +
          " Retry with the same details. If unsure, check this private receipt before editing. " +
          secret,
      );
    } finally {
      wait(false);
    }
  }
  function update(i: number, v: Partial<Row>) {
    set(rows.map((r, j) => (j === i ? { ...r, ...v } : r)));
  }
  if (done)
    return (
      <>
        <h3 tabIndex={-1} ref={title}>
          Report received · pending review
        </h3>
        <p role="status">
          Keep this receipt private. Anyone with it can check status or
          withdraw. Save it now. It will disappear when you leave.
        </p>
        <code>{secret}</code>
        <button
          onClick={() =>
            navigator.clipboard.writeText(secret).then(
              () => fail("Copied"),
              () => fail("Select and copy the receipt above."),
            )
          }
        >
          Copy receipt
        </button>
        <p role="status">{error}</p>
      </>
    );
  return (
    <>
      <h3 ref={title} tabIndex={-1}>
        {preview
          ? "Review what will leave this device"
          : "Which contact made the suspicious request?"}
      </h3>
      {notice}
      <p>
        No name, account or reporter contact required. Authorised moderators can
        read submitted material. Limited network information is processed to
        prevent abuse. Complete anonymity cannot be guaranteed. This community
        report does not file a police complaint.
      </p>
      {p && (
        <p>
          Pending reports expire after {p.pending} days. Reviewed reports last
          up to {p.active} days from submission. Screenshots expire {p.evidence}{" "}
          days after review or {p.cap} days from submission, whichever comes
          first. Withdrawal removes screenshots and stops matches immediately.
        </p>
      )}
      {!preview ? (
        <>
          <p>
            Only select contacts tied to the request. Leave out applicants,
            official support, quoted warnings and signatures. Confirm each type
            and role. Choose UPI only for a payment address.
          </p>
          {rows.map((c, i) => (
            <fieldset key={i}>
              <legend>Contact {i + 1}</legend>
              <label>
                <input
                  type="checkbox"
                  checked={c.selected}
                  onChange={(e) => update(i, { selected: e.target.checked })}
                />{" "}
                Include contact {i + 1}
              </label>
              <ContactInput
                c={c}
                update={(v) =>
                  update(i, { ...v, role: v.type === c.type ? c.role : "" })
                }
              />
              {c.selected && (
                <>
                  <label>
                    Role of contact {i + 1}
                    <select
                      value={c.role}
                      onChange={(e) => update(i, { role: e.target.value })}
                    >
                      <option value="">Confirm role</option>
                      {roles
                        .filter((r) =>
                          c.type === "upi"
                            ? r === roles[1]
                            : c.type === "host"
                              ? r === roles[2]
                              : r !== roles[2],
                        )
                        .map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                    </select>
                  </label>
                  <small>{bad(c)}</small>
                </>
              )}
              <button onClick={() => set(rows.filter((_, j) => j !== i))}>
                Remove contact {i + 1}
              </button>
            </fieldset>
          ))}
          <button onClick={() => set([...rows, empty()])}>Add contact</button>
          <label>
            Company claimed (optional, leave blank if unknown)
            <input
              list="aj-employers"
              maxLength={120}
              value={company}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <datalist id="aj-employers">
            {directory.records.map((r) => (
              <option key={r.id} value={r.name} />
            ))}
          </datalist>
          <label>
            What happened?
            <select value={category} onChange={(e) => choose(e.target.value)}>
              <option value="">Select a category</option>
              {Object.entries(categories).map(([v, s]) => (
                <option key={v} value={v}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <div className="aj-grid">
            <label>
              Where it happened
              <select value={channel} onChange={(e) => where(e.target.value)}>
                {channels.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Incident date (optional)
              <input
                type="date"
                value={date}
                max={localDate()}
                onChange={(e) => when(e.target.value)}
              />
            </label>
          </div>
          <p>{warning}</p>
          <label>
            Description · facts only (required for Other)
            <textarea
              maxLength={1000}
              value={description}
              onChange={(e) => describe(e.target.value)}
            />
          </label>
          <label>
            Redacted excerpt (optional)
            <textarea
              maxLength={1000}
              value={excerpt}
              onChange={(e) => quote(e.target.value)}
            />
          </label>
          <p>
            Optional · up to two flattened PNG screenshots, 3 MiB each. Original
            files stay here.
          </p>
          {p &&
            (!p.uploads ? (
              <p>Screenshot storage unavailable. Send text only.</p>
            ) : (
              images.length < 2 && (
                <Evidence editing={edit} add={(s) => attach([...images, s])} />
              )
            ))}
        </>
      ) : (
        <>
          {data.contacts.map((c) => (
            <p key={c.type + c.value}>
              {labels[c.type]} · {c.value} · {c.role}
            </p>
          ))}
          <p>
            Claimed company · {company || "Unknown"}
            <br />
            {categories[category as keyof typeof categories]} · {channel} ·{" "}
            {date || "No date"}
          </p>
          <p>Description · {description || "None"}</p>
          <p>Excerpt · {excerpt || "None"}</p>
          <p>
            {images.length} sanitised screenshots. Also sent to AuthenticateJobs
            over this connection are your local UTC offset ({-offset} minutes),
            confirmation, a random request key and a private receipt secret.
            Only a digest of the secret is stored.
          </p>
        </>
      )}
      {images.map((s, i) => (
        <div key={i}>
          <img
            alt={"Final screenshot " + (i + 1)}
            src={"data:image/png;base64," + s}
          />
          {!preview && (
            <button onClick={() => attach(images.filter((_, j) => j !== i))}>
              Remove screenshot {i + 1}
            </button>
          )}
        </div>
      ))}
      {preview ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => confirm(e.target.checked)}
            />{" "}
            I report in good faith, have removed private information and agree
            to share and retain the material shown above.
          </label>
          <div className="aj-row">
            <button
              disabled={busy}
              onClick={() => {
                show(false);
                confirm(false);
                rekey(randomToken());
                fail("");
              }}
            >
              Edit report
            </button>
            <button
              className="primary"
              disabled={busy || !confirmed}
              onClick={send}
            >
              {busy ? "Sending…" : "Submit report"}
            </button>
          </div>
        </>
      ) : (
        <button
          disabled={!p || editing}
          className="primary"
          onClick={() => {
            fail(problem);
            if (!problem) show(true);
          }}
        >
          Review submission
        </button>
      )}
      <p role="alert">{error}</p>
    </>
  );
}
