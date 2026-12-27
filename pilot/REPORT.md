# AuthenticateJobs pilot readiness · 27 December 2026

**Release decision — hold public deployment.** The current evidence supports local regression testing. An independent evaluation, human accessibility review and participant feedback are outstanding. No public accounts or deployment were created.

## Reproducible engineering evaluation

Run `npm run evaluate` for the [20 development examples](scenarios.json) and `npm run evaluate -- pilot/holdout.json` for the [10 follow-up examples](holdout.json). Both sets are synthetic English examples created during implementation. Each timeline contributes one final decision. Each message contributes to check counts.

| Set | First run | Findings | Rerun with rules 1.4 |
| --- | --- | --- | --- |
| Development | 19/20 matched | “No interview fee” was mistaken for skipping an interview. The process rule now excludes fee wording. | 20/20 |
| Follow-up | 9/10 matched | “Tell us the code sent to your mobile” was missed. Rule 1.4 recognizes this request while retaining warning and reference-code tests. | 10/10 |

After the fixes, both sets are regression examples. Do not use the reruns as an independent accuracy estimate. The initial follow-up run missed 1 of 5 expected warnings and flagged 0 of 3 clear examples. Two additional cases were deliberately underspecified.

### Final regression counts

| Category | Matched decisions | Missed / expected warnings | False warnings / clear cases | Insufficient information | Unknown / applicable checks |
| --- | --- | --- | --- | --- | --- |
| Payment | 6/6 | 0/3 | 0/3 | 0/6 | 34/60 |
| Credentials | 6/6 | 0/3 | 0/3 | 0/6 | 29/60 |
| Employer | 6/6 | 0/3 | 0/1 | 2/6 | 31/63 |
| General context | 6/6 | 0/1 | 0/2 | 3/6 | 42/60 |
| Later-stage messages | 6/6 | 0/5 | 0/1 | 0/6 | 85/150 |
| Total | 30/30 | 0/15 | 0/10 | 5/30 | 221/393 |

A warning means High concern or Caution. Exact matches also distinguish these levels. Clear means no major warning signs detected, with no authenticity guarantee. Unknown checks include missing employer, vacancy and identity evidence. These text results exclude OCR. The separate browser fixtures check English image extraction, encrypted-file rejection and whether a fee embedded in an image on a text page is recovered with full-page OCR. They do not measure OCR accuracy on real documents.

## Independent pilot protocol

1. Recruit willing job seekers and placement staff through an authorized coordinator. Do not collect credentials, full conversations, identifying documents or live payment details. Use redacted material or approved scenarios. Keep original private records outside the workspace.
2. Have independent reviewers label cases before showing them the output. Record the independent ground truth separately from the expected warning level. Resolve disagreements or retain them as ambiguous. Freeze the rules version and keep the evaluation set separate from tuning.
3. Save anonymized cases locally under the ignored `pilot/private/` directory. Use the same JSON layout as the examples. Each row contains a category, expected level (`high`, `caution`, `unknown` or `clear`) and a single message or chronological array. Run `npm run evaluate -- pilot/private/cases.json`. Only aggregate counts and mismatch indices are printed. Exclude examples from public hosting.
4. For screenshots and offers, first assess a reviewed transcription. Then evaluate the extracted text separately. Record transcription errors, missed pages, corrected decisions and timeouts without storing the uploaded files. Report denominators by format and category.
5. Observe participants checking a sender, adding a later fee to an existing job, declining to save, deleting a record and preparing a recovery checklist. Ask what they would do next and whether a domain match or no-match result proves safety. Record correct next actions and misunderstandings. Privacy → Private feedback creates a local JSON file with preset choices for topic, perspective and clarity. A participant can hand that file to the coordinator privately. Nothing is transmitted by the app.
6. Walk through the same tasks with a screen reader and keyboard on target devices. Listen for progress, validation errors, results and timeline changes. Test high zoom and printed summaries. Document device, browser, assistive technology and any blockers.
7. Review false reassurance and misleading warnings first. Record fixes, new version and results on fresh independent cases. Obtain explicit approval for a named hosting project before public deployment.

## Deep Scan evaluation · 27 December 2026

**Release decision — hold public deployment.** The expanded report passes its engineering checks. Public release still needs independent labeled cases, participant comprehension results, a live screen-reader walkthrough, a named hosting target and explicit approval. A local hackathon demo with live Tavily research is supported and documented in the [README](../README.md).

