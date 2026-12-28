# Private community reporting

Use a single Node 24.21 or newer server with a durable private local volume. SQLite stores all records and encrypted evidence together. No Firebase database, research provider, object bucket or paid service is required. Static hosting still runs local scans. Community requests require the Node routes on the browser's origin. A static build served from Firebase alone cannot save or check reports.

## Local setup

In PowerShell from the repository root, use a private terminal with recording disabled.

```powershell
npm ci
npm run build
$private = Join-Path $HOME 'AuthenticateJobs-private'
New-Item -ItemType Directory -Path $private -Force
$settings = Join-Path $private 'community.env'
Copy-Item -LiteralPath .env.community.example -Destination $settings -ErrorAction Stop -Confirm
Join-Path $private 'community.sqlite'
npm run community -- init
```

Copy the template only on first setup. Never overwrite working settings. Restrict this directory to the service identity and trusted administrators using filesystem ACLs. The directory must exist outside the checkout and static root. Use a fresh test path for each sandbox. The last command prints a **new** random moderator password once along with three environment settings. Store the password in a password manager. Edit the private community.env, setting COMMUNITY_DB to the absolute SQLite path printed above and replacing the three empty settings with the generated lines. Preserve the full Argon2id string including dollar signs. Do not copy the plaintext password into the file. Keep separate HMAC and encryption secrets, each 32 random bytes in hex. Do not use VITE_ names, pass passwords as arguments or capture setup output in logs.

```powershell
node --env-file="$settings" server/community/manage.mjs migrate
node --env-file="$settings" server/index.mjs --serve dist
```

Open http://127.0.0.1:8787/ and sign in at /#moderation with the generated password. The default build keeps online research off. For hot reload, start the same server without --serve and set COMMUNITY_ORIGIN to http://127.0.0.1:5173 before starting it. Use npm run dev -- --host 127.0.0.1 in a second terminal. The existing Vite proxy forwards requests to port 8787. Never set the origin to a wildcard. For the existing research demo, independently configure its server settings and use dist-demo instead. Keep tests on synthetic data with simulated research.

Run `npm test` and `npm run build`, then `npm run test:community` on a machine with Edge installed. The last command starts a loopback server with random credentials and a temporary private database, runs independent Playwright contexts against dist and removes the test directory. `npm run test:preview` and `npm run test:deepscan` cover the existing app.

## Two-browser walkthrough

1. In A scan “Recruiter jobs@example.test asks for a registration fee. Pay via UPI demo42@upi. Official support support@example.test.” Select Report suspicious recruitment. Choose only the recruiter and payment recipient, confirm their roles, select the fee category and describe the request. Review, confirm and save the private receipt. Leave support unselected. The automated test also exercises a mistakenly included support address.
2. In an isolated B scan “A different employer invited me. Email jobs@example.test. Payment address UPI demo42@upi.” Skip first, then select both and check. A pending report gives no match.
3. In a separate moderator session open the report. Review the context and any related incidents. Select only the two supported identifiers, record a specific reason and approve. Sign out when finished.
4. Check again in B. Two identifiers point to one reviewed report. Submit a correction. In Disputes open the linked report, uncheck one address and approve the remaining selection with a reason. Check again. Recheck the suspended address to reinstate it or permanently remove it with a reason. Resolve the correction separately. For a sole contact, suspend the whole report during review.
5. In A open /#community, choose Use a receipt and confirm withdrawal. B's next check should have no matches. Stop the server with B's tab still open and retry. Local results remain available.

## Privacy and operations

* Reviewers see decrypted contact values to compare them with the submitted context. Claims, evidence, dispute text and decision reasons use Node authenticated AES-256-GCM encryption with fresh random nonces. Receipt secrets and idempotency keys are client-generated random 256-bit values. The database keeps SHA-256 digests and a keyed payload fingerprint. Matching uses a versioned HMAC-SHA-256 over the type and canonical value. Only lookup responses are public. The scanner never adds them to its saved report model. Reporter drafts and secrets disappear on closing the form or reloading. A lost receipt cannot be recovered.
* Configure one trusted moderator and cover the review queue before enabling intake. The server rejects moderator requests without a provisioned Argon2id hash. Password rotation uses init again, replacing **only** the password hash. Restart to revoke all sessions. In-memory sessions expire after 30 minutes. The production cookie is Secure, HttpOnly, SameSite Strict and host-only. HTTP is for loopback testing only. Protect the admin browser and close it after logout. There is one moderator identity and no per-staff attribution.
* Terminate HTTPS on a trusted proxy. Forward only the same-origin API paths to Node. Restrict direct backend access, disable body, cookie, query and header logging and suppress error payloads, analytics, session replay and CDN caching. Enforce upstream connection and body limits. Set COMMUNITY_TRUST_PROXY=1 only if the proxy overwrites X-Real-IP with the actual client address. The research proxy flag is independent. The server accepts JSON POST only, validates exact Origin and requires a custom header with no cross-origin permission. All community responses are no-store.
* Limits in the template are per network address per minute. A lookup consumes one unit per supplied identifier. A short-lived in-process map stores digests of addresses, with expired buckets discarded on subsequent requests. Restarts reset counters. Network sharing can throttle unrelated users. Anonymous queries can be probed and anonymous reporters cannot establish independent people. Monitor aggregate traffic and review disputes. Adjust limits, shared host exclusions (comma separated lowercase ASCII hosts in COMMUNITY_EXCLUDE) and moderation capacity before launch.
* Pending reports have no influence. Approval requires supporting material and individually selected contacts. Exact repeats of the same typed contact set, category, date and normalised context with matching images cannot both be approved. Related records sharing contacts are shown for manual comparison. Mark repeated incidents duplicate even if fields or files changed. A shared number alone is insufficient. A reviewed warning does not prove fraud, identity, employer involvement or independence. There is no periodic refresh of open results. A new check queries current eligibility in one transaction.
* Set COMMUNITY_UPLOADS=0 to disable new screenshots while keeping text intake. Files are decoded and re-encoded as lossless WebP and stored under random keys in encrypted SQLite blobs. No staged upload directory exists. Failed transactions leave no objects. Access requires a moderator session and creates an audit event. Local OCR and pattern checks can miss sensitive information. Reviewers must treat submitted content as untrusted.
* The implementation follows the OWASP [File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) cheat sheets.

