# authenticjobs — Research & Competitor Comparison Report

**Event:** HyperLearningTech Winter Hackathon '26 (`https://hackathon.hyperlearningtech.in/`)  
**Build Window:** December 26, 2026 (10:00 PM IST) – December 27, 2026 (10:00 PM IST)  
**Team:** Bit by Byte  
**Registration ID:** `HLT-W26-26WPY`  
**Product:** `authenticjobs` — An online, India-focused recruitment safety **web app**

> [!NOTE]
> All competitor scores and bugs below were captured via **live browser tests** on December 26–27, 2026 without fabricating metrics.

---

## 1. Benchmark Test Case & Independent Verification

Every competitor was tested against the **same real Indian recruitment post**:

- **URL:** `https://www.linkedin.com/posts/neha-kanjar-4451a0241_hiring-wearehiring-talentacquisition-activity-7541018332611805184-1c9l`
- **Role:** Talent Acquisition Specialist (Recruitment) — Freshers & Experienced
- **Company:** Conviction HR (Mindspace, Malad West, Mumbai — Work From Office, 6 days/week w/ Saturday half-day)
- **Recruiter:** Neha Kanjar
- **Email:** `kanjarneha8.convictionhr@gmail.com`
- **Phone:** `9082610902` (10-digit Indian mobile, no `+91` prefix)
- **Payment / ID Requests:** None

### Our Independent Verdict: **Likely Real — Proceed with Caution** *(Not a scam)*

| Check | Result | Verified Evidence |
| :--- | :---: | :--- |
| Company Registration | **Pass** | *Conviction HR Private Limited* is registered with India's **Ministry of Corporate Affairs (MCA)** (`convictionhr.com`). |
| Physical Offices | **Pass** | Head office at Eureka Tower, Mindspace, Malad West, Mumbai – 400064 (`022-48152118`) and Kemp Plaza, Mindspace (`022-40045249`). |
| Recruiter Identity | **Pass** | **Neha Kanjar** is independently indexed as an HR/Recruiter associated with Conviction HR. |
| Scam Triggers in Text | **Pass** | No fee, deposit, UPI/QR, OTP, Aadhaar/PAN request, no unrealistic salary, no "selected without interview." |
| Email Domain | **Caution** | Uses `kanjarneha8.convictionhr@gmail.com` instead of corporate `info@convictionhr.com`. |
| Agency Reviews | **Mixed** | Legitimate placement firm; Justdial/Indeed show typical mass-hiring agency complaints (inconsistent follow-ups). |
| **Safe Next Step** | — | Confirm via **`info@convictionhr.com`** or **`022-48152118`** before sharing any ID documents; never pay any fee. |

---

## 2. Live Head-to-Head Test Results (All 4 Competitors)

| Tool | URL Tested | Score & Verdict | Scale | Wait Time | Login / Gate | Accuracy on Test Post | Worst Bug / Flaw Caught Live |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| **JobScamScore** | `jobscamscore.com/scan` | **`15 / 100` — Risky** | 100 = Safe | ~12.9s | **1-scan IP wall** *(free account required for more)* | **Poor** | Triple-counted Gmail penalty (`-50, -30, -24, -60`) even though its own AI summary said *"Caution."* Formatted Indian `9082610902` as US **`(908) 261-0902`**. Saved scan in `/history` returned **`HTTP 404`**. |
| **VeriJob** | `verijob.app` | **`80 / 100` → `100 / 100` — CRITICAL THREAT** | 100 = Scam | ~5.6s | Free *(Ko-fi popup blocks clicks)* | **Worst** | Triggered **`"Reddit Dm Application" (+70 pts)`** on a **LinkedIn** post. **Auto-blacklisted** Neha's real Gmail on Scan #1 so Scan #2 hit **`100/100` (`Known Scammer Id +75`)**. Displayed McAfee *"This URL flagged as malware"* ad on `linkedin.com`. |
| **LoopCV Job Scam Detector** | `loopcv.pro/tools/job-scam-detector` | **`4 / 10` — Some Red Flags** | 10 = Scam | ~2.1s | Free *(marketing CTAs)* | **Weak** | False positive **`"No company name mentioned"`** despite *"Conviction HR"* appearing 4×. No URL input field. Over-weighted Gmail as `CRITICAL`. |
| **Fake Job Detector India** *(CA Akhilesh)* | `caakhilesh.in/career/job-fraud/` | **`28 / 100` — Low risk** | 100 = Scam | Instant *(client-side)* | Free *(no login)* | **Best** | Well-calibrated, category-capped score, zero double-counting, masked Indian phone (`••••• •••••`), honest `"Not in the dataset"` + real Indian portals (`MCA`, `1930`, `cybercrime.gov.in`, `Chakshu`, `eMigrate`). *No live lookup, no community, no tracker, no recovery wizard.* |

