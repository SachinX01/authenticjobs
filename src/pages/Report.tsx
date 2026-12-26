import type { ReactNode } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CircleDashed,
  CloudOff,
  Clock,
  MinusCircle,
  Loader2,
  LifeBuoy,
  RotateCw,
  FlaskConical,
} from "lucide-react";
import { Official } from "../components/Official";
import {
  statusText,
  type Comparison,
  type DeepScanReport,
  type Observation,
  type ResearchItem,
  type Tone,
} from "../domain/report";
import type { ResearchSource } from "../domain/research";
import {
  destinations,
  payload,
  reasonText,
  retryable,
  type ResearchFields,
} from "../services/research";
import { en } from "../i18n/en";

const icons = {
  matched: CheckCircle2,
  conflicting: AlertTriangle,
  "no match": XCircle,
  unavailable: CloudOff,
  expired: Clock,
  "not checked": CircleDashed,
  "not applicable": MinusCircle,
  pending: Loader2,
} as const;

function Status({ status }: { status: ResearchItem["status"] }) {
  const Icon = icons[status];
  return (
    <span className={"status s-" + status.replace(" ", "-")}>
      <Icon size={17} aria-hidden="true" />
      {statusText(status)}
    </span>
  );
}
const toneText: Record<Tone, string> = {
  good: "Supported",
  warn: "Check",
  bad: "Concern",
  unknown: "Unknown",
};
function ToneTag({ tone, children }: { tone: Tone; children?: ReactNode }) {
  return <span className={"tone t-" + tone}>{children ?? toneText[tone]}</span>;
}
function Simulated() {
  return (
    <span className="badge">
      <FlaskConical size={14} aria-hidden="true" />
      Simulated
    </span>
  );
}
function host(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
function linkable(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password && !u.port;
  } catch {
    return false;
  }
}
// Live research links were filtered by the server allowlist. Simulated
// fixtures use reserved domains and are shown as text only.
function Sources({ sources, origin }: { sources: ResearchSource[]; origin?: string }) {
  if (!sources.length) return null;
  return (
    <ul className="sources">
      {sources.map((s) => {
        const h = host(s.url);
        const ok = origin === "live" && linkable(s.url);
        return (
          <li key={s.url}>
            {ok ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.title || h} ↗
              </a>
            ) : (
              <span>{s.title || h}</span>
            )}{" "}
            <small>
              {s.publisher || h} · {h}
              {s.checkedAt && " · checked " + s.checkedAt.slice(0, 10)}
            </small>
          </li>
        );
      })}
    </ul>
  );
}
function Card({
  title,
  subtitle,
  children,
  open = true,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="card" open={open}>
      <summary>
        <h2>{title}</h2>
        <small>{subtitle}</small>
      </summary>
      {children}
    </details>
  );
}
function ObservationItem({ o }: { o: Observation }) {
  return (
    <li id={anchor(o)}>
      <strong>{o.claim}</strong>
      {o.origin === "simulated" && <Simulated />}
      <small>
        {o.status} · {o.sourceType}
        {o.date && " · " + o.date.slice(0, 10)}
      </small>
      {o.excerpt && (
        <p>
          <mark>{o.excerpt}</mark>
        </p>
      )}
      <Sources sources={o.sources} origin={o.origin} />
      {o.limitation && <small>{o.limitation}</small>}
      {o.nextAction && <p className="act">{o.nextAction}</p>}
      {o.policyUrl && <Official href={o.policyUrl}>Official policy</Official>}
    </li>
  );
}
const anchor = (o: Observation) => "obs-" + o.id.replace(/[^\w-]/g, "_");
// Short references to observations that are shown in full under Findings.
function Brief({ items, empty }: { items: Observation[]; empty: string }) {
  return items.length ? (
    <ul className="plain">
      {items.map((o) => (
        <li key={o.id}>
          <a href={"#" + anchor(o)}>{o.claim}</a>
          {o.origin === "simulated" && <Simulated />}
        </li>
      ))}
    </ul>
  ) : (
    <p>{empty}</p>
  );
}
function List({ items, empty }: { items: Observation[]; empty: string }) {
  return items.length ? (
    <ul className="obs">
      {items.map((o) => (
        <ObservationItem key={o.id} o={o} />
      ))}
    </ul>
  ) : (
    <p>{empty}</p>
  );
}
function ComparisonCard({ c }: { c: Comparison }) {
  return (
    <article className="compare">
      <h3>
        {c.label} <ToneTag tone={c.tone}>{c.result}</ToneTag>
        {c.simulated && <Simulated />}
      </h3>
      <div className="pair">
        <div>
          <small>Advertised</small>
          <p>{c.advertised}</p>
        </div>
        <div>
          <small>Sourced</small>
          <p>{c.sourced}</p>
        </div>
      </div>
      <small>{c.note}</small>
    </article>
  );
}

