# AuthenticateJobs

Local English recruitment screening MVP. See the [release decision and pilot protocol](pilot/REPORT.md). Run `npm ci` then `npm run dev -- --host 127.0.0.1`. Tested on Node 26.13.0. No keys or account required.

Run `npm test`, `npm run lint` and `npm run build` (includes type checking). For browser checks, keep the dev server on port 5173 and run `npm run test:browser` with Microsoft Edge installed.

## Assessment policy v1.4

The scanner applies English patterns in src/domain/scan.ts and reads severity explanations and advice from src/data/rules.json. Update the rules version and regression tests when changing behavior.

- A credential request or apparent recruitment payment takes precedence over moderate findings and missing evidence. An unusual domain, sensitive document request and time pressure in the same scan also trigger High concern while unresolved. Other findings trigger caution. Only the first matching excerpt per rule appears.
- With no findings, a message needs at least 45 trimmed characters and a recognized recruitment term to show no major warning signs. Otherwise information is insufficient. This heuristic cannot authenticate a job.
- Nearby negation, warnings, employer pay and official exam wording can suppress matches. Mixed intent, unusual spelling, quotations and ambiguous roles can cause misses or false alarms. Only a few look-alike patterns are recognized. Confirm extracted details during review. Explicit employer labels take priority over inferred names. Address strings alone cannot select an employer. Sparse inputs leave unmatched text checks unknown.
- Completed checks include concerns and checks with no issue observed. Unknowns remain in the denominator. Inapplicable checks are excluded. Domain comparison covers visible addresses against listed hiring domains. It cannot establish sender identity, page contents or a vacancy.
- Inputs stay in tab memory. Clear or reload to discard them. Only a user-selected official link should leave the app. Only explicitly saved summaries persist. See the directory review procedure below.

See [path.md](path.md) for remaining scope and release gates.

## Deep Scan

**Run Deep Scan** builds one report from local rules, the employer directory and optional public research ([report model](src/domain/report.ts), [report page](src/pages/Report.tsx)). The default build has research turned off. Its reports are marked Deep Scan incomplete, and external checks show Not checked.

To try research with simulated fixtures, open two terminals. Run `npm run research:server` in the first and `npm run dev:research` in the second. The second command starts Vite with `VITE_RESEARCH_URL=/api/research` and proxies `/api` to port 8787 (`RESEARCH_PORT`). The fictional employers are Northwind Talent (vacancy `NW-2041` or a Talent Acquisition role matches a listing), Harborline Logistics (conflicting sources), Partial Data Co, Slowbridge Systems (timeout) and Quota Example Co. Any other name returns no matches.

Before anything is sent, the consent preview shows the exact JSON. It contains only the employer, role, city and vacancy ID. Server settings come from environment variables: `RESEARCH_PROVIDER` (only `simulated` runs), `RESEARCH_PAID_CALLS`, `RESEARCH_PER_SCAN_CALLS`, `RESEARCH_MONTHLY_CALLS`, `RESEARCH_RATE_PER_MINUTE`, `RESEARCH_TIMEOUT_MS`, `RESEARCH_CACHE_DAYS`, `RESEARCH_ALLOWED_ORIGINS` and `RESEARCH_TRUST_PROXY`. Keep provider keys in the server environment. Never put them in `VITE_` variables. Run `npm run test:deepscan` with Edge installed. It starts both servers on free ports. See [path.md](path.md) Phase 11 for the recorded limits.

## Local file scanning

Choose Scanner → File. The browser reads PNG, JPEG, WebP and PDF files up to 10 MB. PDF.js reads selectable text from up to ten pages. English Tesseract OCR runs on screenshots and, with consent, pages without selectable text. For images embedded on pages with selectable text, enable Also read images on PDF pages with text before choosing the file. This can duplicate text. Review it before scanning. Check the editable preview carefully, especially amounts and contact details. The preview discloses skipped pages and truncation at 30,000 characters.

Vite copies the English model, core and worker from installed packages to the generated public/ocr directory. Serve the complete dist directory at the site root. A first OCR scan needs the local server to supply these assets. There is no external OCR API or raw file storage. Reading times out after two minutes per processing stage, excluding the OCR decision. File and rendering limits are in src/domain/files.ts.

Run `npm run test:files` with Edge and the dev server running on port 5173. Set APP_URL to the local preview origin to test the production build.


## Employer and contact checks

