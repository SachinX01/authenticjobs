import { useState, type ReactNode } from "react";
import { similar } from "../services/directory";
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
  type Details,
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
import { noSituation, rankActions, userStages, type Situation, type UserStage } from "../domain/actions";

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
          {c.id === "contact" && c.advertised.includes(",") ? (
            <ul className="contact-list">
              {c.advertised.split(/,\s*/).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className={c.id === "contact" ? "nowrap-token" : undefined}>
              {c.advertised}
            </p>
          )}
        </div>
        <div>
          <small>Sourced</small>
          <p className={c.id === "contact" ? "nowrap-token" : undefined}>
            {c.sourced}
          </p>
        </div>
      </div>
      <small>{c.note}</small>
    </article>
  );
}

// Hide internal value prefixes (registered:, candidate:, site:) from cards.
const shown = (values: string[]) => values.filter((v) => !/^[a-z]+:/.test(v));

// Cited rule-based summary (Phase 16). Numbers point to the evidence list.
function Summary({ r }: { r: DeepScanReport }) {
  const cited = [...new Set(r.summary.sentences.flatMap((s) => s.cites))];
  const obs = cited.map((id) => r.observations.find((o) => o.id === id)!).filter(Boolean);
  return (
    <section className="summary" aria-label="Summary">
      <h3>Summary</h3>
      {r.summary.sentences.map((s) => (
        <p key={s.kind + s.text} className={"sum-" + s.kind}>
          {s.text}
          {s.cites.map((c) => (
            <sup key={c}>
              <a href={"#cite-" + anchor({ id: c } as Observation)}>[{cited.indexOf(c) + 1}]</a>
            </sup>
          ))}
        </p>
      ))}
      {!!obs.length && (
        <ol className="cites">
          {obs.map((o) => (
            <li key={o.id} id={"cite-" + anchor(o)}>
              <small>
                {o.claim} · {o.sourceType}
                {o.date && " · " + o.date.slice(0, 10)}
                {o.origin === "simulated" && " · simulated"}
              </small>
              <Sources sources={o.sources} origin={o.origin} />
            </li>
          ))}
        </ol>
      )}
      <small>Rule-based summary from the observations below. No AI was used.</small>
    </section>
  );
}

// Employer facts (Phase 12): fee policy, offer validation, domain age,
// similar names and the nature of any fraud alerts.
function Facts({ r }: { r: DeepScanReport }) {
  const f = r.facts;
  if (!f.feePolicy && !f.offerValidation && !f.registered && !f.candidates.length && !f.alert) return null;
  return (
    <article className="facts">
      <h3>Official channels</h3>
      <dl>
        {!!f.candidates.length && (
          <div>
            <dt>Similar names</dt>
            <dd>
              Several organisations use this name: {f.candidates.join(", ")}. Confirm which one contacted you before
              relying on any result.
            </dd>
          </div>
        )}
        <div>
          <dt>Fee policy</dt>
          <dd>{f.feePolicy ? f.feePolicy.text + " (" + f.feePolicy.source + ")" : "Unknown. No published policy found."}</dd>
        </div>
        <div>
          <dt>Offer validation</dt>
          <dd>{f.offerValidation ?? "Unknown. Ask the employer’s HR team through its official website."}</dd>
        </div>
        {f.alert && (
          <div>
            <dt>Fraud alerts</dt>
            <dd>
              {f.alert === "notice"
                ? "Verified notice from the employer or a government site."
                : "Public allegations only. These are unverified reports, not notices from the employer."}
            </dd>
          </div>
        )}
        {f.registered && (
          <div>
            <dt>Domain registered</dt>
            <dd>
              {f.registered} (RDAP registry record). Domain age is context only and does not show that a recruiter
              works there.
            </dd>
          </div>
        )}
      </dl>
    </article>
  );
}

