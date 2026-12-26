import { useState } from "react";
import { Official, repository, websites, report, portal } from "./Official";
import type { ScanResult, VerificationTask } from "../domain/types";
import { directory, names } from "../services/directory";
import { compare } from "../domain/scan";
export function Lookup({
  result,
  tasks,
  record,
}: {
  result: ScanResult;
  tasks: VerificationTask[];
  record: (t: VerificationTask) => void;
}) {
  const fields = result.extractedSummary;
  const employer = directory.find((e) =>
    names(e).some(
      (n) => n.toLowerCase() === fields.Company[0]?.trim().toLowerCase(),
    ),
  );
  const contacts = ["Phone", "Email", "URL", "Payment ID"].flatMap((kind) =>
    [...new Set(fields[kind])].map((value) => ({ kind, value })),
  );
  const [index, set] = useState(0),
    [status, show] = useState("");
  const selected = contacts[index];
  const source = selected?.kind === "URL" ? websites : repository;
  const supported = selected && selected.kind !== "Payment ID";
  async function copy() {
    if (
      !confirm(
        "Copy this private value to the clipboard? Other apps may read it.",
      )
    )
      return;
    try {
      await navigator.clipboard.writeText(selected.value);
      show("Copied this value only.");
    } catch {
      show(
        "Clipboard unavailable. Select the displayed value and copy manually.",
      );
    }
  }
  return (
    <>
      <article>
        <h2>Employer checks</h2>
        <p>
          {employer
            ? employer.name + " · Listed · Reviewed " + employer.lastReviewedAt
            : "Employer unverified. Find its careers page independently. Absence alone is not a warning."}
        </p>
        {employer && (
          <>
            <p>
              {employer.recruitmentPolicy} {employer.notes}
            </p>
            <Official href={employer.sourceUrls[0]}>
              Recruitment guidance
            </Official>
            {" · "}
            <Official href={employer.careersUrl}>Careers</Official>
          </>
        )}
        <p>
          Sender domain ·{" "}
          {!fields.Email.length || !employer?.officialDomains.length
            ? "Unknown"
            : [...new Set(fields.Email.map((v) => v.split("@")[1]))]
                .map(
                  (d) => d + " (" + compare(d, employer.officialDomains) + ")",
                )
                .join(", ")}
        </p>
        <small>
          Recruiter identity and vacancy remain unverified, even with a domain
          match.
        </small>
      </article>
      <details open>
        <summary>Manual contact lookup</summary>
        <p>
          Check the identifier yourself on the government portal. No information
          is sent automatically. A complaint may be inaccurate and no match does
          not establish authenticity.
        </p>
        {selected ? (
          <>
            <label>
              Contact to check
              <select
                value={index}
                onChange={(e) => {
                  set(Number(e.target.value));
                  show("");
                }}
              >
                {contacts.map(({ kind, value }, i) => (
                  <option key={i} value={i}>
                    {kind} · {value.slice(0, 50)}
                  </option>
                ))}
              </select>
            </label>
            <p className="selectable">{selected.value}</p>
            <button onClick={copy}>Copy selected value</button>
            {selected.kind === "Phone" && (
              <small>Remove +91 when entering the mobile number on I4C.</small>
            )}
            {!supported && (
              <p>
                Payment ID lookup support is unconfirmed. Copy only. No
                ownership check is available.
              </p>
            )}
          </>
        ) : (
          <p>No contact found. You can still visit the official portal.</p>
        )}
        <p>
          <Official href={source}>
            {source === websites
              ? "I4C website search"
              : "I4C suspect repository"}
          </Official>
          {" · "}
          <Official href={report}>Report a suspect</Official>
        </p>
        <small>
          If a link is unavailable, use Suspect Search on the{" "}
          <Official href={portal}>national portal</Official>
        </small>
        {supported && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const status = String(
                new FormData(e.currentTarget).get("outcome"),
              );
              record({
                id: crypto.randomUUID(),
                action: selected.kind + " lookup #" + (index + 1),
                status,
                sourceType: "user-reported verification",
                sourceRef: source,
                reviewedAt: new Date().toISOString(),
              });
              show(
                "Recorded in this scan only. Save to a job to retain this outcome.",
              );
            }}
          >
            <label>
              My manual result
              <select key={index} name="outcome">
                <option>Not checked</option>
                <option>Found</option>
                <option>No match</option>
              </select>
            </label>
            <button>Record outcome</button>
          </form>
        )}
        <div role="status">{status}</div>
        {tasks.map((t) => (
          <p key={t.id}>
            {t.action} · {t.status} · User-reported ·{" "}
            {t.reviewedAt?.slice(0, 10)} · I4C
          </p>
        ))}
      </details>
    </>
  );
}
