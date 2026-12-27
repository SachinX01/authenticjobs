import { useState } from "react";
import { incidents, plan, sources } from "../domain/recovery";
import { Official, portal } from "../components/Official";
import { download } from "../services/jobs";
// `initial` preselects incidents the user reported in the Deep Scan report.
export function Recovery({ initial = [] }: { initial?: number[] }) {
  const [selected, choose] = useState<number[]>(initial),
    [date, setDate] = useState(""),
    [note, setNote] = useState(""),
    [ref, setRef] = useState("");
  const steps = plan(selected);
  return (
    <div className="recovery">
      <h1>Recovery & reporting</h1>
      <p>Choose what happened to get a step-by-step plan. You can save a copy for your records.</p>
      {!selected.length && (
        <p className="urgent">
          Already paid? Contact your bank or payment provider and call <a href="tel:1930">1930</a>
          immediately in India.
        </p>
      )}
      <fieldset>
        <legend>What happened? Select all that apply.</legend>
        {incidents.map((incident, i) => (
          <label key={incident}>
            <input
              type="checkbox"
              checked={selected.includes(i)}
              onChange={(e) =>
                choose(
                  e.target.checked
                    ? i === 4
                      ? [4]
                      : [...selected.filter((x) => x !== 4), i]
                    : selected.filter((x) => x !== i),
                )
              }
            />{" "}
            {incident}
          </label>
        ))}
      </fieldset>
      <div role="status">
        {steps.length > 0 && (
          <>
            <h2>Your next steps</h2>
            <ol>
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </>
        )}
      </div>
      {selected.includes(1) && (
        <p>
          <Official href={sources.uidai}>myAadhaar (UIDAI)</Official>
          {" · "}
          <Official href={sources.rbiCredit}>RBI: free annual credit report</Official>
        </p>
      )}
      <p>
        <a href="tel:1930">Call 1930</a> · <Official href={portal}>National Cyber Crime Reporting Portal</Official>
      </p>
      <p>
        User-prepared record only. No report has been submitted by AuthenticateJobs.
        Recovery is not guaranteed.
      </p>
      {steps.length > 0 && (
        <>
          <div className="noPrint">
            <label>
              Incident date (optional)
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Redacted reference (optional)
              <select value={ref} onChange={(e) => setRef(e.target.value)}>
                <option value="">None</option>
                {["Receipt A", "Email A", "Screenshot A", "Case A"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Progress note (optional)
              <select value={note} onChange={(e) => setNote(e.target.value)}>
                <option value="">None</option>
                {[
                  "Bank contacted",
                  "Evidence saved separately",
                  "Account access restored",
                  "Follow-up needed",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <small>
              Never include names, passwords, codes or account information.
              Print only after checking for private details.
            </small>
            <button className="primary" onClick={() => window.print()}>
              Print checklist
            </button>
          </div>
          <div className="printOnly">
            <p>{selected.map((i) => incidents[i]).join(", ")}</p>
            {date} {ref} {note}
          </div>
        </>
      )}
    </div>
  );
}
export function Feedback() {
  const [topic, set] = useState("Incorrect warning");
  const [role, setRole] = useState("Prefer not to say");
  const [clarity, setClarity] = useState("Not assessed");
  return (
    <details>
      <summary>Private feedback</summary>
      <p>
        Prepare an anonymous feedback file for a pilot coordinator. Share it
        privately if you choose. No message or scan is sent.
      </p>
      <label>
        Feedback category
        <select value={topic} onChange={(e) => set(e.target.value)}>
          {[
            "Incorrect warning",
            "Missed warning",
            "Outdated source",
            "Unclear advice",
            "Accessibility problem",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Perspective (optional)
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option>Prefer not to say</option>
          <option>Job seeker</option>
          <option>Placement staff</option>
        </select>
      </label>
      <label>
        Was the next action clear?
        <select value={clarity} onChange={(e) => setClarity(e.target.value)}>
          <option>Not assessed</option>
          <option>Yes</option>
          <option>Partly</option>
          <option>No</option>
        </select>
      </label>
      <p>
        During a pilot, hand the file to the coordinator privately. Leave out
        screenshots and personal messages.
      </p>
      <button
        onClick={() => download("authenticatejobs-feedback", { topic, role, clarity })}
      >
        Download feedback
      </button>
    </details>
  );
}
