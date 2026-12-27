import { posterEvidence, recruitingWords, type Author } from "../domain/poster";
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
  Ban,
  CircleCheck,
  CircleHelp,
  OctagonAlert,
  Search,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Official, portal } from "../components/Official";
import { VerdictCard } from "../components/VerdictCard";
import { CommunityCard } from "../components/CommunityCard";
import { benchmarkSource } from "../domain/salary";
import { indianBoard } from "../domain/listings";
import { host as scanHost } from "../domain/scan";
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
      {c.benchmark && <a href={benchmarkSource} target="_blank" rel="noopener noreferrer">foundit Insights Tracker · October 2025 ↗</a>}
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
// An outdated profile must not be shown as the person's current job, so only
// a listing that names this company is displayed.
function PostedBy({ r, author }: { r: DeepScanReport; author?: Author }) {
  const p = r.research.poster;
  const company = r.scan.extractedSummary.Company?.[0] ?? "";
  const evidence = author ? posterEvidence(author, company) : { posts: 0, title: "" };
  if (!p && !evidence.posts) return null;
  const name = p?.name || author?.name || "Name not available";
  const listed = p?.status === "listed";
  const job = evidence.title
    ? evidence.title + " at " + company
    : listed
      ? p.title + (p.employer && " at " + p.employer)
      : "";
  const url = p?.url ?? (author ? "https://in.linkedin.com/in/" + encodeURIComponent(author.profile) : "");
  return (
    <section className="poster" aria-label="Posted by">
      <span className="avatar" aria-hidden="true">
        {name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
      </span>
      <div>
        <small>Posted by</small>
        <h2>{name}</h2>
        {job && <p>{job}</p>}
        <p className="tags">
          {(p?.recruits || recruitingWords.test(job)) && <ToneTag tone="good">Works in HR or recruiting</ToneTag>}{" "}
          {listed ? (
            <ToneTag tone="good">Profile lists this company</ToneTag>
          ) : evidence.posts ? (
            <ToneTag tone="good">Recent posts recruit for this company</ToneTag>
          ) : (
            <ToneTag tone="unknown">Could not confirm they work here</ToneTag>
          )}
        </p>
        {linkable(url) && (
          <a href={url} target="_blank" rel="noopener noreferrer">View LinkedIn profile</a>
        )}
        <small>From their public profile and posts. Self-reported, not verified.</small>
      </div>
    </section>
  );
}

// A position on three steps, taken from the verdict. There is no made-up number.
function Meter({ tone }: { tone: "good" | "warn" | "bad" | "unknown" }) {
  const steps = [["good", "Low risk"], ["warn", "Careful"], ["bad", "High risk"]] as const;
  return (
    <div className="meter" role="img" aria-label={"Risk meter: " + (steps.find((s) => s[0] === tone)?.[1] ?? "not enough information")}>
      {steps.map(([key, label]) => (
        <span key={key} className={"m-" + key + (key === tone ? " on" : "")}>{label}</span>
      ))}
    </div>
  );
}

function Ratings({ r }: { r: DeepScanReport }) {
  const list = r.research.ratings?.filter((x) => linkable(x.url));
  if (!list?.length) return null;
  return (
    <section className="ratings" aria-label="Employee ratings">
      <h2>What employees say about this company</h2>
      <div className="rating-tiles">
        {list.map((x) => (
          <a key={x.site} className="rating-tile" href={x.url} target="_blank" rel="noopener noreferrer">
            <strong>{x.rating.toFixed(1)}</strong>
            <span>
              <span className="stars" aria-hidden="true">
                ★★★★★
                <span style={{ width: (x.rating / 5) * 100 + "%" }}>★★★★★</span>
              </span>
              <span>out of 5 on {x.site}</span>
              {x.reviews && <small>{x.reviews} reviews ↗</small>}
            </span>
          </a>
        ))}
      </div>
      <small>Rates the company, not this job offer. From search results, so it may be out of date.</small>
    </section>
  );
}

// Shown when the company could not be confirmed, often a small firm or agency.
function AskYourself({ r }: { r: DeepScanReport }) {
  const site = r.research.items.find((x) => x.id === "website");
  const confirmed = r.employer || (site?.origin !== "simulated" && site?.status === "matched");
  if (confirmed && r.concern !== "Insufficient information") return null;
  return (
    <section className="never" aria-labelledby="ask">
      <h2 id="ask"><CircleHelp size={20} aria-hidden="true" /> We could not confirm much. Check these yourself</h2>
      <strong>Ask the recruiter</strong>
      <ol>
        <li>Are you the company, or an agency hiring for it? Which company will pay my salary?</li>
        <li>Do I pay anything for registration, training, uniform or a deposit?</li>
        <li>What is the office address, and can I visit before sharing documents?</li>
        <li>Can you send the offer from a company email address?</li>
      </ol>
      <strong>Then check</strong>
      <ul>
        <li>Search the company name and address on Google Maps and read the reviews.</li>
        <li>Call the company on a number you found yourself, not the one in the message.</li>
      </ul>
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

// The answer in everyday words. The concern level itself comes from decide().
const verdicts = {
  "High concern": { tone: "bad", Icon: OctagonAlert, title: "Stop. Do not pay or share anything", help: "This has serious warning signs. Verify with the company yourself before you reply." },
  Caution: { tone: "warn", Icon: TriangleAlert, title: "Be careful", help: "Something needs checking before you go ahead." },
  "No major warning signs detected": { tone: "good", Icon: ShieldCheck, title: "No red flags found", help: "Confirm the job on the company’s official website before you share any documents." },
  "Insufficient information": { tone: "unknown", Icon: CircleHelp, title: "Not enough to tell", help: "Paste the full message or job post to get a proper check." },
} as const;

// Sorts what was learned into two short lists a first-time job seeker can read.
function plainPoints(r: DeepScanReport, author?: Author) {
  const good: string[] = [];
  const check: string[] = [];
  // Simulated results are never presented as findings.
  const live = (id: string) => {
    const i = r.research.items.find((x) => x.id === id)!;
    return i.origin === "simulated" ? undefined : i.status;
  };
  const company = r.employer?.name ?? "The company";
  if (r.employer || live("website") === "matched")
    good.push(company + (r.employer ? " is in our verified employer list" : " has a website online"));
  else check.push("We could not confirm the company’s website");
  if (r.employer || live("careers") === "matched") good.push("It has an official careers page");
  const mail = r.contacts.emails.map((e) => e.verdict);
  if (mail.length && mail.every((v) => v === "official")) good.push("The email address matches the company");
  else if (mail.some((v) => v !== "official" && v !== "unknown")) check.push("The email address does not match the company");
  else if (mail.length) check.push("We could not confirm the email address");
  if (live("listings") === "matched") good.push("A similar job is listed online");
  else if (live("listings") === "no match") check.push("We could not find this job listed elsewhere");
  else check.push("We have not checked whether this job is listed elsewhere");
  const posts = author ? posterEvidence(author, r.scan.extractedSummary.Company?.[0] ?? "").posts : 0;
  if (r.research.poster?.status === "listed") good.push("The poster’s profile says they work at this company");
  else if (posts) good.push("The poster has recently hired for this company in other posts");
  else if (r.research.poster) check.push("We could not confirm the poster works at this company");
  if (live("alerts") === "matched") check.push("Some websites mention scams using this company’s name");
  return { good, check };
}

function Overview({ r, author }: { r: DeepScanReport; author?: Author }) {
  const { good, check } = plainPoints(r, author);
  const found = r.observations.filter((o) => o.kind === "concern" || o.kind === "conflict");
  return (
    <>
      {!!found.length && (
        <section className="panel-list is-bad" aria-labelledby="warnings">
          <h2 id="warnings"><TriangleAlert size={20} aria-hidden="true" /> Warning signs</h2>
          <ul>
            {found.slice(0, 4).map((o) => (
              <li key={o.id}>
                <strong>{o.claim}</strong>
                {o.excerpt && <q>{o.excerpt}</q>}
              </li>
            ))}
          </ul>
          {found.length > 4 && <small>{found.length - 4} more in full details.</small>}
        </section>
      )}
      <div className="columns">
        <section className="panel-list is-good" aria-labelledby="looksok">
          <h2 id="looksok"><CircleCheck size={20} aria-hidden="true" /> Looks OK</h2>
          {good.length ? <ul>{good.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Nothing confirmed yet.</p>}
        </section>
        <section className="panel-list is-warn" aria-labelledby="checkyourself">
          <h2 id="checkyourself"><Search size={20} aria-hidden="true" /> Check yourself</h2>
          {check.length ? <ul>{check.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Still confirm the job with the company.</p>}
        </section>
      </div>
      <section className="never" aria-labelledby="never">
        <h2 id="never"><Ban size={20} aria-hidden="true" /> Never do this</h2>
        <ul>
          <li>Pay a fee to get a job</li>
          <li>Share an OTP, PIN or password</li>
          <li>Send Aadhaar, PAN or bank details before a written offer</li>
        </ul>
      </section>
    </>
  );
}

export function Report({
  report: r,
  scanned,
  onRetry,
  onCancel,
  onPreview,
  onRecovery,
  onQuick,
  actions,
  lookup,
  author,
}: {
  report: DeepScanReport;
  onRetry?: () => void;
  scanned: string;
  onCancel?: () => void;
  onPreview?: () => void;
  onRecovery: (incidents?: number[]) => void;
  onQuick?: () => void;
  actions: ReactNode;
  lookup?: ReactNode;
  author?: Author;
}) {
  const research = r.research;
  const verdict = verdicts[r.concern];
  const supporting = r.observations.filter((o) => o.kind === "support");
  const conflicts = r.observations.filter((o) => o.kind === "conflict");
  const unknowns = r.observations.filter((o) => o.kind === "unknown");
  const employerItems = research.items.filter((i) => i.id !== "listings");
  const listing = research.items.find((i) => i.id === "listings")!;
  const platforms = [...new Set((r.scan.extractedSummary.URL ?? []).flatMap(url => {
    const board = indianBoard(scanHost(url));
    return board ? [board.platform] : [];
  }))];
  return (
    <div className="report">
      <section className={"decision v-" + verdict.tone} aria-labelledby="concern">
        <div className="banner" role="status">
          <verdict.Icon size={40} aria-hidden="true" />
          <div>
            <p className="level">{r.concern}</p>
            <h1 id="concern">{verdict.title}</h1>
            <p>{verdict.help}</p>
          </div>
        </div>
        <Meter tone={verdict.tone} />
        <Ratings r={r} />
        {r.employer && (
          <p className="cta">
            <Official href={r.employer.careersUrl}>Open the official careers page</Official>
          </p>
        )}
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
        {r.scan.limitations
          .filter((line) => line.startsWith("Content not inspected"))
          .map((line) => (
            <p key={line}>{line}</p>
          ))}
      </section>

      <Overview r={r} author={author} />
      <section className="share" aria-label="Share this result">
        <VerdictCard key={r.id} report={r} scanned={scanned} />
        <CommunityCard text={scanned} />
        {r.scan.extractedSummary.Hostname && (
          <strong>Hostname · {r.scan.extractedSummary.Hostname}</strong>
        )}
        {r.scan.context && r.scan.context.kind !== "general" && (
          <p>
            <strong>Read as · </strong>
            {r.scan.context.label}{" "}
            <small>{r.scan.context.normal}</small>
          </p>
        )}
      </section>
      <AskYourself r={r} />
      <PostedBy r={r} author={author} />

      <section className="act" aria-label="Your options">
        <div className="shortcuts">{actions}</div>
        <button className="help" onClick={() => onRecovery()}>
          <LifeBuoy size={18} aria-hidden="true" />
          Already applied? Get recovery help
        </button>
        <p>Lost money in India? Contact your bank immediately, <a href="tel:1930">call 1930</a> and report at <Official href={portal}>cybercrime.gov.in</Official>.</p>
        <small>{en.disclaimer}</small>
      </section>

      <details className="fulldetails">
        <summary>More posts and full details</summary>
        <RelatedPosts r={r} />
        {!!r.urgent.length && (
          <section className="urgent" aria-labelledby="urgent">
            <h2 id="urgent">Urgent warnings</h2>
            <List items={r.urgent} empty="" />
          </section>
        )}
        <section className="scoring">
          <p className="next">
            <strong>Next action · </strong>
            {r.nextAction}
          </p>
          <p>
            <strong>Strongest reason · </strong>
            {r.strongest}
          </p>
          {!!platforms.length && <p><strong>{platforms.join(", ")} link detected. </strong>
            Check the job ID and recruiter in the platform’s own app. A matching domain alone cannot verify the vacancy.
          </p>}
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
        {!!research.missing.length && <small>Not checked: {research.missing.join(", ")}</small>}
        {r.scan.limitations
          .filter((line) => !line.startsWith("Content not inspected"))
          .map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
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
      </Card>
      {lookup}
      </details>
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
  decline,
}: {
  fields: ResearchFields;
  change: (f: ResearchFields) => void;
  send: () => void;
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
      <div className="shortcuts">
        <button className="primary" disabled={!checked.ok || ambiguous} onClick={send}>
          Send and run Deep Scan
        </button>
        <button onClick={decline}>Don’t send · back to review</button>
      </div>
    </section>
  );
}