### Development cases

`npm run evaluate:deepscan` runs [14 synthetic cases](deepscan-cases.json) through the full Deep Scan report. Ten have complete live-style research, three have interrupted research and one has none. The developer wrote and labeled them while building, so they are regression examples, not an accuracy estimate.

| Measure | Result |
| --- | --- |
| Matched decisions | 14/14 |
| False reassurance (expected warning, reported clear) | 0 |
| False alarms (expected clear, reported warning) | 0 |
| Missed expected warnings | 0 (one harness bug fixed: grouped contact findings now count as personal or domain) |
| Source errors (research claims without an HTTPS source) | 0 after adding a source to two curated contact fixtures |
| Duplicate listings (copies split into extra groups) | 0 |
| Unknown / applicable checks | 86/265 |
| Unsupported summary claims | 0 |
| User comprehension | Not measured. Requires the protocol below |

The earlier text sets still pass: `npm run evaluate` matches 20/20 and `npm run evaluate -- pilot/holdout.json` matches 10/10 under decision policy 2.0.

### Live research measurements

| Measure | Result |
| --- | --- |
| Latency, fresh scan with a role | 2.3–2.9 s, median 2.4 s (TCS, Wipro, Conviction HR) |
| Tavily credits per fresh scan | 3 |
| Cached repeat without a role | about 3 ms, 0 credits, kept after restart |
| Cache freshness | Employer facts expire after 7 days; expired facts are shown as Expired if the provider fails |
| Provider failures in live runs | 0 of 3 fresh scans. Missing key, timeout, quota and partial failures are covered by tests |
| Live spend so far | 45 counted calls of the 600 demo cap |

Earlier live runs found and fixed four issues: RDAP rejected requests without a user agent, shared first words matched unrelated companies, personal LinkedIn profiles appeared as listings, and office cities came from unrelated snippet text. Known limits: snippets can name related entities (Infosys BPM for Infosys), title matching is word-based, and Tavily's index can miss pages or include old ones.

### Extended protocol for Deep Scan

Follow the independent pilot protocol above, with these additions:

1. Prepare cases in the format of `deepscan-cases.json` under `pilot/private/`. Independent reviewers label the expected level and expected warning rules before seeing any output. For live-research cases, record the research fixture or run date with the label.
2. Include complete, interrupted (`"research": "interrupted"`) and research-off cases. Include real employers being impersonated, unlisted employers, similar names, syndicated listings, different-city listings and allegation-only alerts.
3. Run `npm run evaluate:deepscan -- pilot/private/cases.json`. Only aggregate counts and mismatched case IDs are printed. Review false reassurance first, then missed warnings, source errors, duplicate listings and unsupported summary claims.
4. For comprehension, ask participants after each report: what is the strongest reason, does a matching domain prove the recruiter is genuine, what does “Evidence quality Good” mean next to High concern, and what would you do next. Record correct answers and misunderstandings with Private feedback.
5. Repeat the screen-reader walkthrough on the report, consent preview, similar-name choice, ranked next steps and recovery handoff. Include withdrawing consent and cancelling research.

## Official sources and maintenance

The [directory](../src/data/employers.json) contains 25 records with scope, sources and review dates. Records without confirmed hiring domains leave the email comparison unknown. Employer policy and visible domain matches never verify a person. Recheck the original notices before launch and periodically after launch. Remove unsupported records and update allowed hosts, regression tests and data versions together.

The [National Career Service](https://www.ncs.gov.in/) describes its fee policy. [Delhi Police guidance](https://delhipolice.mha.gov.in/StandingOrderFiles/34271_integrated.pdf#page=7) identifies the national portal and 1930 reporting route. [RBI guidance](https://rbi.org.in/commonman/images/FAME202426022024.pdf#page=34) supports prompt bank contact. The [portal](https://cybercrime.gov.in/), [identifier lookup](https://cybercrime.gov.in/Webform/suspect_search_repository.aspx), [website lookup](https://cybercrime.gov.in/Webform/suspect_search_websites.aspx) and [suspect reporting](https://cybercrime.gov.in/Webform/cyber_suspect.aspx) returned HTTP 200 with the same shell size. This does not establish that each form is operational. Check the rendered routes in India before launch. No identifier was sent and no complaint was submitted.

For hosting, follow the [README](../README.md). Verify the approved deployment's headers, PDF worker, OCR model, official links and privacy controls before announcing availability.
