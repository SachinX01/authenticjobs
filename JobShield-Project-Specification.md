# JobShield: Project Specification

Recruitment Safety and Verification Platform

Version 1.0 — Proposed implementation baseline, 27 December 2026

## 1. Product overview

JobShield is a mobile-first web application that helps job seekers evaluate suspicious recruitment messages, independently verify employers, and respond to potential fraud throughout the hiring process. It emphasizes practical prevention and evidence-based decisions instead of promising to identify every fake job.

### Problem statement

Job seekers may encounter misleading advertisements, impersonated recruiters, fraudulent offer letters, recruitment fees, and premature requests for sensitive information. A seemingly ordinary vacancy can become suspicious later in the process. A one-time scam score cannot address evolving risks or tell applicants exactly what to verify.

### Target users

- Students, freshers and job seekers in India, including candidates receiving offers in private messages.

- College placement cells and career support staff who need an easy way to explain recruitment safety.

- People who suspect they have already been affected and need reporting guidance.

### Project objectives

- Detect significant warning signs in recruitment text, images and offer letters.

- Separate observed evidence from unknown information and AI suggestions.

- Guide users to official employer verification channels and maintain optional, private recruitment timelines.

- Provide specific pre-payment and document-sharing guidance, as well as incident recovery steps.

- Keep the minimum viable product (MVP) simple, low-cost, accessible, privacy-conscious and usable without registration.

### Positioning

Verify before you apply. Stay protected until you join. The flagship feature is the continuous recruitment safety tracker, combined with official offer verification. This is a deployment-oriented product, not a claim of perfect detection.

## 2. Existing solutions and product differentiation

The six systems reviewed previously demonstrate that risk scoring, text analysis and warning explanations are established. JobShield should compete on guidance, ongoing checks and simplicity, not the number of checks.

| **Existing system**     | **Documented strengths from prior review**                | **JobShield focus**                                          |
|-------------------------|-----------------------------------------------------------|--------------------------------------------------------------|
| Fake Job Detector India | India-focused classification, risk score and extension.   | Track later stages and guide official verification.          |
| JobScamScore            | Broad verification layers, uploads and community signals. | Simple local-first workflow and stage-specific guidance.     |
| VeriJob                 | Domain and contact intelligence, security checks.         | Translate findings into actionable steps for ordinary users. |
| LoopCV                  | Job text analysis, flags, recommendations.                | Offer-letter and recruiter conversation workflows.           |
| Arya185 GitHub project  | ML classification, rules, history, API.                   | Private recruitment timeline and prevention actions.         |
| The Barrier             | Extension scans for scams and exploitative conditions.    | Mobile-first messages, offer letters and payments.           |

### Prioritized feature scope

| **Module**                      | **Priority** | **Feasibility**                                |
|---------------------------------|--------------|------------------------------------------------|
| Universal scanner               | Core         | Medium: local OCR/PDF and rules                |
| Employer verification directory | Core         | Low–medium: curated records                    |
| Recruitment safety tracker      | Flagship     | Low–medium: local database, reuse scanner      |
| Before You Pay / Share          | Core         | Low: decision rules                            |
| Recovery assistant              | Core         | Low: guided checklists                         |
| Manual suspect lookup           | Supporting   | Low: official links and user-reported outcomes |

Research limits: this comparison reflects previously reviewed public descriptions, not independent testing of all platforms. Gaps are opportunities, not proof of worldwide uniqueness.

## 3. Workflow and functional architecture

The primary path moves from evidence submission to risk assessment, then to protective action. It repeats when new messages arrive.

| **Stage**                | **System action and result**                                                                                                     |
|--------------------------|----------------------------------------------------------------------------------------------------------------------------------|
| 1\. Receive input        | Paste text or URL; select image or PDF. Explain privacy and supported limits.                                                    |
| 2\. Validate and extract | Check format; run local OCR/PDF extraction; show editable preview. For URL-only input, parse visible domain without visiting it. |
| 3\. Identify entities    | Extract company, contact, salary, payment and document requests; let user correct details.                                       |
| 4\. Run parallel checks  | Content and fee rules; credential/doc requests; company directory and domain checks; contact lookup guidance.                    |
| 5\. Assemble assessment  | Combine observed findings, severity, missing checks, provenance and next actions.                                                |
| 6\. Present result       | Show High concern, Caution, No major warning signs detected, or Insufficient information; disclose limitations.                  |
| 7\. Continue or protect  | Optionally save offer; verify with official employer; use quick-check, suspect lookup or recovery assistant.                     |
| 8\. Reassess             | When the user adds a later message to the same job, reassess new and unresolved findings; preserve previous warnings.            |