const matchText = {
  exact: "Exact match",
  partial: "Partial match",
  expired: "Closed or old",
  conflicting: "Different city",
} as const;
// Vacancy listings grouped by underlying vacancy (Phase 13).
function Listings({ r, item }: { r: DeepScanReport; item: ResearchItem }) {
  return (
    <article className="item listings">
      <h3>
        {item.label} {item.origin === "simulated" && <Simulated />}
      </h3>
      <Status status={item.status} />
      {item.summary && <p>{item.summary}</p>}
      {item.groups.map((g, i) => (
        <section key={i} className="listing">
          <p>
            <ToneTag tone={g.match === "exact" || g.match === "partial" ? "good" : "warn"}>{matchText[g.match]}</ToneTag>{" "}
            <strong>{g.title}</strong>
            {g.city && " · " + g.city}
          </p>
          <small>
            Matching fields: {g.matched.join(", ")}
            {g.differences.length ? " · " + g.differences.join(" ") : ""}
          </small>
          <ul className="sources">
            {g.copies.map((c) => (
              <li key={c.url}>
                {item.origin === "live" && linkable(c.url) ? (
                  <a href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.platform} ↗
                  </a>
                ) : (
                  <span>{c.platform}</span>
                )}{" "}
                <small>
                  {c.official ? "Employer’s own site" : "Job-board copy · publisher not confirmed"}
                  {c.publishedAt && " · " + c.publishedAt.slice(0, 16)}
                </small>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!!item.boards.length && (
        <p>
          <small>
            Platforms checked:{" "}
            {item.boards.map((b) => b.platform + (b.found ? " (found)" : "")).join(", ")}
          </small>
        </p>
      )}
      {item.scope && <small className="scope">{item.scope}</small>}
      <small>
        Vacancy · {r.details.role || "role not stated"}
        {r.details.vacancyId && " · ID " + r.details.vacancyId}. A missing listing leaves the vacancy unconfirmed.
        Copies on job boards do not show who posted them.
      </small>
    </article>
  );
}

const verdictText = {
  official: "Matches published domain",
  "look-alike": "Look-alike domain",
  "personal mailbox": "Personal mailbox",
  "different domain": "Different domain",
  unknown: "Not compared",
} as const;
// Contact comparison (Phase 14). Values are masked.
const posterStatus = {
  listed: "Profile lists this company",
  different: "Profile lists a different company",
  unreadable: "Could not read profile",
};
function PostedBy({ r }: { r: DeepScanReport }) {
  const p = r.research.poster;
  if (!p) return null;
  return (
    <section className="summary" aria-label="Posted by">
      <h2>Posted by</h2>
      {p.name && <p><strong>{p.name}</strong></p>}
      {p.title && <p>{p.title}{p.employer && " at " + p.employer}</p>}
      <p><strong>{posterStatus[p.status]}</strong></p>
      <Sources sources={[{ title: "Open profile", url: p.url, publisher: "LinkedIn", checkedAt: "" }]} />
      <small>
        Job titles on LinkedIn are self-reported and may be out of date. This does
        not prove the person or the job is genuine.
      </small>
    </section>
  );
}

function RelatedPosts({ r }: { r: DeepScanReport }) {
  if (r.research.mode !== "live") return null;
  const posts = r.research.posts;
  const groups = [
    ["company", "Hiring posts naming this company, last 6 months"],
    ["recruiter", "Posts naming this recruiter and company"],
  ] as const;
  return (
    <section>
      <h3>Related public posts</h3>
      <small>
        These posts do not verify this job or the people who wrote them. Scammers
        can post too.
      </small>
      {!posts ? (
        <p>Posts were not searched in this lookup.</p>
      ) : !posts.length ? (
        <p>None from the last 6 months found in search results.</p>
      ) : (
        groups.map(([by, title]) => {
          const list = posts.filter((p) => p.by === by);
          return list.length ? (
            <article key={by} className="item">
              <h4>{title}</h4>
              <Sources
                sources={list.map((p) => ({
                  ...p,
                  title: p.title + (p.publishedAt ? " (" + new Date(p.publishedAt).toLocaleDateString("en-IN") + ")" : " (date not shown)"),
                }))}
              />
            </article>
          ) : null;
        })
      )}
    </section>
  );
}

function Contacts({ r }: { r: DeepScanReport }) {
  const c = r.contacts;
  return (
    <article className="contacts">
      <h3>Contact check</h3>
      <p>
        <small>
          Published hiring domain:{" "}
          {c.official.domains.length
            ? c.official.domains.map((d) => "@" + d).join(", ") + " · " + c.official.source
            : "unknown"}
          {c.official.source === "simulated" && " (simulated, not used for findings)"}
        </small>
      </p>
      {c.emails.map((e) => (
        <p key={e.masked}>
          <ToneTag tone={e.verdict === "official" ? "good" : e.verdict === "unknown" ? "unknown" : "bad"}>
            {verdictText[e.verdict]}
          </ToneTag>{" "}
          {e.masked} · <small>{e.explanation}</small>
        </p>
      ))}
      {c.phones.map((p) => (
        <p key={p.masked}>
          <ToneTag tone="unknown">{p.kind}</ToneTag> {p.masked} · <small>{p.note}</small>
        </p>
      ))}
      {c.messagingOnly && (
        <p>
          <ToneTag tone="warn">Messaging only</ToneTag>{" "}
          <small>The only contact route offered is a messaging app.</small>
        </p>
      )}
      {!c.emails.length && !c.phones.length && !c.messagingOnly && <p>No contact details found in the submission.</p>}
      <p>
        <small>
          Official application route:{" "}
          {c.official.route ? (
            c.official.route.url.startsWith("https://") && r.employer ? (
              <Official href={c.official.route.url}>{c.official.route.label}</Official>
            ) : (
              c.official.route.label + " · " + host(c.official.route.url)
            )
          ) : (
            "unknown. Find the careers page through a search you start yourself."
          )}
          . A matching domain never confirms that a recruiter is authorised.
        </small>
      </p>
    </article>
  );
}

// Personalized, ranked actions (Phase 18).
function NextSteps({
  r,
  onRecovery,
  onQuick,
}: {
  r: DeepScanReport;
  onRecovery: (incidents?: number[]) => void;
  onQuick?: () => void;
}) {
  const [s, set] = useState<Situation>(noSituation);
  const actions = rankActions(r, s);
  const flag = (key: Exclude<keyof Situation, "stage">, label: string) => (
    <label>
      <input type="checkbox" checked={s[key]} onChange={(e) => set({ ...s, [key]: e.target.checked })} /> {label}
    </label>
  );
  return (
    <section className="nextsteps" aria-labelledby="nextsteps">
      <h3 id="nextsteps">Your next steps</h3>
      <fieldset>
        <legend>Your situation (optional, stays on this page)</legend>
        <label>
          Hiring stage
          <select value={s.stage} onChange={(e) => set({ ...s, stage: e.target.value as UserStage })}>
            {userStages.map((x) => (
              <option key={x} value={x}>
                {x[0].toUpperCase() + x.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <div className="flags">
          {flag("paid", "I already paid")}
          {flag("documents", "I shared documents")}
          {flag("link", "I clicked a link")}
          {flag("credentials", "I shared a password or OTP")}
          {flag("receivedMoney", "They sent me money to return")}
        </div>
      </fieldset>
      <ol className="ranked" aria-live="polite">
        {actions.map((a) => (
          <li key={a.id} className={"act-" + a.kind}>
            <strong>{a.title}</strong>
            <p>{a.detail}</p>
            {a.target === "recovery" && (
              <button className="primary" onClick={() => onRecovery(a.incidents)}>
                Open recovery plan
              </button>
            )}
            {a.target === "quick" && onQuick && <button onClick={onQuick}>Open Before You Pay / Share</button>}
            {a.target === "careers" && r.employer && (
              <Official href={r.employer.careersUrl}>{r.employer.name} careers</Official>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Report({
  report: r,
  onRetry,
  onCancel,
  onPreview,
  onRecovery,
  onQuick,
  actions,
}: {
  report: DeepScanReport;
  onRetry?: () => void;
  onCancel?: () => void;
  onPreview?: () => void;
  onRecovery: (incidents?: number[]) => void;
  onQuick?: () => void;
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
        <small>
          DEEP SCAN · RULES {r.scan.rulesVersion} · POLICY {r.policyVersion}
        </small>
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
          {r.evidence.label}{" "}
          <small>
            Rates the sources about the employer and vacancy. It is separate
            from the concern level.
          </small>
        </p>
        <ul className="reasons">
          {r.evidence.reasons.map((x) => (
            <li key={x}>
              <small>{x}</small>
            </li>
          ))}
        </ul>
        <details className="dims">
          <summary>How evidence quality was assessed</summary>
          <dl>
            {r.evidence.dimensions.map((d) => (
              <div key={d.name}>
                <dt>
                  {d.ok ? "✓" : "–"} {d.name}
                </dt>
                <dd>{d.text}</dd>
              </div>
            ))}
          </dl>
        </details>
        <p className="next">
          <strong>Next action · </strong>
          {r.nextAction}
        </p>
        <button className="help" onClick={() => onRecovery()}>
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

      <PostedBy r={r} />
      <Card
        title="Research summary"
        subtitle="Five questions, supporting evidence, conflicts and unknowns"
      >
        <Summary r={r} />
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
        <Facts r={r} />
        <div className="grid">
          {employerItems.map((i) => (
            <article key={i.id} className="item">
              <h3>
                {i.label} {i.origin === "simulated" && <Simulated />}
              </h3>
              <Status status={i.status} />
              {i.summary && <p>{i.summary}</p>}
              {!!shown(i.values).length && <p>{shown(i.values).join(", ")}</p>}
              <Sources sources={i.sources} origin={i.origin} />
              {i.scope && <small className="scope">{i.scope}</small>}
            </article>
          ))}
        </div>
        <Listings r={r} item={listing} />
        <RelatedPosts r={r} />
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
        <Contacts r={r} />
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

      <Card title="Actions" subtitle="Ranked next steps, prevention, safer routes and recovery">
        <NextSteps r={r} onRecovery={onRecovery} onQuick={onQuick} />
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

// Editable job details used for comparisons and research (Phase 15).
export function DetailsForm({
  details,
  change,
}: {
  details: Details;
  change: (d: Partial<Details>) => void;
}) {
  const text = (key: "role" | "city" | "locality" | "experience" | "vacancyId", label: string) => (
    <label>
      {label}
      <input value={details[key]} maxLength={80} onChange={(e) => change({ [key]: e.target.value })} />
    </label>
  );
  return (
    <details className="jobdetails" open>
      <summary>Job details (detected, editable)</summary>
      <small>Used only for comparisons. Leave a field empty if the posting does not state it.</small>
      <div className="grid">
        {text("role", "Role")}
        {text("vacancyId", "Vacancy ID")}
        {text("city", "City")}
        {text("locality", "Locality")}
        {text("experience", "Experience")}
        <label>
          Work mode
          <select
            value={details.workMode}
            onChange={(e) => change({ workMode: e.target.value as Details["workMode"] })}
          >
            <option value="">Not stated</option>
            <option>On-site</option>
            <option>Hybrid</option>
            <option>Remote</option>
          </select>
        </label>
      </div>
      <label>
        <input
          type="checkbox"
          checked={details.clientSite}
          onChange={(e) => change({ clientSite: e.target.checked })}
        />{" "}
        Work is at a client site
      </label>
      <p>
        <small>
          Pay · {details.salary || "Undisclosed"}
          {details.relocation && " · " + details.relocation}
        </small>
      </p>
    </details>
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
  // Similar names in the curated directory need confirmation first.
  const [other, setOther] = useState("");
  const matches = similar(fields.employer);
  const ambiguous = matches.length > 0 && other !== fields.employer;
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
        value={fields[key] ?? ""}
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
      {ambiguous && (
        <fieldset className="choose">
          <legend>Which employer do you mean?</legend>
          <small>Several directory employers match “{fields.employer}”.</small>
          {matches.map((e) => (
            <label key={e.id}>
              <input
                type="radio"
                name="employer-choice"
                onChange={() => change({ ...fields, employer: e.name })}
              />{" "}
              {e.name}
            </label>
          ))}
          <label>
            <input
              type="radio"
              name="employer-choice"
              onChange={() => setOther(fields.employer)}
            />{" "}
            A different company named “{fields.employer}”
          </label>
        </fieldset>
      )}
      {input("role", "Role", "Optional · helps match the vacancy")}
      {input("city", "City", "Optional")}
      {input("vacancyId", "Vacancy ID", "Optional, from the listing")}
      {input("recruiter", "Recruiter name", "Optional. Full name, used to find their hiring posts. Clear it to not send it.")}
      {fields.posterProfile !== undefined &&
        input("posterProfile", "Poster's LinkedIn profile name", "Optional. Used to read their job title and employer. Clear it to not send it.")}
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
        <button className="primary" disabled={!checked.ok || ambiguous} onClick={send}>
          Send and run Deep Scan
        </button>
        <button onClick={skip}>Continue without public research</button>
        <button onClick={decline}>Don’t send · back to review</button>
      </div>
    </section>
  );
}