---

## 3. 4-Criteria Feature Scorecard (Slide Criteria)

Strictly evaluated against the 4 feature criteria:
- **01. AI Job Offer Scanner** *(Must build)*
- **02. Company & Recruiter Verification** *(Must build)*
- **04. Community Scam Reporting & Alert System** *(Must build)*
- **05. Scam Recovery & Reporting Assistant** *(Strong differentiator)*

| Criteria | JobScamScore *(Live)* | VeriJob *(Live)* | LoopCV *(Live)* | Fake Job Detector India `caakhilesh.in` *(Live)* | **`authenticjobs`** *(Target)* |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01. AI Job Offer Scanner** | **Yes — Inaccurate**<br>Text, URL, 1–2 imgs (**no PDF**); `15/100 Risky` contradicts own AI | **Yes — Broken**<br>Text + URL; `80→100/100 CRITICAL` (`"Reddit DM"` on LinkedIn) | **Basic — Brittle**<br>Text only (**no URL**); `4/10` (missed company name 4×) | **Yes — Accurate**<br>Text, URL, PDF, screenshot; `28/100 Low risk`, category-capped | **Yes — Deduplicated + PDF**<br>Balanced score, LinkedIn `/posts/` + WhatsApp + PDF, 1 smart box |
| **02. Company & Recruiter Verification** | **Partial — Contradictory**<br>Found firm & recruiter, but US phone `(908)` bug, agency misclassification, careers-page contradiction | **Weak — B2B gated**<br>Conviction HR `"No Records Found"`; no `+91` / MCA lookup | **No**<br>Zero employer, domain, or recruiter lookup | **Partial — Static DB**<br>63 major Indian employers; honest `"Not in dataset"` + MCA link | **Yes — India-first**<br>Official domains + honest neutral state + MCA/CIN link + `+91` parsing |
| **04. Community Scam Reporting & Alert System** | **Yes — Broken / Gated**<br>Account-gated `/report`; `/alerts` & `/companies` exist; history returned **HTTP 404** | **Dangerous**<br>Auto-blacklisted real recruiter's Gmail in 60s (`Known Scammer Id +75`) | **No**<br>None | **No**<br>Explicitly omitted by design (unverified complaints excluded from score) | **Yes — Moderated**<br>Human-verified reports **separated from score** + `+91` / UPI / email lookup |
| **05. Scam Recovery & Reporting Assistant** | **No (US static)**<br>FTC / Equifax / Experian / IC3 text only | **No (US static)**<br>FTC / fake-cheque text only | **No (US static)**<br>FTC / SSN static FAQ only | **Partial (India static)**<br>Links `1930`, `cybercrime.gov.in`, `Chakshu`, `eMigrate` — **no interactive wizard** | **Yes — Interactive India Wizard**<br>Guided checklist (UTR/UPI, screenshots, chat export) + `1930`, `cybercrime.gov.in`, bank freeze, UIDAI Aadhaar lock |

---

## 4. Overall Capability Matrix (README Scope vs. Market)

| Capability | Fake Job Detector India | JobScamScore | VeriJob | LoopCV | **`authenticjobs`** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Text & URL analysis | Yes | Yes | Yes | Text only | **Yes (1 smart box)** |
| Screenshot / Image OCR | Yes *(browser `TextDetector`)* | Yes *(1–2 imgs)* | — | — | **Yes** |
| Direct PDF offer-letter upload | Yes *(real-text PDF)* | — | — | — | **Yes** |
| LinkedIn `/posts/...` context handling | Partial | Poor *(false Risky)* | Broken *(80→100)* | No URL | **Yes** |
| Indian `+91` phone parsing & masking | Yes *(masked)* | Buggy *(US format)* | Missed | Missed | **Yes** |
| Deduplicated / category-capped scoring | Yes | — | — | — | **Yes** |
| Official Indian employer directory | 63 large firms | Partial *(US-heavy)* | B2B-gated | — | **Yes** |
| Post-application safety tracker | — | — | — | — | **Yes** |
| Before You Pay / Share guard | Static notes | — | — | — | **Yes (interactive)** |
| WhatsApp-shareable verdict card | — | — | Share link only | — | **Yes** |
| Regional language (Hindi + English) | — | UI labels only | — | — | **Yes (India guidance)** |
| Interactive India recovery wizard (`1930`) | Static links | US links | US links | US links | **Yes** |