### Decision handling

- Invalid or unreadable input: show a specific error and ask the user to correct or resubmit it.

- Insufficient evidence: mark checks unknown, rather than giving false reassurance.

- Major warning: tell the candidate which action to avoid and what to verify independently.

- Already paid or disclosed information: surface the recovery assistant immediately.

Logical architecture: Input and review → deterministic verification engine → evidence and concern assessment → user action. The private tracker creates a feedback loop to input. Curated official sources supply verification guidance; no arbitrary suspicious URL is fetched.

## 4. Functional requirements: detection and verification

### FR-01 — Universal scanner

Inputs: pasted recruitment text, screenshots (PNG/JPEG/WebP), PDFs, or a visible URL. Initially limit text to 30,000 characters, images/PDFs to 10 MB, and PDF processing to 10 pages. These are configurable safeguards.

- Extract editable OCR/PDF text locally; show progress, cancellation and explicit limits. Use bounded OCR for scanned PDFs. Do not execute active content.

- Extract relevant entity candidates and highlight evidence, such as an explicit fee request, suspicious domain, urgency, credential request or premature sensitive-document demand.

- Distinguish context: a statement saying no fee is charged must not automatically trigger a fee warning. Consider legitimate official exam fees separately.

- A URL-only scan parses the host without fetching the listing and clearly labels content uninspected.

### FR-02 — Official employer and offer verification

Provide a small searchable directory with company name, official domains, careers URL, published recruitment policy, verification channel if available, source, last-reviewed date and notes. Begin with a manually verified subset; expand to 25–50 entries as maintenance permits.

- Check exact domain boundaries and possible look-alikes. A real company, matching email domain or professional letter does not establish recruiter identity.

- Unknown or unlisted employers remain unverified. Do not penalize absence alone or claim that a missing vacancy proves fraud.

- Link users to verified employer-owned channels. Record individual verification outcomes as user-reported unless supported by actual independent evidence.

### FR-06 — Suspicious contact lookup helper

Extract visible email, phone, URL or payment identifier; allow individual copy and link to the official government suspect repository/reporting route. Record manual lookup result and date optionally. No scraping, CAPTCHA bypass, claimed API integration, invented results or public identifier list.

Acceptance: scanner works without AI; domain spoofing tests pass; incomplete checks are visible; all directory entries are sourced; no-match lookup is not a safety certificate.

## 5. Functional requirements: ongoing safety and assistance

### FR-03 — Continuous recruitment safety tracker

Create an optional private job record after an assessment. Stages: discovered, applied, interview, offer, onboarding and closed. Save concise redacted findings rather than original files. Users can add a new message or offer letter to the same record, edit stage, record verification steps and delete/export data.

- Maintain chronological entries and distinguish newly detected, unresolved and resolved findings. Avoid double-counting repeated warnings.

- A clean newer message must not erase an unresolved critical warning. Record resolution reason, date and source; user confirmations are not independent proof.

- Example: a normal initial message is followed by an offer from an unmatched domain and an onboarding deposit request. The tracker escalates concern.

### FR-04 — Before You Pay / Before You Share

A standalone decision tree asks what is requested and at which recruitment stage: interview fee, equipment deposit, exam fee, ID documents, bank information, OTP/PIN/password, resume or certificates. Return situational advice and verification steps. Do not collect actual document numbers or credentials.

- Treat credential requests as critical; advise users not to share them.

- Distinguish legitimate document requests and official examination fees from premature or suspicious requests.

### FR-05 — Recovery and reporting assistant

A person selects one or more incidents: money paid, documents shared, credentials disclosed, suspicious link clicked, or suspicious offer only. Return prioritized, deduplicated actions; offer a local printable checklist or redacted incident summary.

For financial cyber fraud in India, the intended guidance is prompt contact with the payment provider and official reporting through 1930 and the National Cybercrime Reporting Portal. Reconfirm official instructions before public launch.

Do not file complaints automatically, promise reimbursement or collect sensitive evidence centrally. The user preserves evidence and chooses official reporting channels.

