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

## Official sources and maintenance

The [directory](../src/data/employers.json) contains 25 records with scope, sources and review dates. Records without confirmed hiring domains leave the email comparison unknown. Employer policy and visible domain matches never verify a person. Recheck the original notices before launch and periodically after launch. Remove unsupported records and update allowed hosts, regression tests and data versions together.

The [National Career Service](https://www.ncs.gov.in/) describes its fee policy. [Delhi Police guidance](https://delhipolice.mha.gov.in/StandingOrderFiles/34271_integrated.pdf#page=7) identifies the national portal and 1930 reporting route. [RBI guidance](https://rbi.org.in/commonman/images/FAME202426022024.pdf#page=34) supports prompt bank contact. The [portal](https://cybercrime.gov.in/), [identifier lookup](https://cybercrime.gov.in/Webform/suspect_search_repository.aspx), [website lookup](https://cybercrime.gov.in/Webform/suspect_search_websites.aspx) and [suspect reporting](https://cybercrime.gov.in/Webform/cyber_suspect.aspx) returned HTTP 200 with the same shell size. This does not establish that each form is operational. Check the rendered routes in India before launch. No identifier was sent and no complaint was submitted.

For hosting, follow the [README](../README.md). Verify the approved deployment's headers, PDF worker, OCR model, official links and privacy controls before announcing availability.