## Retention and recovery

Schedule this idempotent command daily with the same private settings, absolute paths and service identity. Monitor its exit code.

```powershell
node --env-file="$settings" server/community/manage.mjs cleanup
```

The template holds product defaults in UTC days. Pending reports expire at 30 days and reviewed reports at 180 days from submission. Evidence expires at 30 days after first review, capped at 60 days from submission and always bounded by its parent. Withdrawal deletes the report text, images and links immediately. A withdrawal status and associated audit history remain for up to 30 days or earlier parent expiry. Corrections expire after 60 days, shortened to at most 30 more days when resolved. Cleanup removes expired parents, dependent audit records, private text, evidence and unreferenced identifiers. Deadlines are enforced on reads before cleanup. Stored deadlines change on qualifying transitions, not retroactively on restart. Choose retention, backup handling and a process for complaints before collecting real material.

Startup and migrate run server/community/001.sql transactionally on a fresh database and check SQLite user_version and a key verifier on reopen. Missing configuration or a key mismatch leaves the service unavailable. Before changing code, stop writes and take an encrypted consistent offline backup including settings stored separately. Restore the previous database, matching keys and code as a unit for rollback. No automatic backups are made. If backups are enabled externally, bound retention (for example seven days), protect access, honour withdrawals before resuming service and run cleanup after any restore. A restore that cannot reconcile withdrawals must stay offline.

The v1 key format supports a single active key pair. Changing either secret in place makes old data inaccessible. To rotate with this release, stop new intake at the proxy, leave status and withdrawal available, allow all retained material to expire, run cleanup and verify empty tables. Provision a fresh database path with new secrets, migrate, switch over and securely retire the old database and any backups on schedule. For suspected key exposure, disable the API immediately and follow incident response procedures. Online re-keying is outside this release.

## JSON contract

All paths use POST with Content-Type application/json and X-AJ community. Browser requests supply Origin. No secrets or record contents go in URLs. See src/domain/community.ts for strict shared schemas and code-to-label maps, server/community/api.mjs for moderator input schemas and src/pages/Moderation.tsx for response parsing. Bodies are limited to 32 KiB except reports at 8,500,000 bytes. Errors are numeric JSON error codes with matching HTTP status. Retry throttled calls after a minute and reload stale moderator records on 409.

| Under /api/community/ | Input | Success |
| --- | --- | --- |
| policy | Empty object | Retention day counts and uploads availability |
| reports | key, secret (64 hex each), contacts (1–10 type/value/role triples), category, company, channel, date (local ISO day or empty), offset (JS timezone minutes), description, excerpt, images (0–2 base64 image strings), confirmed true | ok true, initially pending |
| check | contacts (1–10 type/value/id triples, short alphanumeric ids) | total distinct reports and results with first id per canonical contact, status checked or excluded, count, categories, UTC month YYYY-MM or null |
| reports/status and reports/withdraw | secret | status only |
| disputes | key, type, value, reason, context | ok true regardless of prior reports |

Types are phone, email, host and upi. Report images accept actual PNG, JPEG or WebP up to 3 MiB per image, 16 million decoded pixels and 3 MiB after sanitisation. Retry submissions with the original complete body. Reusing a key for changed material returns 409 during retention.

Under /api/admin/community/ login accepts password and logout takes an empty object. Queue takes page (zero-based), status and category (empty for all) and disputes (boolean), returning 20 summaries per page. Detail takes id and disputes, returning private context, links, related records, image keys and history. Evidence takes object and returns image as base64 WebP. Decide takes id, revision, status, approved (identifier IDs, empty for non-approval) and reason. Remove takes id, revision, identifier and reason for a suspended link. Resolve takes dispute id and reason. Mutations return ok true. Reasons require at least 12 letters or digits. Stale revisions, terminal states and unsupported transitions fail without modifying records.
