import { useEffect, useState } from "react";
import type {
  Opportunity,
  ScanResult,
  Stage,
  VerificationTask,
  DeepScanSummary,
} from "../domain/types";
import {
  append,
  attach,
  clean,
  openRules,
  rule,
  stale,
  lastScan,
  severe,
  stages,
  verify,
} from "../domain/tracker";
import { jobs, download } from "../services/jobs";
const warning =
  "Private to this browser profile. Anyone with access to it may see your jobs. Use short labels without names, contact details or secrets.";
function StagePicker({ stage }: { stage: Stage }) {
  return (
    <label>
      Hiring stage
      <select name="stage" defaultValue={stage}>
        {stages.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
}
function Labels({ job }: { job?: Opportunity }) {
  return (
    <>
      <label>
        Job title
        <input
          name="title"
          required
          maxLength={70}
          defaultValue={job?.title}
          placeholder="e.g. Design internship"
        />
      </label>
      <label>
        Company label
        <input
          name="company"
          maxLength={70}
          defaultValue={job?.employerName}
          placeholder="Optional"
        />
      </label>
    </>
  );
}
const value = (f: FormData, name: string) => clean(String(f.get(name) ?? ""));
function Job({
  job,
  change,
  rescan,
}: {
  job: Opportunity;
  change: (job: Opportunity | string) => void;
  rescan: () => void;
}) {
  const pending = openRules(job);
  const [target, set] = useState("");
  const [problem, setProblem] = useState("");
  return (
    <article className="job">
      <small>
        {job.stage} · {new Date(job.updatedAt).toLocaleString()}
      </small>
      <h2>
        {job.title} {job.employerName && " · " + job.employerName}
      </h2>
      <h3>{job.currentConcern}</h3>
      <p>{pending.length} unresolved · Stage changes do not verify an offer.</p>
      {stale(job) && (
        <p className="stale">
          Last scan {lastScan(job)!.createdAt.slice(0, 10)}. Employer and vacancy checks may be out of date.{" "}
          <button onClick={rescan}>Run a new Deep Scan</button>
        </p>
      )}
      {pending.map((id) => (
        <p className={severe(id) ? "urgent" : ""} key={id}>
          <b>{rule(id)[0]}</b> · {rule(id)[2]}
        </p>
      ))}
      <details>
        <summary>Edit job or stage</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (value(f, "title"))
              change(
                append(
                  {
                    ...job,
                    title: value(f, "title"),
                    employerName: value(f, "company"),
                    stage: f.get("stage") as Stage,
                  },
                  { event: "Job details updated" },
                ),
              );
          }}
        >
          <Labels job={job} />
          <StagePicker stage={job.stage} />
          <button>Update job</button>
        </form>
      </details>
      <details>
        <summary>Record verification</summary>
        <p>
          Only resolve a warning after checking independent evidence. Your
          record is user-reported and cannot prove authenticity.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              change(
                verify(
                  job,
                  target,
                  String(f.get("status")),
                  value(f, "source"),
                  value(f, "reason"),
                ),
              );
            } catch (error) {
              setProblem((error as Error).message);
            }
          }}
        >
          <label>
            Task
            <select value={target} onChange={(e) => set(e.target.value)}>
              <option value="">Check employer and vacancy</option>
              {pending.map((id) => (
                <option key={id} value={id}>
                  {rule(id)[0]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Outcome
            <select name="status" key={target}>
              <option>Reviewed</option>
              {target && <option>Resolved with evidence</option>}
              {target && !severe(target) && <option>Overridden</option>}
            </select>
          </label>
          <label>
            Evidence source
            <input
              name="source"
              required
              maxLength={80}
              pattern=".*\S.*"
              placeholder="e.g. Official careers desk"
            />
          </label>
          <label>
            Redacted evidence and reason
            <input required name="reason" pattern=".*\S.*" maxLength={90} />
          </label>
          {problem && <p role="alert">{problem}</p>}
          <button>Save verification</button>
        </form>
      </details>
      <details open>
        <summary>Timeline · {job.entries.length}</summary>
        <ol className="timeline">
          {job.entries.map((e, i) => (
            <li key={e.id}>
              <small>
                {new Date(e.createdAt).toLocaleString()} · {e.stage}
              </small>
              <b>{e.event}</b> ·{" "}
              {i > 0 && job.entries[i - 1].concern !== e.concern
                ? job.entries[i - 1].concern + " → "
                : ""}
              {e.concern}
              {e.scanId && (
                <small>
                  Scan alone · {e.scanConcern} · Rules {e.rulesVersion}
                </small>
              )}
              {e.deepScan && (
                <small>
                  Deep Scan · {e.deepScan.coverage} · Evidence {e.deepScan.evidence} · {e.deepScan.research}
                </small>
              )}
              {e.findingsSummary.map((id) => (
                <div key={id}>
                  {e.repeated?.includes(id) ? "Repeated" : "New"} ·{" "}
                  {rule(id)[0]}
                </div>
              ))}
              {e.verificationTasks.map((t) => (
                <p key={t.id}>
                  {t.action} · {t.status} · User-reported ·{" "}
                  {t.reviewedAt?.slice(0, 10)} · {t.sourceRef} {t.note}
                </p>
              ))}
            </li>
          ))}
        </ol>
      </details>
      <button
        className="danger"
        onClick={() => {
          if (confirm("Delete this job and its timeline permanently?"))
            change(job.id);
        }}
      >
        Delete job
      </button>
    </article>
  );
}
type Props = {
  result?: ScanResult;
  summary?: DeepScanSummary;
  tasks?: VerificationTask[];
  done: () => void;
  scan: () => void;
};
export function Tracker({ result, summary, tasks = [], done, scan }: Props) {
  const [list, setList] = useState<Opportunity[]>(),
    [id, select] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, say] = useState("");
  const chosen = list?.find((j) => j.id === id);
  async function update(change?: Opportunity | string) {
    setBusy(true);
    fail("");
    say("");
    try {
      setList(await jobs(change));
      if (change) {
        say(typeof change === "string" ? "Deleted locally." : "Saved locally.");
        if (result) done();
      }
    } catch (error) {
      if (error instanceof Error && error.message === "stale") {
        setList(undefined);
        select("");
        fail(
          "This job changed in another tab. Retry to load the latest timeline.",
        );
        return;
      }
      fail(
        "Browser storage unavailable or full. Check site permissions or continue without saving.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void update();
  }, []);
  return (
    <>
      {result ? <h2>Save a redacted summary</h2> : <h1>Job tracker</h1>}
      <p>{warning}</p>
      {error && <p role="alert">{error}</p>}
      <div role="status">{busy ? "Opening local storage…" : notice}</div>
      {!list && !busy && <button onClick={() => update()}>Retry</button>}
      {list && (
        <fieldset disabled={busy}>
          {result ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  void update(
                    attach(
                      chosen,
                      value(f, "title"),
                      value(f, "company"),
                      f.get("stage") as Stage,
                      result,
                      tasks,
                      summary,
                    ),
                  );
                } catch (err) {
                  fail((err as Error).message);
                }
              }}
            >
              <label>
                Save to
                <select value={id} onChange={(e) => select(e.target.value)}>
                  <option value="">New job</option>
                  {list.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} · {j.employerName}
                    </option>
                  ))}
                </select>
              </label>
              {!chosen && <Labels />}
              <StagePicker key={id} stage={chosen?.stage ?? "discovered"} />
              <p>
                Includes warning categories, assessment, lookup outcomes and
                dates. Excludes messages, files and contact values.
              </p>
              <button className="primary">Save on this device</button>
            </form>
          ) : (
            <>
              {!list.length && (
                <p>
                  No jobs saved. Run a check and choose “Save to tracker” to
                  start a timeline.
                </p>
              )}
              <button className="primary" onClick={scan}>
                Scan a new message or offer
              </button>
              {list.length > 0 && (
                <>
                  <p>
                    To add a scan, choose the existing job when saving the
                    result.
                  </p>
                  <div className="row">
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "The downloaded JSON contains private job labels and notes. Keep it secure. Export now?",
                          )
                        )
                          download("authenticatejobs-jobs", {
                            version: 1,
                            jobs: list,
                          });
                      }}
                    >
                      Export JSON
                    </button>
                    <button
                      className="danger"
                      onClick={() => {
                        if (
                          confirm(
                            "Permanently clear every job from this browser?",
                          )
                        )
                          update("clear");
                      }}
                    >
                      Clear all jobs
                    </button>
                  </div>
                </>
              )}
              {list.map((j) => (
                <Job key={j.id + j.updatedAt} job={j} change={update} rescan={scan} />
              ))}
            </>
          )}
        </fieldset>
      )}
    </>
  );
}