export function Report({
  report: r,
  onRetry,
  onCancel,
  onPreview,
  onRecovery,
  actions,
}: {
  report: DeepScanReport;
  onRetry?: () => void;
  onCancel?: () => void;
  onPreview?: () => void;
  onRecovery: () => void;
  actions: ReactNode;
}) {
  const research = r.research;
  const supporting = r.observations.filter((o) => o.kind === "support");
  const conflicts = r.observations.filter((o) => o.kind === "conflict");
  const unknowns = r.observations.filter((o) => o.kind === "unknown");
  const employerItems = research.items.filter((i) => i.id !== "listings");
  const listing = research.items.find((i) => i.id === "listings")!;
  return (
    <div className="report">
      <section className="decision" aria-labelledby="concern">
        <small>DEEP SCAN · RULES {r.scan.rulesVersion}</small>
        <div role="status">
          <h1 id="concern">{r.concern}</h1>
        </div>
        {r.scan.extractedSummary.Hostname && (
          <strong>Hostname · {r.scan.extractedSummary.Hostname}</strong>
        )}
        <p>
          <strong>Strongest reason · </strong>
          {r.strongest}
        </p>
        <div className="coverage">
          <progress
            max={r.coverage.applicable}
            value={r.coverage.completed}
            aria-label="Completed applicable checks"
          />
          <p>
            {r.coverage.completed} of {r.coverage.applicable} applicable checks
            completed
          </p>
        </div>
        <p>
          <strong>Evidence quality · </strong>
          {r.evidence.label}
        </p>
        <ul className="reasons">
          {r.evidence.reasons.map((x) => (
            <li key={x}>
              <small>{x}</small>
            </li>
          ))}
        </ul>
        <p className="next">
          <strong>Next action · </strong>
          {r.nextAction}
        </p>
        <button className="help" onClick={onRecovery}>
          <LifeBuoy size={18} aria-hidden="true" />
          Already applied? Get recovery help
        </button>
        {research.state === "pending" ? (
          <div className="research pending" role="status">
            <p>
              <Loader2 size={17} aria-hidden="true" /> Public research in
              progress. Local results are shown below.
            </p>
            {onCancel && <button onClick={onCancel}>Cancel research</button>}
          </div>
        ) : (
          r.incomplete && (
            <div className="research incomplete" role="status">
              <strong>Deep Scan incomplete</strong>
              <p>
                {research.reason ? reasonText[research.reason] : ""} Missing
                checks are not counted as verification.
              </p>
              {!!research.missing.length && (
                <small>Missing: {research.missing.join(", ")}</small>
              )}
              {research.reason && retryable(research.reason) && onRetry && (
                <button onClick={onRetry}>
                  <RotateCw size={16} aria-hidden="true" />
                  Retry research
                </button>
              )}
              {research.reason === "declined" && onPreview && (
                <button onClick={onPreview}>Preview research fields</button>
              )}
            </div>
          )
        )}
        {research.mode === "simulated" && (
          <p className="simnote">
            <Simulated /> Research results come from fictional fixtures. They
            are not live findings and are not counted as completed checks.
          </p>
        )}
        {r.scan.limitations.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>

      {!!r.urgent.length && (
        <section className="urgent" aria-labelledby="urgent">
          <h2 id="urgent">Urgent warnings</h2>
          <List items={r.urgent} empty="" />
        </section>
      )}

      <Card
        title="Research summary"
        subtitle="Five questions, supporting evidence, conflicts and unknowns"
      >
        <dl className="questions">
          {r.questions.map((q) => (
            <div key={q.question}>
              <dt>{q.question}</dt>
              <dd>
                <ToneTag tone={q.tone} /> {q.answer}
              </dd>
            </div>
          ))}
        </dl>
        <h3>Supporting evidence</h3>
        <Brief items={supporting} empty="No supporting evidence yet." />
        <h3>Conflicts</h3>
        <Brief
          items={conflicts}
          empty="No conflicting sources found in completed checks."
        />
        <h3>Unknown</h3>
        <Brief items={unknowns} empty="No open questions from research." />
      </Card>

      <Card
        title="Employer and vacancy"
        subtitle="Official website, careers page, profiles, alerts and listings"
      >
        {r.employer && (
          <article>
            <h3>{r.employer.name} · curated directory</h3>
            <small>Reviewed {r.employer.lastReviewedAt}</small>
            <p>
              {r.employer.recruitmentPolicy} {r.employer.notes}
            </p>
            <Official href={r.employer.careersUrl}>Official careers</Official>
            {" · "}
            <Official href={r.employer.sourceUrls[0]}>
              Recruitment guidance
            </Official>
          </article>
        )}
        <div className="grid">
          {employerItems.map((i) => (
            <article key={i.id} className="item">
              <h3>
                {i.label} {i.origin === "simulated" && <Simulated />}
              </h3>
              <Status status={i.status} />
              {i.summary && <p>{i.summary}</p>}
              {!!i.values.length && <p>{i.values.join(", ")}</p>}
              <Sources sources={i.sources} origin={i.origin} />
            </article>
          ))}
        </div>
        <article className="item">
          <h3>
            {listing.label} {listing.origin === "simulated" && <Simulated />}
          </h3>
          <Status status={listing.status} />
          {listing.summary && <p>{listing.summary}</p>}
          <Sources sources={listing.sources} origin={listing.origin} />
          <small>
            Vacancy · {r.details.role || "role not stated"}
            {r.details.vacancyId && " · ID " + r.details.vacancyId}. A missing
            listing leaves the vacancy unconfirmed.
          </small>
        </article>
      </Card>

      <Card
        title="Comparisons"
        subtitle="Advertised details against sourced information"
      >
        <div className="grid">
          {r.comparisons.map((c) => (
            <ComparisonCard key={c.id} c={c} />
          ))}
        </div>
      </Card>

      <Card
        title="Findings"
        subtitle="Severity groups, conflicting evidence and all observations"
      >
        {(["critical", "high", "moderate", "low"] as const).map(
          (s) =>
            !!r.groups[s].length && (
              <section key={s} className={"group g-" + s}>
                <h3>{s[0].toUpperCase() + s.slice(1)} severity</h3>
                <List items={r.groups[s]} empty="" />
              </section>
            ),
        )}
        {!Object.values(r.groups).some((g) => g.length) && (
          <p>No warning patterns found in the submitted text.</p>
        )}
        <h3>Supporting indicators</h3>
        <List items={supporting} empty="None yet." />
        <h3>Conflicting evidence</h3>
        <List items={conflicts} empty="None found." />
        <details>
          <summary>All observations ({r.observations.length})</summary>
          <List items={r.observations} empty="None." />
        </details>
        <details>
          <summary>Check details</summary>
          {r.checks.map((c) => (
            <div className="row" key={c.label}>
              {c.label}
              <b>{c.status}</b>
            </div>
          ))}
        </details>
      </Card>

      <Card title="Actions" subtitle="Prevention, safer routes and recovery">
        <h3>Before you reply</h3>
        <ul className="plain">
          <li>
            Apply through the employer’s official careers page or a job board
            account you opened yourself, not through links in messages.
          </li>
          <li>Never share an OTP, PIN, password or CVV, even with an employer.</li>
          <li>
            Check any fee against the employer’s published recruitment policy
            before paying.
          </li>
          <li>
            Share identity and bank documents only after a written offer,
            through an official HR portal.
          </li>
          <li>
            Confirm a personal email or messaging-only contact through an
            official channel.
          </li>
        </ul>
        <h3>Safer routes</h3>
        <p>
          {r.employer ? (
            <Official href={r.employer.careersUrl}>
              {r.employer.name} careers
            </Official>
          ) : (
            "Find the employer’s careers page through a search you start yourself."
          )}
          {" · "}
          <Official href="https://www.ncs.gov.in/">National Career Service</Official>
        </p>
        {actions}
        <p>
          <small>{en.disclaimer}</small>
        </p>
      </Card>
    </div>
  );
}

export function Consent({
  fields,
  change,
  send,
  skip,
  decline,
}: {
  fields: ResearchFields;
  change: (f: ResearchFields) => void;
  send: () => void;
  skip: () => void;
  decline: () => void;
}) {
  const checked = payload(fields, crypto.randomUUID());
  const preview = checked.ok
    ? Object.fromEntries(
        Object.entries(checked.value).filter(([k]) => k !== "requestId"),
      )
    : undefined;
  const input = (key: keyof ResearchFields, label: string, hint: string) => (
    <label>
      {label}
      <small>{hint}</small>
      <input
        value={fields[key]}
        maxLength={key === "vacancyId" ? 30 : 80}
        onChange={(e) => change({ ...fields, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <section className="consent" aria-labelledby="consent">
      <h1 id="consent">Confirm public research</h1>
      <p>
        Deep Scan can look up public facts about the employer and vacancy. Only
        the fields below are sent. Edit or clear them first.
      </p>
      {input("employer", "Public employer name", "Required")}
      {!fields.employer.trim() && (
        <p role="alert">Enter the public employer name to research it.</p>
      )}
      {input("role", "Role", "Optional · helps match the vacancy")}
      {input("city", "City", "Optional")}
      {input("vacancyId", "Vacancy ID", "Optional · from the listing")}
      {!checked.ok && fields.employer.trim() && (
        <p role="alert">{checked.error} Remove private details.</p>
      )}
      <article>
        <h2>Sent to</h2>
        <ul className="plain">
          {destinations.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <h2>Exactly this request</h2>
        <pre aria-label="Request preview">
          {preview ? JSON.stringify(preview, null, 2) : "Nothing will be sent."}
        </pre>
        <small>
          Never sent: your message, files, links, email addresses, phone
          numbers, payment identifiers or saved jobs.
        </small>
      </article>
      <label>
        <input type="checkbox" checked={false} disabled readOnly /> Also
        allow an AI summary of the public evidence
        <small>
          Separate choice. Not available in this build. The report uses a
          rule-based summary.
        </small>
      </label>
      <div className="shortcuts">
        <button className="primary" disabled={!checked.ok} onClick={send}>
          Send and run Deep Scan
        </button>
        <button onClick={skip}>Continue without public research</button>
        <button onClick={decline}>Don’t send · back to review</button>
      </div>
    </section>
  );
}
