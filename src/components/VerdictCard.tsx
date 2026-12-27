import { useState } from "react";
import { Copy, Download, MessageCircle, Share2 } from "lucide-react";
import type { DeepScanReport } from "../domain/report";
import { evidenceRecord, hiringLabel, verdictText } from "../domain/verdict";
import { download } from "../services/jobs";

export function VerdictCard({
  report,
  scanned,
}: {
  report: DeepScanReport;
  scanned: string;
}) {
  const [include, setInclude] = useState(false);
  const [status, setStatus] = useState("");
  const text = verdictText(report);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Verdict copied.");
    } catch {
      setStatus("Select the card text and copy it manually.");
    }
  }
  return (
    <div className="verdict">
      <strong>{hiringLabel(report)}</strong>
      <div className="verdict-tools">
        <a
          href={"https://wa.me/?text=" + encodeURIComponent(text)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={18} aria-hidden="true" /> Share on WhatsApp
        </a>
        <button onClick={copy}>
          <Copy size={16} aria-hidden="true" /> Copy card
        </button>
      </div>
      <div role="status">{status}</div>
      <details>
        <summary>
          <Share2 size={18} aria-hidden="true" /> Preview card or save evidence
        </summary>
        <div className="verdict-grid">
          <div>
            <h3>WhatsApp preview</h3>
            <div className="verdict-preview">{text}</div>
            <small>
              Only the text above goes to WhatsApp. Choose who receives it
              there.
            </small>
          </div>
          <div>
            <h3>Private evidence record</h3>
            <p>
              Save the scan time, verdict, warning categories and check results
              on this device. Keep original messages, screenshots and receipts
              separately.
            </p>
            <label>
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => setInclude(e.target.checked)}
              />{" "}
              Include scanned text and matched excerpts
            </label>
            {include && (
              <p role="alert">
                The file may contain private numbers, IDs, codes and links. Keep
                it secure. The share card stays redacted.
              </p>
            )}
            <button
              className="primary"
              onClick={() =>
                download(
                  "AuthenticateJobs-" + report.id,
                  evidenceRecord(report, include ? scanned : undefined),
                )
              }
            >
              <Download size={18} aria-hidden="true" /> Save evidence (.json)
            </button>
            <small>This download does not file a complaint.</small>
          </div>
        </div>
      </details>
    </div>
  );
}
