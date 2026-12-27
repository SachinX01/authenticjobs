import { useState } from "react";
import { options, advise } from "../domain/advice";
export function Quick() {
  const [item, choose] = useState(options[0]),
    [stage, setStage] = useState("Discovered"),
    [verified, setVerified] = useState(false);
  return (
    <>
      <h1>Before you pay or share</h1>
      <p>Choose categories only. Never enter private numbers or credentials.</p>
      <label>
        What are they asking for?
        <select
          value={item}
          onChange={(e) => choose(options[e.target.selectedIndex])}
        >
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
      <label>
        Recruitment stage
        <select value={stage} onChange={(e) => setStage(e.target.value)}>
          {["Discovered", "Applied", "Interview", "Offer", "Onboarding"].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={verified}
          onChange={(e) => setVerified(e.target.checked)}
        />{" "}
        I independently verified the organisation
      </label>
      <article role="status">
        <h2>Recommended action</h2>
        {advise(item, stage, verified).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </article>
    </>
  );
}
export function Entities({ fields }: { fields: Record<string, string[]> }) {
  return (
    <>
      {Object.entries(fields)
        .filter(([, v]) => v.length)
        .map(([key, v]) => (
          <p key={key}>
            <strong>{key}</strong> · {[...new Set(v)].slice(0, 10).join(", ")}
            {v.length > 10 ? " …" : ""}
          </p>
        ))}
    </>
  );
}
