# AuthenticateJobs

An India-focused web app that helps job seekers, especially freshers, check a job offer before they reply, pay or share documents.

**Live demo:** https://authenticjobs-bitbybyte.onrender.com/
(free hosting: the first visit can take about a minute)

**Presentation:** [AuthenticateJobs-Hackathon.pptx](docs/AuthenticateJobs-Hackathon.pptx)

Built for [HyperLearningTech Winter Hackathon '26](https://hackathon.hyperlearningtech.in/) by team **Bit by Byte** (`HLT-W26-26WPY`).

## Problem

Job seekers in India face impersonated recruiters, look-alike domains, "registration fee" demands and early requests for Aadhaar, PAN, bank details or OTPs. Most tools check only the job advertisement and leave the candidate alone after that.

## Features

- **Scan** a pasted message, a job link, a screenshot or a PDF. Files are read in the browser.
- **Plain result:** a verdict, a risk meter, the warning signs and what to check yourself.
- **Public research** (optional, with consent): company website and careers page, similar listings, scam alerts, AmbitionBox and Glassdoor ratings, and related LinkedIn posts.
- **Posted by:** what the poster's public profile and posts say about their job. This is self-reported.
- **Share** a short verdict on WhatsApp or save an evidence record.
- **Before you pay or share,** a private **job tracker** and **recovery steps** with official reporting routes.
- **Community reports:** report a suspicious contact. A moderator reviews it before others can match it.
- **WhatsApp scanner:** send a message to a Twilio number and see the analysis on a live dashboard.

## Screenshots

| Home | Result |
| --- | --- |
| ![Home page](docs/screenshots/desktop-01-home.webp) | ![Result for a made-up sample message](docs/screenshots/desktop-04-result-top.webp) |

| Full result | Community reports |
| --- | --- |
| ![Full result](docs/screenshots/desktop-05-result-full.webp) | ![Community report form](docs/screenshots/desktop-10-community.webp) |

**WhatsApp Live Scanner**

![WhatsApp live dashboard](docs/screenshots/whatsapp-presentation.webp)

**Mobile**

<p>
  <img src="docs/screenshots/mobile-01-home.webp" alt="Mobile home page" width="240">
  <img src="docs/screenshots/mobile-04-result-top.webp" alt="Mobile result" width="240">
  <img src="docs/screenshots/mobile-09-recovery.webp" alt="Mobile recovery page" width="240">
</p>

Result screenshots use a made-up sample message. The named company did not send it. More screens are in [docs/screenshots](docs/screenshots).

## Setup

### Requirements

- [Node.js](https://nodejs.org/) 24.21 or newer (tested on 24.21.0)
- Git
- Microsoft Edge, only for the browser tests

### 1. Run the basic app (no keys needed)

```powershell
git clone https://github.com/SachinX01/authenticjobs.git
cd authenticjobs
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. Local scans work. Public research, link reading and community reports are off.

### 2. Turn on live research and link reading

1. Get an API key from [Tavily](https://tavily.com/).
2. Create your settings file, then add the key to `TAVILY_API_KEY`:

   ```powershell
   if (!(Test-Path .env.local)) { Copy-Item .env.research.example .env.local }
   notepad .env.local
   ```

3. Build and start:

   ```powershell
   npm run demo
   ```

Open http://127.0.0.1:8787. A fresh scan uses up to 7 Tavily calls, and reading a link uses extra credit. `RESEARCH_MONTHLY_CALLS` limits the total.

To try research without a key, set `RESEARCH_PROVIDER=simulated`. Results are then labelled as simulated.

### 3. Turn on community reports

1. Generate a moderator password and keys:

   ```powershell
   node server/community/manage.mjs init
   ```

   Save the password in a password manager.
2. Add these lines to `.env.local`, using the three values printed above:

   ```dotenv
   COMMUNITY_ORIGIN=http://127.0.0.1:8787
   COMMUNITY_DB=C:\Users\YOUR_NAME\AuthenticateJobs-private\community.sqlite
   COMMUNITY_PASSWORD_HASH=
   COMMUNITY_HMAC=
   COMMUNITY_ENCRYPTION=
   ```

   The database must be **outside** the project folder, and its folder must exist:

   ```powershell
   New-Item -ItemType Directory -Force "$HOME\AuthenticateJobs-private"
   ```

3. Run `npm run demo`. Report from the home page, then sign in at http://127.0.0.1:8787/#moderation to approve it.

A report matches only after approval, and only when a user ticks the contact and clicks **Check community reports**. See [COMMUNITY.md](COMMUNITY.md).

### 4. WhatsApp scanner

You need a [Twilio](https://www.twilio.com/) account and an HTTPS tunnel such as ngrok.

```powershell
if (!(Test-Path .env.whatsapp.local)) { Copy-Item .env.example .env.whatsapp.local }
notepad .env.whatsapp.local
npm run whatsapp:live
```

Open http://127.0.0.1:8791/whatsapp-live and enter the code printed at startup. Follow [WHATSAPP.md](WHATSAPP.md) for Twilio setup and [WHATSAPP-LIVE.md](WHATSAPP-LIVE.md) for the dashboard. The live demo link does not include the WhatsApp scanner.

## Deploy on Render

Create a **Web Service** from the repository.

| Setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build:demo` |
| Start command | `npm start` |

Environment variables:

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `24.21.0` |
| `HOST` | `0.0.0.0` |
| `VITE_RESEARCH_URL` | `/api/research` |
| `VITE_RESEARCH_DESTINATIONS` | `AuthenticateJobs research service\|Tavily web search` |
| `RESEARCH_PROVIDER` | `tavily` |
| `RESEARCH_PAID_CALLS` | `enabled` |
| `RESEARCH_MONTHLY_CALLS` | `300` |
| `RESEARCH_TRUST_PROXY` | `1` |
| `RESEARCH_TIMEOUT_MS` | `15000` |
| `TAVILY_API_KEY` | your key |
| `COMMUNITY_DB` | `/tmp/community.sqlite` |
| `COMMUNITY_ORIGIN` | your site address, with no trailing `/` |
| `COMMUNITY_PASSWORD_HASH`, `COMMUNITY_HMAC`, `COMMUNITY_ENCRYPTION` | from `manage.mjs init` |

On the free plan, community reports and the monthly call count are erased on every restart. Use a persistent disk to keep them.

## Tests

```powershell
npm test
npm run lint
npm run build
npm run test:community
npm run test:whatsapp
npm run test:live
npm run test:deepscan
```

For `test:browser`, `test:files`, `test:journeys` and `test:accessibility`, first run `npm run dev -- --host 127.0.0.1` in another terminal.

## Project layout

| Path | Contents |
| --- | --- |
| `src/` | React app. Scan rules and report logic are in `src/domain/` |
| `server/` | Research, link reading, community and WhatsApp server code |
| `tests/` | Unit and browser tests |
| `docs/` | [Developer notes](docs/DEVELOPMENT.md) and screenshots |
| `pilot/` | [Evaluation cases and release notes](pilot/REPORT.md) |

Comparison with similar tools: [RESEARCH.md](RESEARCH.md).

## Tech stack

React 19, TypeScript, Vite, PDF.js, Tesseract.js, IndexedDB, Node.js, SQLite, Tavily, Twilio, Vitest, Playwright.

## Privacy

Local scans stay in the browser. Public research shows the exact fields and asks before sending them. Link reading sends the link to the server and Tavily. Community checks send only the contacts you tick. Saved jobs stay in your browser.

## Known limitations

- No result proves that a job is real or fake.
- The scan rules are English only.
- Public research can miss pages or show outdated information.
- A poster's profile and posts are self-reported.
- Company names written without "Pvt Ltd" or a label can be missed.

## Future scope

- A trained model for new scam patterns, including regional languages.
- A browser extension for checking jobs while browsing.

## AI disclosure

We used AI tools (Kiro and OpenAI Codex) to help write code, tests and documentation.

## License

[MIT](LICENSE)