---

## 5. UX, Error-Handling & India-Context Simplifications

| Area | Competitor Problems Observed Live | `authenticjobs` Simplification |
| :--- | :--- | :--- |
| **Access / Rate Limits** | JobScamScore blocks shared/CGNAT IPs (Jio/Airtel/campus Wi-Fi) with `HTTP 429` (*"1 free scan per device"*) on the very first attempt. | **No login wall** for core scanning; rate-limit gracefully per session/token instead of raw IP. |
| **Input Friction** | JobScamScore forces manual `Job Title` + `Company` + 50-char min even on screenshots; VeriJob requires 100+ chars & URL together. | **Single smart input box** (paste text/URL or drop image/PDF) with auto-extraction. |
| **Error Recovery** | JobScamScore flashes `"Analyzing…"` for 1s, resets the active tab, wipes the pasted URL, and stacks 3 duplicate error banners. | Check limits upfront, **preserve user input** on error, show 1 clear message + manual fallback. |
| **Report Readability** | JobScamScore has 12 verbose accordions (~13.9k chars) with conflicting labels (`Safe/Caution/Risky` vs. `Lower Risk/Caution/High Risk`). | **1 crisp Verdict Card**: Score + consistent 3-tier pill (**Safe / Caution / High Risk**) + Top 3–5 findings + **Next 3 Practical Actions**. |
| **Scoring Integrity** | VeriJob auto-ingests unverified scans into its Threat Intel DB, creating a self-poisoning false-positive loop (`80 → 100/100`). | **Never auto-blacklist** from a single scan. Separate **moderated community reports** from the deterministic score. |
| **Data Privacy & Cleanup** | JobScamScore has no delete-scan button, no export, and `/history/<id>` gave `HTTP 404`. | Mask sensitive numbers in public views, never store Aadhaar/PAN/OTP, provide **1-click Delete** and reliable saved history. |
| **India Recovery** | JobScamScore, VeriJob, and LoopCV point victims to FTC, Equifax, SSN, and US fake-cheque tips. | Built-in **India recovery assistant**: `1930`, `cybercrime.gov.in`, `Sanchar Saathi Chakshu`, bank freeze, UIDAI Aadhaar lock. |

---

## 6. Detailed Field Notes per Competitor

### A. JobScamScore (`jobscamscore.com`)
- **Strengths:** Strong extraction (parsed Conviction HR, Neha Kanjar, Gmail, Mumbai location, LinkedIn/Naukri/Freshersworld/Shine/Jobaaj mirrors in ~12.9s); UI language menu includes Hindi.
- **Confirmed bugs & contradictions:**
  - `HTTP 429` (`x-ratelimit-limit: 1`, `x-ratelimit-remaining: 0`, retry ~3h 18m) blocked the first anonymous scan on a shared IP.
  - Score **`15/100 (Risky)`** directly contradicted its own AI summary (*"best classified as caution rather than risky"*).
  - Self-contradictions: Careers page marked both `✓ listed` and `-15 NOT listed`; Location marked both `✓ Match` and `cannot verify`; Phone extracted yet flagged `messaging app only (no email/phone)`.
  - Wrongly labeled internal Conviction HR TA hiring as *"undisclosed client company."*
  - Usage counter stuck at `0 / 140` (contradicts advertised `100/month`).
  - Saved scan detail page (`/history/6b302839bdbd00b3f55fc95d`) returned **`HTTP 404`** with React hydration errors `#418` and `#423`.
  - No PDF upload, no export, no WhatsApp share, no delete button.

