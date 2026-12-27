import { useState, useEffect, useRef, useMemo, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  ShieldCheck,
  ScanLine,
  Building2,
  WalletCards,
  LockKeyhole,
  MessageSquareText,
  Link2,
  ArrowRight,
  ArrowDown,
  CircleCheck,
  ArrowLeft,
  FileText,
  ChevronRight,
  Info,
  Files,
  LifeBuoy,
  BriefcaseBusiness,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import "./design.css";
import { en } from "./i18n/en";
import { Directory, Quick, Entities } from "./pages/Tools";
import { Report, Consent, DetailsForm } from "./pages/Report";
import { CommunityCard } from "./components/CommunityCard";
import { Moderation } from "./pages/Moderation";
import { buildReport, extractDetails, trackerResult, trackerSummary, type Details } from "./domain/report";
import {
  payload,
  researchConfigured,
  runResearch,
  type ResearchFields,
  type ResearchState,
} from "./services/research";
import { scan, extract, limit, validate, host } from "./domain/scan";
import examples from "./data/examples.json";
import type { ScanResult, VerificationTask } from "./domain/types";
import { Tracker } from "./pages/Tracker";
import { Recovery, Feedback } from "./pages/Recovery";
import { Lookup } from "./components/Lookup";
import { FileInput } from "./components/FileInput";
import type { AuthorPost } from "./domain/poster";
import { type Poster, extractUrl, extractConfigured } from "./services/extractUrl";
import type { DocumentText } from "./domain/files";
const localDemo = !!document.querySelector('meta[name="aj-live"]');
const LiveScanner = lazy(() => import("./pages/WhatsAppLive"));
const nav = [
  [en.nav[0], ScanLine],
  [en.nav[1], Building2],
  [en.nav[2], WalletCards],
  [en.nav[3], LockKeyhole],
  [en.nav[4], BriefcaseBusiness],
  [en.nav[5], LifeBuoy],
] as const;
const paths = [
  "scanner",
  "employers",
  "quick",
  "privacy",
  "review",
  "results",
  "tracker",
  "recovery",
  "community",
  "moderation",
];
const steps = [
  [MessageSquareText, "Add the offer", "Paste a recruiter’s message or a job link, or upload a screenshot or PDF."],
  [ScanLine, "Check for warning signs", "We look for payment requests, suspicious contact details and requests for sensitive information."],
  [ShieldCheck, "Decide what to do next", "See what needs checking, get practical next steps and share the verdict on WhatsApp."],
] as const;

function HowItWorks() {
  return (
    <section className="guide" aria-labelledby="guide-title">
      <h2 id="guide-title" tabIndex={-1}>How it works</h2>
      <ol>
        {steps.map(([Icon, title, description], index) => (
          <li key={title}>
            <div className="step-icon"><Icon aria-hidden="true" size={26} /></div>
            <h3>{index + 1}. {title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
const route = () => {
  const i = paths.indexOf(location.hash.slice(1));
  return [1, 2, 3, 6, 7, 8, 9].includes(i) ? i : 0;
};
function App() {
  const [tasks, record] = useState<VerificationTask[]>([]);
  const [saving, setSaving] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    const change = () => setPage(route());
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("hashchange", change);
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  const [fileMode, setFileMode] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [source, setSource] = useState<Omit<DocumentText, "text"> & { poster?: Poster; authorPosts?: AuthorPost[]; from?: string }>();
  const [page, setPage] = useState(route),
    [url, setUrl] = useState(false),
    [text, setText] = useState(""),
    [error, fail] = useState(""),
    [company, setCompany] = useState(""),
    [result, save] = useState<ScanResult>(),
    [previous, setPrevious] = useState(0);
  const [research, setResearch] = useState<ResearchState>({
    state: "incomplete",
    reason: "not configured",
  });
  const [consenting, setConsenting] = useState(false),
    [consented, setConsented] = useState(false),
    [scanned, setScanned] = useState(""),
    [researchFields, setFields] = useState<ResearchFields>({
      employer: "",
      role: "",
      city: "",
      vacancyId: "",
      recruiter: "",
    });
  const pending = useRef<AbortController | undefined>(undefined);
  // User corrections to the detected job details (Phase 15).
  const [overrides, setOverrides] = useState<Partial<Details>>({});
  // Incidents chosen in the report preselect the recovery plan.
  const [recoveryInitial, setRecoveryInitial] = useState<number[]>([]);
  const report = useMemo(
    () => result && buildReport(result, scanned, research, overrides),
    [result, scanned, research, overrides],
  );
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [page, consenting]);
  function go(p: number) {
    if (p >= 6 || (p > 0 && p < 4))
      setPrevious([0, 4, 5].includes(page) ? page : 0);
    history.replaceState(null, "", "#" + paths[p]);
    setSaving(false);
    setConsenting(false);
    setRecoveryInitial([]);
    setPage(p);
    fail("");
  }
  function stop() {
    pending.current?.abort();
    pending.current = undefined;
  }
  // Sends only the confirmed public fields. Retrying replaces the research
  // inside the same report, so no duplicate report is created.
  function start(f = researchFields) {
    stop();
    const checked = payload(f, crypto.randomUUID());
    if (!checked.ok)
      return setResearch({ state: "incomplete", reason: "declined" });
    const controller = new AbortController();
    pending.current = controller;
    setResearch({ state: "pending" });
    runResearch(checked.value, controller.signal).then((outcome) => {
      if (pending.current !== controller) return;
      pending.current = undefined;
      setResearch(outcome);
    });
  }
  function reset(mode = false, file = false) {
    stop();
    setConsented(false);
    setOverrides({});
    record([]);
    setFileMode(file);
    setSource(undefined);
    setUrl(mode);
    setText("");
    setCompany("");
    save(undefined);
    go(0);
  }
  async function fetchFromUrl() {
    const problem = validate(text, true);
    if (problem) return fail(problem);
    fail("");
    setExtracting(true);
    try {
      const res = await extractUrl(text.trim());
      if (!res.ok) return fail(res.error);
      const combined = (res.url + "\n\n" + res.text).slice(0, limit);
      setText(combined);
      setCompany(extract(combined).Company[0] ?? "");
      setSource({
        kind: "url",
        poster: res.poster,
        authorPosts: res.authorPosts,
        from: res.url,
        notes: [
          "Fetched from " + (host(res.url) || res.url) + ". Review details carefully before scanning.",
          ...(res.filtered ? ["Trimmed unrelated posts, navigation chrome, and other users' comments."] : []),
          ...(res.truncated ? ["Page text was truncated to 30,000 characters."] : []),
        ],
      });
      setUrl(false);
      go(4);
    } finally {
      setExtracting(false);
    }
  }
  function review() {
    const mode =
      url ||
      !!host(text) ||
      /^(?:https?:\/\/|javascript:|data:|file:)\S+$/i.test(text.trim());
    const problem = validate(text, mode);
    if (problem) return fail(problem);
    setUrl(mode);
    setCompany(extract(text).Company[0] ?? "");
    go(4);
  }
  const fields =
    page === 4 && text.length <= limit
      ? url
        ? { Hostname: [host(text)] }
        : extract(text)
      : {};
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" aria-label="AuthenticateJobs" onClick={() => go(0)}>
            <ShieldCheck size={34} strokeWidth={2.4} />
            Authenticate<span>Jobs</span>
          </button>
          <nav>
            {localDemo && <button className="demo-link" onClick={() => location.assign("/whatsapp-live")}><MessageSquareText size={18}/>WhatsApp Live</button>}
            {nav.map(([name, Icon], i) => (
              <button
                key={name}
                aria-current={
                  ([4, 5].includes(page) ? 0 : page) === (i > 3 ? i + 2 : i)
                    ? "page"
                    : undefined
                }
                onClick={() => go(i > 3 ? i + 2 : i)}
              >
                <Icon size={18} />
                {name}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main ref={main} tabIndex={-1} className={page === 0 ? "home" : undefined}>
        {!online && (
          <p role="status">
            Offline. Official sites and uncached file tools may be unavailable.
            Pasted text checks still work.
          </p>
        )}
        <div className={page === 0 ? "intro" : "workspace"}>
        {page === 0 ? (
          <section className="hero">
            <div>
              <div className="eyebrow">
                <ShieldCheck size={18} aria-hidden="true" /> Job safety for India
              </div>
              <h1>Is this job<br /> offer <em>real?</em></h1>
              <p>{en.subtitle}</p>
              <div className="assurances">
                <CircleCheck size={17} /> Free to use
                <CircleCheck size={17} /> No sign-up
              </div>
              <button className="explain" onClick={() => {
                const heading = document.getElementById("guide-title");
                heading?.focus({ preventScroll: true });
                heading?.scrollIntoView({ block: "start" });
              }}>
                How it works <ArrowDown size={17} />
              </button>
            </div>
          </section>
        ) : (
          <button
            className="back"
            onClick={() =>
              go(
                page === 5
                  ? 4
                  : page === 4
                    ? 0
                    : previous === 5 && !result
                      ? 0
                      : previous,
              )
            }
          >
            <ArrowLeft size={18} />
            {en.back}
          </button>
        )}
        <div className={page === 0 ? "scanner-art" : "workspace"}>
        <section className="panel">
          {page === 4 && consenting && (
            <Consent
              fields={researchFields}
              change={setFields}
              send={() => {
                setConsented(true);
                start();
                go(5);
              }}
              skip={() => {
                stop();
                setResearch({ state: "incomplete", reason: "declined" });
                go(5);
              }}
              decline={() => {
                stop();
                setConsenting(false);
              }}
            />
          )}
          {(page === 0 || (page === 4 && !consenting)) && (
            <>
              {page === 4 ? (
                <>
                  <h1>{en.review}</h1>
                  <p>
                    Correct or redact details in the original text below.
                    Detected details update as you type.
                  </p>
                </>
              ) : (
                <div className="tabs">
                  {[MessageSquareText, Link2, Files].map((Icon, i) => (
                    <button
                      key={i}
                      aria-pressed={i === (fileMode ? 2 : url ? 1 : 0)}
                      onClick={() => {
                        if (i !== (fileMode ? 2 : url ? 1 : 0))
                          reset(i === 1, i === 2);
                      }}
                    >
                      <Icon size={19} />
                      {en.inputs[i]}
                    </button>
                  ))}
                </div>
              )}
              {fileMode && page === 0 ? (
                <FileInput
                  onRead={({ text, kind, notes }) => {
                    setText(text);
                    setCompany(extract(text).Company[0] ?? "");
                    setSource({ kind, notes });
                    setUrl(!!host(text));
                    go(4);
                  }}
                />
              ) : (
                <>
                  {source && (
                    <aside>
                      <strong>
                        {source.kind === "pdf"
                          ? "PDF"
                          : source.kind === "url"
                            ? "Link URL"
                            : "Screenshot"}{" "}
                        · Extracted text
                      </strong>
                      {source.notes.map((note) => (
                        <p key={note}>{note}</p>
                      ))}
                    </aside>
                  )}
                  <div className="entry">
                    <textarea
                      aria-label={url ? "Job URL" : "Recruitment message"}
                      spellCheck={false}
                      rows={url ? 2 : 5}
                      placeholder={
                        url
                          ? "https://example.com/jobs/role"
                          : "Paste a job offer, recruiter message or email here…"
                      }
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        fail("");
                        setCompany(
                          e.target.value.length <= limit
                            ? (extract(e.target.value).Company[0] ?? "")
                            : "",
                        );
                      }}
                    />
                    <div className="row">
                      {text ? (
                        <button
                          onClick={() => reset(url && !fileMode, fileMode)}
                        >
                          Clear
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setText(url ? examples.url : examples.message);
                            fail("");
                          }}
                        >
                          <FileText size={16} />
                          Try an example
                        </button>
                      )}
                      <small>
                        {text.length.toLocaleString("en-US")} / 30,000
                      </small>
                    </div>
                  </div>
                  {url && (
                    <p>
                      {extractConfigured()
                        ? "Click \"Fetch details from link\" to pull page text automatically, or \"Review & scan\" to check the hostname only."
                        : "Only the hostname is checked in this build. Paste the job text in Message mode for full scam & contact analysis."}
                    </p>
                  )}
                  {page === 4 && (
                    <>
                      <label>
                        Company to compare (optional)
                        <input
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                        />
                      </label>
                      <Entities fields={{ ...fields, Company: [] }} />
                      {text.length <= limit && !url && (
                        <DetailsForm
                          details={{ ...extractDetails(text), ...overrides }}
                          change={(d) => setOverrides({ ...overrides, ...d })}
                        />
                      )}
                    </>
                  )}
                  {error && <p role="alert">{error}</p>}
                  <div className="actions">
                    <small>
                      <LockKeyhole size={16} />
                      {page === 0 ? "Local scan on your device" : en.privacy}
                    </small>
                    {url && page === 0 && extractConfigured() && (
                      <button
                        type="button"
                        disabled={extracting || !text.trim()}
                        onClick={fetchFromUrl}
                      >
                        {extracting ? "Fetching…" : "Fetch details from link"}
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={extracting}
                      onClick={() => {
                        if (page === 0) return review();
                        if (!url && host(text)) return review();
                        const problem = validate(text, url);
                        if (problem) return fail(problem);
                        const next = scan(text, url, company);
                        if (source) {
                          next.inputType = source.kind;
                          next.limitations.push(...source.notes);
                          next.findings.forEach(
                            (f) => (f.sourceType = "extracted document"),
                          );
                        }
                        record([]);
                        stop();
                        save(next);
                        setScanned(text);
                        if (researchConfigured) {
                          const d = { ...extractDetails(text), ...overrides };
                          // The poster applies only while the text is still the fetched post.
                          const author = source?.from && text.startsWith(source.from) ? source.poster : undefined;
                          setFields({
                            employer: company.trim(),
                            role: d.role,
                            city: d.city,
                            vacancyId: d.vacancyId,
                            // Prefill only a full name.
                            recruiter:
                              [...extract(text).Recruiter, author?.name ?? ""].find((n) => /^\p{Lu}\p{L}+ \p{Lu}\p{L}+$/u.test(n)) ?? "",
                            posterProfile: author?.profile,
                          });
                          setConsented(false);
                          setConsenting(true);
                          return;
                        }
                        setResearch({
                          state: "incomplete",
                          reason: "not configured",
                        });
                        go(5);
                      }}
                    >
                      {page === 4 ? en.run : en.reviewAction}
                      <ArrowRight size={19} />
                    </button>
                  </div>
                </>
              )}
            </>
          )}
          {page === 1 && <Directory initial={company} />}
          {page === 2 && <Quick />}
          {page === 8 && <CommunityCard />}
          {page === 9 && <Moderation />}
          {page === 6 && <Tracker done={() => go(6)} scan={() => reset()} />}
          {page === 7 && (
            <Recovery key={recoveryInitial.join(",")} initial={recoveryInitial} />
          )}
          {page === 3 && (
            <>
              <h1>Privacy & limits</h1>
              <p>Community checks send only the contacts you choose to AuthenticateJobs. Reports and corrections are separate private submissions for moderators. Community results are excluded from saved summaries, downloads and WhatsApp.</p>
              <p>
                Opening WhatsApp sends the preview text to WhatsApp. Review
                the employer, role and city before sharing. Evidence downloads
                include scanned text only if you select that option. Store
                those files privately.
              </p>
              <p>
                {en.privacy} Clear your input or reload to discard it. Remove
                names, IDs and private details before scanning.
              </p>
              <p>
                English rules check for common patterns and may miss context.{" "}
                {en.disclaimer} Official links open external websites only when
                selected.
              </p>
              <p>
                Saved summaries remain in this browser profile until deleted or
                site data is cleared. They do not sync. On shared devices, use
                Tracker to delete jobs or clear all. Remove downloaded copies
                separately. Recovery selections are discarded when you leave
                that page.
              </p>
              <Feedback />
              <button className="primary" onClick={() => reset()}>
                Clear temporary scan
              </button>
            </>
          )}
          {page === 5 && result && report && (
            <Report
              report={report}
              author={
                source?.from && source.poster && scanned.startsWith(source.from)
                  ? { ...source.poster, posts: source.authorPosts ?? [] }
                  : undefined
              }
              scanned={scanned}
              onRecovery={(ids = []) => {
                go(7);
                setRecoveryInitial(ids);
              }}
              onQuick={() => go(2)}
              onRetry={consented ? () => start() : undefined}
              onCancel={() => {
                stop();
                setResearch({ state: "incomplete", reason: "cancelled" });
              }}
              onPreview={
                researchConfigured
                  ? () => {
                      go(4);
                      setConsenting(true);
                    }
                  : undefined
              }
              lookup={
                <Lookup
                  result={result}
                  tasks={tasks}
                  record={(t) =>
                    record([...tasks.filter((x) => x.action !== t.action), t])
                  }
                />
              }
              actions={
                <>
                    <button
                      className="primary"
                      onClick={() => setSaving(!saving)}
                    >
                      {saving ? "Cancel save" : "Save to tracker"}
                    </button>
                  {saving && (
                    <Tracker
                      result={report ? trackerResult(report) : result}
                      summary={report ? trackerSummary(report) : undefined}
                      tasks={tasks}
                      done={() => {
                        go(6);
                        setPrevious(0);
                      }}
                      scan={() => reset()}
                    />
                  )}
                  <button className="primary" onClick={() => reset()}>
                    Start a new scan
                  </button>
                </>
              }
            />
          )}
        </section>
        </div>
        </div>
        {page === 0 && <HowItWorks />}
        {(page === 0 || page === 5) && (
          <>
            <h2 className="more">More safety tools</h2>
            <div className="cards">
              {[Building2, WalletCards, BriefcaseBusiness, LifeBuoy, ShieldCheck].map(
                (Icon, i) => (
                  <button key={i} onClick={() => go([1, 2, 6, 7, 8][i])}>
                    <i>
                      <Icon />
                    </i>
                    <div>
                      {
                        [
                          "Verify an employer",
                          "Before you pay or share",
                          "Job tracker",
                          "Recovery & reporting",
                          "Report suspicious recruitment",
                        ][i]
                      }
                      <small>
                        {
                          [
                            "Find official recruitment guidance",
                            "Check a payment or document request",
                            "Review a job’s history and warnings",
                            "Get help after a suspicious request",
                            "Send a private report, use a receipt or request a correction",
                          ][i]
                        }
                      </small>
                    </div>
                    <ChevronRight size={19} />
                  </button>
                ),
              )}
            </div>
          </>
        )}
        <footer>
          <Info size={16} />
          {en.disclaimer}
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  localDemo && location.pathname === "/whatsapp-live"
    ? <Suspense fallback={<main role="status">Opening private preview…</main>}><LiveScanner /></Suspense>
    : <App />,
);