The [directory](src/data/employers.json) now contains 25 sourced employers. Missing email domain information remains unknown. The three initial India records were reviewed on 27 December 2026 against [TCS](https://www.tcs.com/careers/india/recruitment-fraud-alert), [Infosys](https://www.infosys.com/careers/apply/recruitment-fraud-alert.html) and [Wipro](https://careers.wipro.com/content/Fraud-Awareness/?locale=en_US). Use the employers’ alert pages to locate current offer validation routes. Hiring domains are compared separately from web hosts. A visible address is not proof of sender identity.

Before launch and periodically after, inspect each employer’s careers page and recruitment notice. Record the specific source, scope and actual review date in src/data/employers.json. Never infer email domains from website addresses. Update the host allowlist in src/components/Official.tsx when required, retire unsupported claims and increment the directory version. Recheck the [I4C repository](https://cybercrime.gov.in/Webform/suspect_search_repository.aspx), [website search](https://cybercrime.gov.in/Webform/suspect_search_websites.aspx), [reporting route](https://cybercrime.gov.in/Webform/cyber_suspect.aspx) and [national portal](https://cybercrime.gov.in/). Direct links may be unavailable. Test them in India before the pilot. Never automate the search or CAPTCHA. Payment identifiers support copying only.

## Private jobs and recovery

After assessment choose Save to tracker and specify a new or existing job. Only Save on this device writes the summary. IndexedDB database jobshield v1 indexes jobs by updatedAt and stage. Add future migration steps under onupgradeneeded. Repeated warnings share a rule ID. Later clean scans cannot clear open warnings. Record a redacted source and reason for resolution. Evidence is self-reported and cannot be authenticated by the app. A new occurrence reopens the warning.

Browser storage is not separately encrypted. Avoid personal details in labels and notes. Filtering cannot remove every secret. Anyone using this browser profile may see saved records. Delete one job or clear all in Tracker. Clearing site data also removes local records. There is no server backup or sync. Protect or remove downloaded JSON, printouts and clipboard copies separately.

Recovery choices are temporary. The printable plan uses preset notes and reference labels to avoid collecting sensitive details. No automatic report or feedback is sent. Privacy → Private feedback downloads a file of preset topic, perspective and clarity choices for optional private sharing with a pilot coordinator.

## Production checks and hosting

1. In a clean checkout run `npm ci`, `npm run lint`, `npm test`, `npm audit` and `npm run build`. The build includes TypeScript checks.
2. Run `npx vite preview --host 127.0.0.1 --port 4173`. In a separate PowerShell window set `$env:APP_URL="http://127.0.0.1:4173"`. Run `npm run test:browser`, `npm run test:files`, `npm run test:journeys` and `npm run test:accessibility` with Edge installed. Browser tests use isolated profiles and synthetic data. Check keyboard focus, screen reader output and print layout manually as well.
3. Serve only dist at the origin root over HTTPS. Routes use fragments such as /#tracker and /#recovery. Review and results are session-only. Keep the CSP in index.html and firebase.json aligned. No environment credentials, analytics or AI endpoint are needed. Confirm local PDF and OCR workers load under the deployed headers.
4. Public deployment requires explicit approval. After approval, use an authorized Firebase CLI session and run `firebase deploy --only hosting --project YOUR_PROJECT_ID` against the reviewed dist directory. No project is linked here. Smoke-test official links, mobile flow, deletion and file processing after deployment.

Run `npm run test:preview` after building to run all Edge suites against a temporary loopback server that closes automatically. Use `npm run evaluate` and `npm run evaluate -- pilot/holdout.json` for the two synthetic sets. See [pilot evidence](pilot/REPORT.md) for interpretation and private input format.

## Pilot checklist

- Reconfirm official reporting guidance including 1930 and the portal with current Indian government sources. Review [RBI fraud reporting guidance](https://rbi.org.in/commonman/images/FAME202426022024.pdf). Check the contact links without sending test complaints.
- Use independently labeled English cases covering ordinary outreach, impersonation, later fees, credential requests and ambiguous evidence. Track misses, false warnings and unknown checks per category. Do not infer accuracy from synthetic regression tests.
- Observe placement staff and job seekers completing verification and recovery tasks. Record whether the next action was clear. Collect no private messages. Review accessibility with assistive technology and evaluate OCR errors on varied layouts.
- Version rule and guidance changes, repeat regression checks and record the release decision in path.md. Additional languages and AI remain outside this build.
