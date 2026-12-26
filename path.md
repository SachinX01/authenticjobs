# AuthenticateJobs delivery roadmap

**27 December 2026 · Local release candidate · Public deployment on hold**

All six modules are connected. The [pilot report](pilot/REPORT.md) contains the failure analysis, synthetic results and independent evaluation protocol. The [static build](AuthenticateJobs-static-v1.4.zip) contains only the 16 production files, including the local OCR model and workers. See [README](README.md) for setup and hosting instructions.

| Phase | Status | Outstanding dependency |
| --- | --- | --- |
| 8A · Assessment | Complete | Monitor new wording in fresh cases |
| 8B · Source and quality checks | Automated checks passed | Live screen-reader walkthrough and confirmation of rendered I4C forms |
| 8C · Pilot | Synthetic evaluation complete | Independently labeled cases and participant feedback |
| 8D · Release | Build packaged, decision recorded | Pilot review, explicit approval and an authorized Firebase target |
| 9 · Maintenance | Directory expanded to 25 | Recurring source review and optional language evaluations |
| 10–11 · Deep Scan report and research endpoint | Complete with simulated research | Live provider, budget and hosting target approval |
| 12–19 · [Detailed investigation reports](#next-development-cycle--detailed-investigation-reports) | Planned | Start with Phase 12 employer research once a provider is approved |

## Phase 8A — Assessment and employer selection

- [x] Added [regression tests](tests/assessment.test.ts) before changing the scanner. The first run failed 11 of 15 new checks.
- [x] Fixed the four original failures. “Pay Rs. 500” and “share your one-time code” now raise High concern, NIL fees do not raise a fee warning and an explicitly named employer takes precedence over an email domain.
- [x] Sparse inputs leave unsupported checks unknown. “Hi” completes zero checks. An unusual domain, document demand and time pressure in one scan now warrant High concern together. The tracker retains this combination until addressed.
- [x] Checked all eight quick-check categories at five stages with both verification states. Updated guidance for sensitive requests during onboarding.
- [x] Updated rules to 1.4 after correcting two additional evaluation failures. Preserved evidence offsets and previous warning behavior.

## Phase 8B — Source, privacy and accessibility checks

- [x] Reviewed [25 employer records](src/data/employers.json) and outbound hosts. Ten records include documented hiring email examples. Fifteen leave email comparison unknown. Keep recruiter identity and vacancy checks separate.
- [x] Reviewed official 1930 and National Career Service guidance. Checked fallback links without submitting any identifiers. See the [source log](pilot/REPORT.md).
- [x] Added password-protected PDF rejection, same-page image and text coverage, an omission notice and full-page OCR by choice.
- [x] Exercised clipboard denial, unsupported payment lookup, restricted storage, stale edits and deletion across tabs, redacted exports and reopened warnings. Critical resolutions require a source and reason and remain user-reported.
- [x] Ran keyboard activation, accessibility-tree checks, reduced-motion browser tests and automated accessibility checks on ten views. Inspected the print flow through print media assertions and PDF generation.
- [x] Clean offline installation, production build, type checking, lint, 53 tests and the four browser suites passed. The dependency audit reported zero known vulnerabilities. Vite emitted nonblocking Lucide directive warnings.
- [ ] Verify the actual identifier, website and reporting forms in an Indian browser session. HTTP 200 responses returned identical page-shell sizes and did not establish functionality.
- [ ] Run the six user journeys with a live screen reader. Record announcements, keyboard focus, error recovery and any blockers by device and browser.

## Phase 8C — Evaluation

- [x] Evaluated 20 development cases and 10 separate follow-up cases. Initial runs matched 19/20 and 9/10. Fixed an interview-fee false alarm and a missed mobile-code request. Reruns matched 30/30. These are now regression examples and cannot estimate public accuracy.
- [x] Added a local evaluation command, category counts, a timeline test format and a private feedback download with preset choices. See [pilot protocol](pilot/REPORT.md).
- [ ] Obtain fresh, independently labeled cases and hold out evaluation examples before tuning. Measure misses, false alarms, incomplete evidence and OCR errors separately.
- [ ] Conduct a voluntary pilot with job seekers and placement staff. Record next-action comprehension and private feedback. Rerun on fresh examples after corrections and publish the limitations.

## Phase 8D — Release decision

- [x] Reviewed specification §9. **Hold public launch** until the open 8B and 8C items have evidence. No account was created or public deployment performed.
- [x] Packaged the tested static build. SHA-256 is `6738C57C6C6BCDB08C47522336BA106EAA00E67A3F05DAC3A668BB0F98ED6035`. Rebuild and retest after code changes. Rechecked on 27 December 2026: type checking, lint and 53 unit tests passed, and a fresh `vite build` produced 16 files identical by hash to `dist/` and the archive. `JobShield-static-v1.4.zip` has a different hash (`5EA9D9F9…D809D1`) and is not the release candidate.
- [ ] Record the approved project ID, hosting site, authorized access and explicit release approval. No Firebase project is linked in this workspace.
- [ ] Deploy using [firebase.json](firebase.json) and verify HTTPS, headers, direct routes, OCR/PDF assets, official links, mobile navigation, local saving and deletion. Record the URL and results.

## Phase 9 — Maintenance and optional extensions

- [x] Expanded the initial directory from 3 to 25 employers, reaching the first maintenance target. Updated search tests for shared names. Moved primary navigation and scanner labels into the English catalog.
- [ ] Periodically review policies, domains, contact channels, sources, feedback and rule versions. Retire stale claims. Expand toward 50 only with adequate sourcing.
- [ ] Optional language work remains. Complete string extraction and independently evaluate Hindi, Hinglish and Marathi before advertising support.
- [ ] Optional AI remains disabled and unimplemented. If pursued, require consent, minimized data, a server-held key, limits, validated output and deterministic fallback. Suggestions cannot override critical evidence.


**Outside the MVP** — Public blacklists or community reports, employer badges, scraping, automatic message monitoring, complaint submission, financial integrations, UPI ownership or identity-document validation, cross-device sync, native apps, custom ML training and complex salary prediction. Reconsider community reporting only with moderation, privacy, abuse prevention and dispute procedures.

---

## Next development cycle — Detailed investigation reports

**Phases 10–11 are complete with simulated research. Next is Phase 12.** Phases 12–19 are planned work. They do not change the current release decision or authorize paid services, external data sharing or deployment.

Use the [14 reference screenshots and design notes](references/results/README.md) for layout and information hierarchy. Keep the original PNGs out of Git, public assets, test fixtures and demos because they include contact details. Use fictional cases for development. The screenshots are not verified research.

### Deep Scan is the only scan mode

Use one **Run Deep Scan** action for new submissions and tracker follow-ups. Every scan combines local analysis and public research in a single report. There is no mode selector or second research button. The standalone Before You Pay / Share checklist remains a separate guidance tool.

1. Extract and redact text, images and PDFs locally. Parse a submitted URL without visiting it. Ask for missing employer or role details when necessary.
2. Preview the confirmed public employer name, role, city and optional vacancy ID alongside the research destinations. Require consent before sending these fields. If declined, return to review without sending a request.
3. Start local rules, directory comparison and permitted external research as one investigation. Show progress and urgent warnings immediately. Keep AI summaries optional.
4. Deduplicate observations and produce one cited report with next actions. Offer to save a redacted timeline entry locally.
5. If research is interrupted, offline, over quota or unavailable, mark the report **Deep Scan incomplete**. Show available evidence and missing checks, and offer a retry within the same report. Never count an unavailable check as a successful verification.

### Report structure

Answer five questions independently. Does the employer have an established public presence? Is this vacancy corroborated? Is the recruiter authorized? Does the application channel match published guidance? What should the candidate do next?

| Reading order | Content | Local references |
| --- | --- | --- |
| 1. Decision and immediate help | Concern level, strongest reason, coverage, evidence quality, primary next action and visible “Already applied?” help | [02](references/results/02-assessment-overview.png), [04](references/results/04-recovery.png) |
| 2. Research summary | Short explanation of supporting evidence, conflicts and unknowns with source links | [03](references/results/03-research-summary.png) |
| 3. Employer and vacancy | Official website, careers page, company profiles, press, recruitment platform, public alerts and listings by platform | [01](references/results/01-company-footprint.png), [05](references/results/05-company-verification.png), [06](references/results/06-listings-and-location.png) |
| 4. Comparisons | Advertised vs sourced location, work mode, official vs submitted contact, salary disclosure and experience | [07](references/results/07-location-comparison.png), [08](references/results/08-contact-and-salary.png) |
| 5. Findings | Supporting indicators, conflicting evidence, severity groups and all observations | [09](references/results/09-pattern-analysis.png), [10](references/results/10-critical-warnings.png), [11](references/results/11-severity-groups.png), [12](references/results/12-observations-and-prevention.png) |
| 6. Actions | Prevention, safer application routes, India-specific recovery, local tracker and another scan | [12](references/results/12-observations-and-prevention.png), [13](references/results/13-recommendations.png), [14](references/results/14-next-steps.png) |

**Example using fictional data** — *Caution · 8 of 10 applicable checks completed · Evidence quality limited.* The company has a published careers page. The posting asks for applications through a personal mailbox. The vacancy and recruiter's authority remain unconfirmed. Open the employer's official careers page and confirm the vacancy ID before sharing documents.

### Reference defects to avoid

The screenshots show the target layout. Their content also contains errors that the Deep Scan report must not reproduce. Each item below maps to an exit check in Phases 10–18.

| Screenshot | Defect in the reference | Required behavior | Phase |
| --- | --- | --- | --- |
| [02](references/results/02-assessment-overview.png), [03](references/results/03-research-summary.png) | "Risky" with a 15/100 legitimacy score while the summary calls the company legitimate | Concern label, coverage and evidence quality only. No numeric legitimacy score | 10, 17 |
| [01](references/results/01-company-footprint.png), [06](references/results/06-listings-and-location.png), [07](references/results/07-location-comparison.png) | The same location note appears three times | One observation, referenced from each section | 10 |
| [07](references/results/07-location-comparison.png) | "No location specified in job description" next to "Location Match" | Show a match only when both values exist. Otherwise show Unknown | 15 |
| [06](references/results/06-listings-and-location.png) | "Posted by official company: Yes, match confidence 95%" with no publisher evidence | Claim ownership only with publisher evidence. No unvalidated percentages | 13, 17 |
| [08](references/results/08-contact-and-salary.png) | An Indian mobile shown as "(908) 261-0902" with a verified tick | Keep the existing +91 normalization, mask by default and never mark a phone verified | 14 |
| [09](references/results/09-pattern-analysis.png) | "Impersonation scam detected" with reasons stating no evidence of impersonation, repeated three times | Reject contradictory conclusions. Show supporting and conflicting evidence separately | 16, 17 |
| [10](references/results/10-critical-warnings.png), [11](references/results/11-severity-groups.png), [13](references/results/13-recommendations.png) | One Gmail address produces six critical penalties, two moderate concerns and three critical actions | Group into one contact finding with one action | 14, 17 |
| [11](references/results/11-severity-groups.png) | "Messaging app only" while an email and phone are present. "Casual tone" with no excerpt | A finding requires a supporting excerpt. Messaging-only applies only when no other channel exists | 10, 14 |
| [12](references/results/12-observations-and-prevention.png) | "Not on the careers page means definitely a scam" and "Gmail = 99% scam rate" | Prevention guidance contains only reviewed, sourced statements without invented statistics | 13, 18 |
| [04](references/results/04-recovery.png) | US-only recovery (SSN, credit bureaus, FTC, IC3) | India-specific recovery from reviewed guidance, including 1930 and the national cybercrime portal | 18 |
| [13](references/results/13-recommendations.png) | Truncated summaries ("candidates to a...") inside the action list | Actions are short, complete and separate from the summary | 16, 18 |
| [14](references/results/14-next-steps.png) | "Create free account / Sign in" prompt to scan more jobs | No account prompt. Every action works without sign-in | 10 |

### Cost and provider decisions

These options describe operating budgets for the same Deep Scan workflow. No provider, subscription, API key or spending limit has been approved.

| Option | Operating model | Trade-off |
| --- | --- | --- |
| A · ₹0 development budget | Local checks, synthetic fixtures and permitted free quotas | Limited coverage and no guarantee of ongoing free access |
| B · Capped research budget | Trial Deep Scan with free quotas and a hard spending cap before paid use. | Requires usage tracking, caching and a clear limit-reached state |
| C · Broader research | Multiple search providers, licensed data and optional AI | Higher cost, latency and source maintenance |

Candidates to evaluate in Phase 11 include Node.js with Express on Firebase Functions or Cloud Run, Tavily, Brave Search or SerpAPI for discovery, authorized listing APIs, RDAP for public domain records, Google Safe Browsing or an equivalent reputation service, OpenStreetMap-based geocoding, Gemini or OpenAI for summaries and optional Firestore caching of public employer facts. Check current pricing, permitted use, retention, licensing and coverage before integration. Never send a submitted URL, private document, transcript, email, phone, payment identifier or saved timeline to these services.

## Phase 10 — Design the Deep Scan report

*Prototype with local evidence and clearly labeled synthetic research fixtures until Phase 11. Built on the [report model](src/domain/report.ts), [report page](src/pages/Report.tsx), [Lookup](src/components/Lookup.tsx) and [scan types](src/domain/types.ts). The old Result view was replaced.*

- [x] Created one report model with stable observation IDs (`rule:fee`, `contact:<address>`, `research:careers`, `directory:<id>`), claim, source type, origin, excerpt, sources, date, status, severity, limitation and next action. The overview, summary, findings and actions read from the same list. A personal mailbox that also mismatches the employer domain is one contact observation.
- [x] Built the six sections as collapsible cards with headings, icon and text statuses, a system-driven dark theme, two-column comparisons on desktop and stacked cards below 760px. Urgent warnings sit outside the cards and stay visible. The research summary links to the full observations under Findings instead of repeating them.
- [x] The progress bar shows completed applicable checks only. Concern and evidence quality (Limited, Moderate, Good) are separate. External checks show “Not checked” until performed. Missing salary shows “Undisclosed”. A comparison without both values shows “Unknown”. Contact values are masked in the report.
- [x] [Report tests](tests/report.test.ts) cover a clean-looking post, an unknown employer with simulated research, a personal off-domain contact, URL-only input, a critical request, live partial research, differing locations and stable IDs. No action requires sign-in.

**Exit check — passed 27 December 2026.** [Deep Scan browser test](tests/deepscan.mjs) at 360px (light) and 1280px (dark): the decision section shows the reason, coverage, evidence quality and next action. Recovery help is reachable by keyboard. Axe found no WCAG A/AA violations on the consent and report views in either theme. **Run Deep Scan** is the only scan action. Simulated results carry a badge and a banner and are not counted. Pending, cancelled, unavailable and quota states are labeled separately.

## Phase 11 — Connect Deep Scan to public research

*Requires the Phase 10 report contract. Use simulated provider responses until provider choices are made.*

- [x] Compared options A–C. **Choice for the hackathon: Option A with Tavily's free tier** (1,000 credits a month, no card). About 70 planned test and demo scans use roughly 210 credits. The simulated provider remains the offline fallback. Recorded settings:

  | Setting | Current value |
  | --- | --- |
  | Provider | `tavily` ([adapter](server/tavily.ts)): three basic searches per scan (presence, fraud alerts and press, listings on known job boards). `simulated`: fictional `.example` fixtures. Any other value refuses to run |
  | Links shown | Curated directory domains, the employer domain found by name match, and known profile, job-board, ATS, news and government hosts |
  | Allowed fields | `requestId`, `employer` (required), `role`, `city`, `vacancyId`. Unknown keys and values that look like an email, URL, phone, Aadhaar or credential are rejected |
  | Quotas and caps | 10 requests per minute per IP, 6 provider calls per scan, monthly cap off (`RESEARCH_MONTHLY_CALLS`). Paid providers also need `RESEARCH_PAID_CALLS=enabled` and a monthly cap |
  | Retention | Public employer facts and monthly usage are saved to `.cache/research.json` (ignored by Git), with check dates and a 7-day expiry. Vacancy results are not cached. Request bodies and keys are never logged |
  | Demo cap | `RESEARCH_MONTHLY_CALLS=600` provider calls, which is at most 600 Tavily credits |
  | Fallback | Timeout or provider failure returns unavailable checks or dated expired facts, marked incomplete. Quota returns 429. The browser shows Deep Scan incomplete with retry |

- [x] Added the [research endpoint](server/handler.ts) (`POST /api/research`) with a [shared schema](src/domain/research.ts), environment-only keys, a provider host allowlist, removal of links to unapproved hosts, cancellation, an 8 s provider timeout, a 2 KB body limit, origin checks, rate limits and per-scan and monthly caps. Providers call only fixed APIs. No arbitrary URL fetching. The [server](server/index.mjs) listens on loopback.
- [x] Added a consent preview showing the exact JSON payload and its destinations. Users can edit, send, continue without research, or decline and return to review. The AI choice is separate, shown off and disabled, because AI is unimplemented. Only public employer facts are cached. Logs record status, timing and counts only. No analytics.
- [x] All seven research statuses are distinct. Only live matched, no-match and conflicting results count as completed checks. Simulated, unavailable, expired and not-checked results stay unknown in the denominator. Not applicable is excluded.

**Exit check — passed 27 December 2026.** [Research tests](tests/research.test.ts) and the Deep Scan browser test inspect payloads. Declining or continuing without research sends no request. The sent body contains only the five allowed keys and no contact values. Cancellation, offline and quota each produce Deep Scan incomplete with Retry, and retrying updates the same report (one `h1`). The server log does not contain submitted fields.

**Phase 10–11 verification, 27 December 2026** — 70 unit tests, lint, type checking and the production build passed. `npm run test:preview` (browser, journeys, files, accessibility) and `npm run test:deepscan` passed in Edge. The default static build has research off and reports “Public research is not available in this build”, so its network behavior is unchanged. Hosting the endpoint needs a Firebase Functions or Cloud Run target and a `/api/**` rewrite, which are not configured. Because `dist/` changed, the Phase 8D archive and SHA-256 no longer match the source. Repackage only after release review.

## Phase 12 — Research employers and official channels

*Requires Phase 11. Start with the [25 curated records](src/data/employers.json).*

- [ ] Resolve aliases and similarly named companies. Ask for confirmation where ambiguous. Discover official websites, careers pages, published hiring domains, fee policies, offer validation channels and applicant tracking systems.
- [ ] Compare permitted public profiles, company history, press coverage and official fraud advisories. Record the source, scope, checked date and limits of any search. Distinguish public allegations from verified notices.
- [ ] Treat reviews, domain age and a large public footprint as context. Never use missing reports as proof of safety or infer recruiter authority from company existence.

**Exit check** — Demonstrate a known employer, two similar names and an unlisted business. Each factual assertion links to evidence or remains unknown.

## Phase 13 — Match vacancies across platforms

*Requires Phase 12 employer confirmation.*

- [ ] Compare title, vacancy ID, employer, location, dates and description against official careers listings and permitted job-board sources. Assess availability for Naukri, LinkedIn Jobs, Indeed, Shine and other authorized providers.
- [ ] Separate exact, partial, expired, conflicting and unavailable listings. Group syndicated copies. Show platform links and short explanations of matching fields.
- [ ] Claim official posting ownership only with publisher evidence. A role missing from a searchable portal or generic application form remains unconfirmed. Do not scrape restricted sites or bypass login or CAPTCHA.

**Exit check** — Three copies of one listing count as one underlying source. A similar title in another city, an inaccessible board and a completed search with no match produce different results.

## Phase 14 — Compare recruiters, contacts and domains

*Requires Phase 12. Can proceed alongside vacancy matching.*

- [ ] Compare submitted and published contact details locally. Show hiring email domains, look-alikes, personal email, phone information, messaging-only requests and the official application route. Mask personal values by default.
- [ ] Distinguish a domain match from recruiter authorization. Keep I4C lookup manual and dated outcomes user-reported. Never look up private identifiers automatically.
- [ ] Group overlapping email warnings into one finding. Use permitted domain or reputation information only for confirmed public employer domains and disclose its limits.

**Exit check** — A personal mailbox creates one explainable concern. Neither a personal mailbox nor an unlisted role proves impersonation. A matching domain leaves recruiter authority unconfirmed.

## Phase 15 — Compare location, salary and experience

*Requires Phase 13 listing evidence.*

- [ ] Extract editable role, experience, city, locality, remote, hybrid or on-site status and relocation terms. Compare the submitted posting with employer offices and vacancy locations separately. Allow for client sites and remote roles.
- [ ] Normalize INR, monthly and annual pay, LPA, ranges, incentives and experience. Show market context only from dated, licensed, comparable sources with geography and seniority.
- [ ] Keep missing fields unknown. Avoid treating absent pay, an unusual salary or an unfamiliar office as conclusive evidence of fraud.

**Exit check** — Test missing locations, multiple offices, remote work, client-site hiring, undisclosed pay and equivalent monthly and annual amounts. Never show “Location match” without both values.

## Phase 16 — Generate evidence-based summaries

*Requires the evidence produced in Phases 12–15. External AI remains optional.*

- [ ] Generate a short local summary from structured findings. Cover supporting facts, key concerns, unanswered questions and the safest next action.
- [ ] If AI is approved, send only minimized public evidence through the backend. Require structured output with source IDs. Treat retrieved text as untrusted and reject unsupported claims, inconsistent conclusions and invented citations.
- [ ] Fall back to the local summary on refusal, timeout, invalid output or quota exhaustion. Do not allow AI to browse autonomously, change severity, contact anyone or submit reports.

**Exit check** — Every external claim is traceable. A summary cannot assert both confirmed impersonation and no evidence of impersonation. Deep Scan still produces a cited, rule-based summary without AI.

## Phase 17 — Unify risk assessment and evidence quality

*Requires the shared report and comparison results. AI is not a dependency.*

- [ ] Apply one versioned decision policy to results, recommendations and timeline updates. Deduplicate by underlying observation. Preserve critical requests despite positive company evidence or later clean scans.
- [ ] Keep High concern, Caution, No major warning signs detected and Insufficient information. Explain coverage as evaluated checks divided by applicable checks. Unknowns stay in the denominator and inapplicable checks are excluded.
- [ ] Define evidence quality from source authority, relevance, freshness, independence and agreement. Show reasons for a limited assessment. Defer numerical legitimacy and confidence scores unless independently validated.

**Exit check** — The same evidence produces consistent outcomes across sections. Test duplicate penalties, conflicting sources, incomplete verification and a real employer being impersonated in a fictional scenario.

## Phase 18 — Personalize actions, recovery and tracking

*Requires Phase 17.*

- [ ] Rank a short list of actions by the user's stage, strongest unresolved risks and what they have already shared. Offer official application alternatives, Quick Check, prevention guidance and recovery.
- [ ] Adapt “Already applied?” to India using reviewed guidance. Cover payment, documents, suspicious links and exposed credentials. Add two steps from [reference 04](references/results/04-recovery.png) that the current recovery plan lacks: stop replying and block the contact on every channel, and do not spend or forward money from an unexpected cheque or transfer requested back as a “refund” or equipment payment. Replace US identity steps with Aadhaar, PAN and bank guidance. Keep printable steps local and avoid automatic complaint filing.
- [ ] Let users save a redacted summary to a new or existing job, compare later findings, revisit stale checks and start a new scan. Keep raw research responses and private identifiers out of history.

**Exit check** — An initially ordinary interview followed by a deposit request escalates immediately. Repeated evidence appears once, and recovery takes priority when payment has already occurred.

## Phase 19 — Evaluate and release the expanded report

*Requires Phase 18 and the outstanding Phase 8 release checks.*

- [ ] Extend the [pilot protocol](pilot/REPORT.md) with independently labeled Deep Scan cases covering both complete and interrupted research. Measure false reassurance, false alarms, missed warnings, source errors, duplicate listings, unknowns, unsupported summary claims and user comprehension.
- [ ] Compare latency, API cost per scan, cache freshness and provider failures. Test both themes, keyboard and screen-reader navigation, print, mobile layouts, consent withdrawal, cancellation, missing provider credentials, export and deletion.
- [ ] Run a clean build and regression suites. Document configuration, limits, monitoring and rollback. Confirm provider outages trigger the incomplete state and retry flow. Record the release decision, target and explicit approval before public deployment.

**Exit check** — Publish measured limitations and a release or hold decision. After an approved deployment, verify production headers, local assets, consent, provider limits and fallback before announcing availability.

---

## Implementation history — Phases 1–7

## Phase 1 — App foundation and assessment rules

*Covers specification §§6–8 and prompt step A. No prerequisites.*

- [x] Inspect the workspace again before scaffolding. Preserve existing files. Set up a single React, Vite and TypeScript app with lightweight styling, pinned dependencies, lockfile, lint, type checks and test scripts.
- [x] Separate pages, components, domain logic, data, services, translations and tests. Create English catalogs and versioned JSON for rules, guidance and employers. Define serializable Employer, Finding, ScanResult, Opportunity, TimelineEntry, VerificationTask and IncidentPlan contracts using prompt §7.
- [x] Build a 360px-first home page with a prominent scanner, shortcuts to the other flows, persistent navigation and back actions. Use readable navy/teal styling, keyboard focus, accessible labels and text statuses. Require no account, sensitive fields, backend or API key.
- [x] Implement and document rule precedence, severity, contextual exceptions and duplicate handling. Keep rule IDs, evidence spans, short excerpts, provenance, explanations, timestamps, recommended actions, rule versions and limitations.
- [x] Report completed/applicable checks separately from concern. Count only concern and no issue observed as completed. Include unknown only in the denominator and exclude not applicable from both counts. Never present a fraud probability or guarantee authenticity.
- [x] Add visibly labeled synthetic fixtures and unit tests for each outcome below. Distinguish submitted text, extracted documents, rules, official sources, user reports and optional AI suggestions.

| Outcome | Decision rule |
| --- | --- |
| High concern | Explicit credential demand, suspicious upfront recruiter fee or corroborated serious mismatch, even with incomplete checks |
| Caution | Material but ambiguous evidence needing review |
| No major warning signs detected | Sufficient relevant checks and no material warning, with an explicit limitation |
| Insufficient information | Too little evidence for a meaningful assessment |

**Exit check** — Run the app without keys. Tests show that a critical request takes precedence over missing information and that unknown checks never count as completed.

## Phase 2 — Text scanner, domain checks and quick check

*Requires Phase 1. Covers FR-01, FR-02 and FR-04, prompt step B.*

- [x] Validate pasted text against a configurable 30,000-character limit. Explain empty input and any truncation. Let users correct entities and redact personal details before analysis.
- [x] Extract company, recruiter, email, phone, visible URLs, salary context, fee amount and purpose, document requests and payment identifiers. Normalize contact details while retaining evidence locations.
- [x] Detect recruiter fees, OTP/PIN/password/CVV demands, premature ID or bank requests, pressure, unrealistic promises, unclear hiring steps and impersonation. Test negations, quoted warnings and official exam fees. Salary or personal email alone cannot trigger high concern.
- [x] Build employer search by name and alias against a versioned directory schema. Start source research for Phase 4. Test exact domain boundaries, approved subdomains, IDN/punycode, look-alikes and malicious suffixes with synthetic records.
- [x] Parse URL-only input locally. Display the hostname, clues and “content not inspected” notice. Ask for listing text. Never open, fetch, scrape or follow submitted links.
- [x] Show highlighted excerpts, concern, check counts, missing evidence, advice and a disclaimer. Offer relevant verification and quick-check actions. Keep scans in memory by default.
- [x] Build standalone Before You Pay / Before You Share. Ask request type, stage and independent verification status. Cover registration/interview fees, training/equipment deposits, exam fees, IDs, bank details, credentials, résumés/certificates and other requests. Never collect actual secrets or document numbers.

**Exit check** — Compare a fee demand with “no registration fee.” Confirm that an OTP request triggers a critical do-not-share warning, exam fees require official verification, document advice varies by stage and URL scans generate no request to the submitted host.

**Phase 1–2 verification, 27 December 2026** — 29 unit tests passed with `npm test`. Lint, type checking and production build passed. Edge smoke tests at 360px and 1280px passed with `npm run test:browser`, including synthetic fee detection, URL-only scanning without external requests, employer search and credential advice. See [README](README.md) for the assessment policy. The directory has one sourced employer. Pilot accuracy is unevaluated.

## Phase 3 — Local image and PDF scanning

*Requires Phase 2. Completes FR-01, prompt step C.*

- [x] Show privacy and limit notices before file selection. Validate PNG, JPEG, WebP and PDF types and enforce configurable limits of 10 MB per file and 10 analyzed PDF pages. Show omitted pages explicitly.
- [x] Use PDF.js for selectable text first. Offer bounded local OCR for scanned PDFs and use Tesseract.js for screenshots. Disable active document content. Provide worker progress, cancellation, timeout and cleanup of workers and object URLs.
- [x] Route editable text through the same review, redaction and assessment flow. Give specific recovery steps for unsupported, oversized, encrypted, corrupt, empty or unreadable files.

**Exit check** — Test valid images, selectable and scanned PDFs, rejected files, page limits and cancellation. Confirm corrections change findings and raw files are neither uploaded nor saved.

**Phase 3 verification** — 33 unit tests passed across the app. Type checking, lint and production build passed. Edge file tests passed on both development and production preview at 360px. Synthetic PNG, JPEG, WebP, selectable, mixed and image-only PDFs exercised OCR, skipped pages, page 11 omission, edits that change findings, invalid files, cancellation and a simulated timeout. The test observed only same-origin GET requests and no localStorage, sessionStorage or IndexedDB records. The password-protected PDF branch has no fixture yet. Earlier desktop and mobile smoke tests still pass.

## Phase 4 — Official verification and manual contact lookup

*Requires Phase 2. Completes FR-02 and FR-06, prompt steps B and E.*

- [x] Manually verify a small initial set of employer-owned sources. Record aliases, website, careers URL, documented recruitment domains, published fee policy, offer verification link or contact where available, scope, source URLs, review date and notes. Leave unsupported claims unknown.
- [x] Connect search and scan results. Show company presence, sender-domain match, recruiter identity and vacancy confirmation separately. Guide unlisted cases to independent careers channels without penalizing absence.
- [x] Let users confirm and copy one extracted phone, email, URL or payment identifier. Offer a separate user-initiated link to verified I4C suspect lookup/reporting guidance. Never query automatically, bypass CAPTCHA or claim unsupported checks.
- [x] Support dated, sourced, user-reported outcomes including found, no match and not checked. Explain that no match cannot establish authenticity. Keep outcomes temporary until the user opts into Phase 5 storage.

**Exit check** — Audit every published claim against its dated source. Test an exact match with an unverified recruiter, a deceptive suffix, an unknown employer and a manual no-match result.

## Phase 5 — Continuous recruitment safety tracker

*Requires Phases 3–4. Covers FR-03, prompt step D.*

- [x] Offer optional save after assessment. Explain browser-local storage and shared-device risks. Store only consented redacted summaries in IndexedDB with schema migrations and date/stage indexes. Exclude raw files and full conversations.
- [x] Support editable title and company, timestamps, next actions and stages from discovered through applied, interview, offer, onboarding and closed. Stage changes alone cannot establish legitimacy.
- [x] Manually attach scans and offer letters to a selected job. Display chronological entries, concern changes and new, repeated, unresolved, resolved or overridden findings. Deduplicate repeated warnings and keep unresolved severe findings prominent.
- [x] Record verification tasks, source, provenance, date, redacted note and resolution reason. Require evidence to resolve critical warnings. Keep personal confirmations distinct from independent evidence.
- [x] Implement rename, stage edits, confirmed deletion, clear all and sanitized local JSON export with a privacy warning. Keep no-history mode available.

**Exit check** — Start with an ordinary interview, append a mismatched offer and deposit request, repeat it, then add a clean message. Concern must escalate once and persist. Verify opt-in reload, export, deletion, clear all and zero saved history after declining.

## Phase 6 — Recovery and connected user journeys

*Requires Phases 4–5. Covers FR-05 and remaining prompt step E.*

- [x] Offer immediate recovery access from home, results, quick check and tracker. Support multiple incidents including money paid, documents shared, suspicious link clicked, credentials disclosed and suspicious offer only.
- [x] Combine and deduplicate steps. Prioritize urgent payment-provider and reporting actions, followed by relevant account protection, official password changes, activity review, evidence preservation and trusted-adult support where appropriate.
- [x] Prepare India reporting guidance for verification in Phase 8. Generate a local printable user-prepared checklist with optional dates, redacted references and non-sensitive notes. Keep it temporary unless exported. Exclude credentials, automatic filing, legal conclusions and recovery promises.
- [x] Complete Privacy/About, retention and deletion instructions, limitations and a private feedback route requiring no personal data. Cover empty, loading, cancellation, no results, error, offline and unavailable-service states throughout.

**Exit check** — Combine money paid and credentials disclosed. Verify urgent actions appear first, duplicates disappear and the printout contains no secrets or suggestion that a complaint was filed.

## Phase 7 — Quality checks and deployment preparation

*Requires all six modules. Covers NFR-01–09 and prompt step F.*

- [x] Review safe text rendering, sanitized exports, outbound protocol and host restrictions, external link protections, worker-compatible CSP and dependencies. Test pasted HTML and unsafe URLs. Inspect storage, network activity, logs and bundles for private data or secrets. Avoid third-party analytics by default.
- [x] Run type checks, lint, unit tests, scanner-to-tracker integration tests, browser end-to-end tests and a production build. Include every phase exit scenario, mobile navigation, upload failures, recovery, deletion and operation with AI disabled or unavailable. Fix defects and rerun affected tests.
- [x] Inspect mobile and desktop layouts, keyboard traversal, screen-reader labels and announcements, contrast, reduced motion and printed summaries. Verify all six modules are reachable without login.
- [x] Configure static hosting for Firebase Hosting or equivalent. Test the built app locally, including direct routes and worker assets. Write README setup, configuration, testing, build, deployment, retention, policy, source maintenance, limitations and pilot instructions.

**Exit check** — Record actual commands, results and unresolved defects. A clean setup must produce a working static build with passing tests. Keep public deployment and account creation pending explicit approval.

**Phase 4–7 verification, 27 December 2026**

- Reviewed the linked TCS, Infosys and Wipro recruitment notices and careers pages. The manual I4C links are based on indexed government pages. Direct retrieval was unreliable. Recheck availability in Phase 8. No CAPTCHA, complaint or live identifier was submitted.
- `npm test` passed 37 tests. `npm run lint`, TypeScript and `npm run build` passed. A separate clean installation from the lockfile with `npm ci --offline --ignore-scripts --no-audit` built successfully. `npm audit` reported zero known vulnerabilities. Vite reported nonblocking Lucide module directive warnings.
- Against local production preview, `npm run test:browser`, `npm run test:journeys` and `npm run test:files` passed. Covered 360px and 1280px navigation, delayed fee escalation, repeats, clean follow-ups, no-history mode, reload, edits, verification, export, deletion, recovery, printing, offline messages and local file processing. Fixed and retested a stale job display after edits.
- `npm run test:accessibility` found no automated WCAG A/AA violations on ten sampled views. Inspected mobile and print output. Live screen-reader testing, real-world accuracy, password-protected PDF fixture coverage and public hosting checks remain open for pilot review.
- Firebase Hosting configuration and [operating instructions](README.md) are ready. No accounts created or public deployment performed.