### B. VeriJob (`verijob.app`)
- **Strengths:** Fast scan (~5.6s), strong technical URL/homoglyph/redirect forensics concepts, public domain dossier pages.
- **Confirmed bugs & contradictions:**
  - `Website / Link` mode scored **`80/100 (HIGH THREAT / DANGER)`** on `linkedin.com`.
  - Misattributed signal: **`"Reddit Dm Application" (+70 pts)`** fired on a LinkedIn post because it said `"You can also DM directly"`.
  - **Self-reinforcing poisoning bug:** Scan #1 automatically added `kanjarneha8.convictionhr@gmail.com` to Threat Intel DB as *"1 confirmed scam report."* Scan #2 (text-only) triggered **`Known Scammer Id (+75 pts)`** and hit **`100/100`**.
  - `linkedin.com` jumped into the homepage `LIVE` ticker as `Flagged` with a McAfee partner ad claiming *"This URL flagged as malware."*
  - Ko-fi `$3` popup intercepted clicks over the verdict; homepage counters fluctuated wildly across loads (`185` → `2,044` → `1,302` → `892`).
  - Did not parse Indian phone `9082610902` despite placeholder claiming phone checks; US FTC / fake-cheque recovery links.

### C. LoopCV Job Scam Detector (`loopcv.pro/tools/job-scam-detector`)
- **Strengths:** Free, zero login, fast (~2.1s client-side), clean layout.
- **Limitations:**
  - Text-only (cannot fetch URLs, no screenshot/PDF upload, zero network verification).
  - False positive **`"No company name mentioned"`** even though *"Conviction HR"* appeared 4× in the text + hashtag.
  - Reported **`Positive Signs Found: 0`** despite Mumbai office address, clear work schedule, and detailed responsibilities.
  - Over-weighted Gmail as `CRITICAL`; ignored Indian mobile `9082610902`; US FTC/SSN static FAQ only.

### D. Fake Job Detector India (`caakhilesh.in/career/job-fraud/`)
- **Strengths:** Best calibration (**`28/100 — Low risk`**), deterministic category-capped formula (no double-counting), auto-extracted Gmail, masked Indian phone (`••••• •••••`), real-text PDF support, transparent methodology, strong static India links (`MCA`, `1930`, `cybercrime.gov.in`, `Sanchar Saathi Chakshu`, `eMigrate`).
- **Gaps:** Offline-only (cannot verify live URLs, WHOIS, or companies outside its 63-employer dataset); no community reporting or `+91`/UPI lookup (omitted by design); no post-application tracker; no interactive recovery assistant; minor wording quirk (*"Contact only through a personal mobile number"* despite email/DM/office listed).

---

## 7. Hackathon Scoring Rules (Reference)

- **Structure:** 12 fixed 2-hour rounds (Dec 26, 10:00 PM – Dec 27, 10:00 PM IST)
- **Qualifying commit:** Genuine commit with **26+ changed lines**
- **Points:** Basic (1), Standard (2), Feature (3), Advanced (4), Major (5)
- **Caps:** 5 credited commits / 15 contribution points per round (max 60 commits / 180 contribution points)
- **Active-round milestones:** 3→+3, 5→+5, 7→+7, 9→+9, 12→+12 (**max +36 bonus, 216 total**)

---

## 8. `authenticjobs` Build Priority & Future Scope

### Core Features (Hackathon Scope)
1. **Universal Job & Recruiter Message Scanner** — 1 smart box (text, LinkedIn/job URL, screenshot, PDF), category-capped deduplicated score, inline highlighted evidence.
2. **Official Company & Offer Letter Verification Directory** — verified Indian employer domains, careers URLs, no-fee policies, honest neutral state + MCA link.
3. **Continuous Recruitment Safety Tracker** — track hiring stages & follow-up messages after applying.
4. **Before You Pay / Before You Share Guard** — 30-second interactive checkpoint for fees, UPI, OTP, Aadhaar/PAN.
5. **Suspicious Contact Lookup & Moderated Community** — search `+91` numbers, emails, domains, UPI IDs (never auto-poisoning the score).
6. **Interactive India Scam Recovery & Reporting Assistant** — guided post-scam wizard + evidence checklist + `1930`, `cybercrime.gov.in`, `Chakshu`, UIDAI Aadhaar lock.

### Future Scope
- **ML Model** (regional-language / Hinglish scam pattern classification trained on verified reports)
- **Browser / WhatsApp Extension Tool** (1-click inline checks)

---

*UI/UX Design Note:* Both generic SaaS/bento and warm editorial risograph prototypes were explored in scratch outside the repo; the final visual direction is pending a real reference site chosen by the team before coding begins.