[Official reporting portal: cybercrime.gov.in](https://cybercrime.gov.in/)

## 6. Risk and evidence policy

Use concern levels rather than a fabricated percentage probability of fraud. Independently track verification completeness. A high concern may be present even when many checks are unknown.

| **Concern level**               | **Meaning and example**                                                                          | **User action**                                         |
|---------------------------------|--------------------------------------------------------------------------------------------------|---------------------------------------------------------|
| High concern                    | Explicit critical credential demand, suspicious upfront fee or substantial corroborated warning. | Avoid the requested action; verify independently.       |
| Caution                         | Material but ambiguous signal, e.g. unexplained domain mismatch.                                 | Check the employer and recruiter before proceeding.     |
| No major warning signs detected | Sufficient applicable checks performed; no material warning observed.                            | Use normal precautions; authenticity is not guaranteed. |
| Insufficient information        | Input or context does not support meaningful assessment.                                         | Provide more information or verify manually.            |

### Finding and check semantics

- Each finding: rule ID, category, severity, status, short evidence excerpt, source type, explanation and next step.

- Check status: concern, no issue observed, unknown or not applicable. Count completed applicable checks separately; unknown is not completed, and completion is not favorable verification.

- Source labels: submitted message, extracted document, deterministic rule, curated official source, user-reported verification or optional AI suggestion.

- Use rule precedence, contextual exceptions and deduplication. Do not rely solely on salary, an unlisted company or personal email. Do not label individuals criminals.

### Example result (synthetic)

| **Check**                    | **Finding**                                      |
|------------------------------|--------------------------------------------------|
| Recruiter fee demand         | High concern: onboarding deposit requested.      |
| Email domain                 | Caution: unmatched domain; verify with employer. |
| Company policy               | Official source available, if curated.           |
| Recruiter identity / vacancy | Unknown: independent confirmation required.      |

Show recommended next actions beside findings. Report completeness only for genuinely evaluated applicable checks. Scores and rules must be tested against independently labeled examples before launch.

## 7. Data, architecture and implementation feasibility

### Simple deployment architecture

React + Vite + TypeScript responsive web application; Tailwind CSS or lightweight equivalent. Core rules run in-browser. Tesseract.js and PDF.js extract local documents. IndexedDB stores only opted-in redacted histories; versioned JSON stores employer records, guidance and rules. Static hosting is sufficient for the MVP. Optional AI uses a small server-side adapter later, not a mandatory service.

| **Data entity**   | **Essential fields**                                                               |
|-------------------|------------------------------------------------------------------------------------|
| Employer          | ID, aliases, official domains/URLs, policy, source, last-reviewed date, scope.     |
| Finding           | Rule ID, category, severity/status, excerpt, provenance, explanation, next action. |
| Scan result       | ID, input type, date, rules version, findings, concern, completeness, limitations. |
| Opportunity       | ID, title, company, stage, dates, current concern, timeline entries.               |
| Timeline entry    | ID, date, stage, scan linkage, finding summary, verification tasks.                |
| Verification task | Action, status, source, time, optional redacted note.                              |

### Feasibility and incremental effort

| **Module**               | **Estimated engineering time**  |
|--------------------------|---------------------------------|
| Scanner (text, OCR, PDF) | 3–5 developer days              |
| Employer directory       | 2–4 days, plus ongoing curation |
| Tracker                  | 2–4 days                        |
| Quick-check and recovery | 1–2 days each                   |
| Manual contact lookup    | About 1 day                     |

Estimates are approximate for one experienced developer and exclude comprehensive QA, source research and ongoing operations. A three-week pilot target is reasonable to plan around, but not a delivery guarantee. No paid API or login is required for baseline functionality; costs can rise with usage or optional AI.

## 8. Non-functional requirements and release safeguards

### Privacy and security

- NFR-01: No registration for core features. Process files on-device by default; do not keep raw uploads or full conversations. Temporary scans stay in memory.

- NFR-02: Save private history only after opt-in; default to redacted summaries. Explain shared-device risks; provide delete record, clear all and safe local export.

- NFR-03: Prevent executable input, unsafe URLs, cross-site scripting and excessive resource use. Validate files, restrict protocols, use a content security policy and avoid arbitrary URL fetching.

- NFR-04: No private message text or contact identifiers in telemetry. No secrets in frontend bundles. Avoid third-party analytics by default.

- NFR-05: Optional AI only with informed consent, minimized/redacted data, server-held keys, schema validation, limits, and a deterministic fallback. AI cannot override critical evidence or claim external confirmation.

### Usability, reliability and maintainability

- NFR-06: Responsive mobile-first UI, keyboard navigation, readable labels, text statuses in addition to color, and assistive-technology announcements.

- NFR-07: Clear error, progress, cancellation and missing-evidence states. Core scans continue without external AI or account services.

- NFR-08: Versioned rules, guidance and directory records; document source review procedures, test coverage, deployment and configuration.

- NFR-09: Support English initially; plan tested Hindi, Hinglish and Marathi support incrementally. Do not promise reliable multilingual detection before evaluation.

### Out of scope for first release

Public blacklist or community feed; automated WhatsApp/email access; social-media scraping; automatic official complaint filing; Aadhaar/PAN verification; UPI ownership lookup; employer badges; custom ML training; native mobile apps; complex salary prediction. Revisit community reports only with moderation, privacy, abuse prevention and dispute processes.

## 9. Acceptance testing and deployment roadmap

| **Test scenario**                  | **Required behavior**                                             |
|------------------------------------|-------------------------------------------------------------------|
| Explicit fee vs no-fee message     | Fee request flagged; negated statement not treated as a request.  |
| Credential request / exam fee      | Critical do-not-share warning vs official-channel verification.   |
| Look-alike domain / personal email | Domain boundaries checked; personal email alone not high concern. |
| Unknown company / URL only         | Unverified and content-not-inspected states displayed.            |
| Later fee / repeat warnings        | Concern escalates; unresolved risks persist; no double-counting.  |
| Invalid file / OCR correction      | Specific errors; editable extracted text; bounds enforced.        |
| Opt-in storage / deletion          | No history by default; saved history reloads; deletion works.     |
| AI absent / malicious input        | Core rules work without keys; inputs rendered safely.             |
| Multiple recovery incidents        | Relevant actions combined, deduplicated and prioritized.          |

### Implementation sequence

1.  Week 1: text and URL scanner, rule tests, evidence UI, payment checker, OCR/PDF extraction.

2.  Week 2: sourced employer directory, local tracker, manual suspect lookup and reassessment tests.

3.  Week 3: recovery assistant, privacy controls, accessibility/mobile tests, production build and deployment preparation.

4.  Pilot: use labeled genuine and fraudulent scenarios, placement-cell feedback, failure analysis and rule tuning before expanding reach.

### Release criteria

All six modules connected; no mandatory credentials; production build and tests pass; source links checked; privacy/deletion verified; limitations clearly disclosed. Public deployment requires explicit approval. No claimed accuracy without labeled evaluation.

## 10. Sources, maintenance and implementation handoff

The following links are the competitor references supplied for the prior analysis. They are for context, not authority for specific recruitment decisions. Do not reproduce competitors’ interfaces or proprietary assets.

[Fake Job Detector India](https://fake-job-detector-np6q.onrender.com/)

[JobScamScore](https://jobscamscore.com/)

[VeriJob](https://www.verijob.app/)

[LoopCV Job Scam Detector](https://www.loopcv.pro/tools/job-scam-detector/)

[Arya185 Fake Job Detector repository](https://github.com/Arya185/fake-job-detector)

[The Barrier Job Scam Detector](https://www.thebarrier.co/job-scam-detector)

### Official verification resources

Recheck these starting points before launch, and use source URLs and review dates on each employer entry. Do not invent data for unlisted employers.

[National Cybercrime Reporting Portal](https://cybercrime.gov.in/)

[National Career Service](https://www.ncs.gov.in/)

[TCS recruitment fraud alert](https://www.tcs.com/careers/india/recruitment-fraud-alert)

### Operational checklist

- Review official links, company records, guidance and rule versions periodically. Retire stale or unsupported records.

- Measure missed scams, false positives, unverified checks and whether users understood recommended actions; never exaggerate accuracy or user impact.

- Provide a feedback route for incorrect results without public accusations or required personal data.

### Codex handoff

Use the companion implementation prompt as the build brief. It contains detailed requirements, project structure, data contracts, acceptance criteria, testing, optional AI behavior and delivery instructions. The prompts and this document define the same MVP; configurable limits, proposed stack and estimates may be adjusted based on pilot feedback.
