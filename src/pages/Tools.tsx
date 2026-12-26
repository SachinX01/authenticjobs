import { useState } from "react";
import { options, advise } from "../domain/advice";
import { search, directory } from "../services/directory";
import { Official } from "../components/Official";
export function Directory({ initial }: { initial: string }) {
  const [query, set] = useState(initial);
  const matches = search(query);
  return (
    <>
      <h1>Employer directory</h1>
      <p>
        Search by company name or alias. {directory.length} reviewed employers.
      </p>
      <label>
        Company
        <input
          type="search"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {!matches.length && (
        <p role="status">
          Unlisted employer. This is not a warning by itself. Find the company’s
          careers page independently. You can also consult the{" "}
          <Official href="https://www.ncs.gov.in/">
            National Career Service
          </Official>
          .
        </p>
      )}
      {matches.map((e) => (
        <article key={e.id}>
          <h2>
            {e.name} ({e.aliases.join(", ")})
          </h2>
          <small>
            {e.scope} · Reviewed {e.lastReviewedAt}
          </small>
          <p>
            {e.officialDomains.length
              ? "Published hiring email examples: @" +
                e.officialDomains.join(", @")
              : "Recruitment email domains unconfirmed."}
          </p>
          <p>
            {e.recruitmentPolicy} {e.notes}
          </p>
          {e.website !== e.careersUrl && (
            <>
              <Official href={e.website}>Website</Official>
              {" · "}
            </>
          )}
          <Official href={e.careersUrl}>Careers</Official>
          {" · "}
          {e.sourceUrls[0] !== e.careersUrl && (
            <Official href={e.sourceUrls[0]}>Recruitment guidance</Official>
          )}
        </article>
      ))}
      <p>
        A listed company or matching address cannot confirm the recruiter or the
        vacancy.
      </p>
    </>
  );
}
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
