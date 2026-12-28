# WhatsApp Live Scanner

Run the backend on the current Windows PC. The presenting laptop needs a browser and Tailscale only. The machines can use different internet connections. The trial's dynamic answer appears on this web page. The Twilio outbound restrictions still apply.

| PC listener | Purpose | Reachability |
| --- | --- | --- |
| 8787 | Existing website and research server | Unchanged and optional for this demo |
| 8790 | POST /api/whatsapp/webhook | Existing ngrok tunnel for signed Twilio requests only |
| 8791 | Demo copy of React, /whatsapp-live and /api/whatsapp-live/events | Loopback only by default. Optionally shared with Tailscale Serve over private HTTPS |

The new command starts the last two listeners in one Node process. The demo copy has a **WhatsApp Live** navigation button, the ordinary local scanner, employer directory and recovery pages. It does not proxy research or community APIs. The normal website build keeps its existing navigation. All live API calls and EventSource connections use relative same-origin URLs.

## Current PC only

Use Node 24.21 or newer and the existing working .env.whatsapp.local. If starting on a fresh checkout, run `npm.cmd ci` first and follow [WhatsApp setup](WHATSAPP.md). Do not replace a working environment file.

1. Keep the current ngrok connection to port 8790 and your existing Twilio POST URL. If starting a new tunnel use `ngrok http 8790 --inspect=false` in its own terminal. Check that TWILIO_WEBHOOK_URL and Twilio's configured URL both equal the forwarding HTTPS origin plus /api/whatsapp/webhook.
2. Stop only the existing `npm run whatsapp` process with Ctrl+C in its terminal to free port 8790. Leave the existing website on 8787 running.
3. Run the following in PowerShell.

```powershell
Set-Location C:\path\to\authenticjobs
npm.cmd run whatsapp:live
```

4. Open http://127.0.0.1:8791/whatsapp-live on the PC. Enter the generated presentation code printed once at startup. The code is separate from the Twilio Auth Token. Keep it private. No incoming messages or results are printed in live mode. The original `npm.cmd run whatsapp` remains available for terminal-only use.

## Present from a second laptop

Use [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve). Serve limits access to the private network and adds the signed-in user's login to proxied requests. The backend checks this identity, the configured HTTPS origin and a separate application session. The [Personal plan](https://tailscale.com/pricing) is free for eligible personal use. Keep the machines and accounts under your control.

### 1. Connect both devices

Install Tailscale on **both** machines with the [official Windows installer](https://tailscale.com/docs/install/windows) or PowerShell.

```powershell
winget install --id Tailscale.Tailscale --exact --source winget
```

Reopen PowerShell. On both devices run the following and complete browser sign-in.

```powershell
tailscale up
tailscale status
```

For your own devices sign in with the same personal Tailscale account. For another authorised user's laptop, use their own invited account on the same tailnet and allow that user's exact login below. Avoid shared credentials. Use an untagged presenting laptop because tagged devices lack user identity headers. If the network uses custom access controls, allow the presenting device to reach only the host PC's Serve HTTPS port. Do not open Windows firewall ports for Node.

### 2. Start private HTTPS on the current PC

Check the machine name before enabling HTTPS. [Certificate Transparency](https://tailscale.com/docs/how-to/set-up-https-certificates) publishes certificate hostnames. Choose a non-sensitive machine name. Enable MagicDNS and HTTPS certificates in Tailscale's DNS settings if requested.

In a dedicated PowerShell terminal on the PC check for existing services and use an unused HTTPS port. For the usual free port 443 run the following.

```powershell
tailscale serve status
tailscale serve --https=443 http://127.0.0.1:8791
```

Follow Tailscale's setup prompt if needed. Leave this terminal running. It prints a URL such as `https://my-pc.my-network.ts.net`. Copy the HTTPS origin without the trailing slash. If port 443 is already assigned, choose a separate port such as 8443 and include :8443 in the origin. See the [Serve CLI](https://tailscale.com/docs/reference/tailscale-cli/serve).

**Keep the dashboard private.** Never use Tailscale Funnel, public port forwarding, an ngrok tunnel to 8791 or a second untrusted reverse proxy. Keep ngrok pointed only at 8790.

### 3. Configure the PC's environment

In the project terminal run the following.

```powershell
Set-Location C:\path\to\authenticjobs
notepad .env.whatsapp.local
```

Keep the existing Twilio settings. Add these two lines or update them if already present. Replace both examples with the exact origin from Serve and the presenting laptop user's Tailscale login as shown in the Tailscale admin console.

```dotenv
WHATSAPP_LIVE_ORIGIN=https://my-pc.my-network.ts.net
WHATSAPP_LIVE_USER=presenter@example.com
```

The value of WHATSAPP_LIVE_ORIGIN must have no path, trailing slash or query. If either setting is present, both are required. The [Serve identity headers](https://tailscale.com/docs/features/tailscale-serve#identity-headers) are accepted only through the PC's loopback listener with the expected HTTPS forwarded host and protocol. Keep the PC trusted. Local processes can contact loopback ports directly, so a separate access code is required even locally.

Optional settings include WHATSAPP_LIVE_PORT (default 8791) and WHATSAPP_LIVE_KEY. Leave the key blank to generate a new random access code each time the server starts. For a stable high-entropy code generate one privately with `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"` and store it only in WHATSAPP_LIVE_KEY on the PC and your password manager. The minimum configured length is 16 characters. Never use Twilio, ngrok or Tailscale credentials for dashboard access. Do not copy an environment file to the presenting laptop.

### 4. Start the listeners on the PC

Stop any old WhatsApp Node process with Ctrl+C. If the PC-only demo is running, restart it after editing settings. Keep ngrok, Tailscale and the PC awake throughout the presentation.

```powershell
Set-Location C:\path\to\authenticjobs
npm.cmd run whatsapp:live
```

This builds React and opens ports 8790 and 8791. Keep your original Twilio webhook configuration. Store the generated presentation code privately before leaving the PC. The authorised laptop does not need Node, npm, the repository, ngrok or any Twilio credentials.

### 5. Open the laptop dashboard

Use the real Serve origin with the path /whatsapp-live in Edge or Chrome. For example, on the presenting laptop use the following PowerShell command with your own hostname.

```powershell
Start-Process 'https://my-pc.my-network.ts.net/whatsapp-live'
```

Enter the private presentation code before projecting. Wait for **Connected** and **Engine ready**. The remote session cookie is Secure, HttpOnly and SameSite Strict. An incorrect identity receives HTTP 403 before the page opens. Only authenticated viewers can read the event stream. The PC and authorised laptop share one presentation and history. Locking from either device ends it for both.

## Judges' walkthrough

1. Unlock before sending texts. Press **Reset**, then **Present fullscreen**. The screen identifies this as a WhatsApp web preview.
2. Send the following synthetic message from the linked WhatsApp phone to Twilio.

> Congratulations! You have been selected for a Software Developer position at TCS with 12 LPA salary. No interview required. Pay Rs 2500 registration fees within 30 minutes.

3. Expect High concern, Tata Consultancy Services, Software Developer, 12 LPA, Rs 2500 and three warnings. Show the matching phrases and actions. The elapsed time measures the local engine and report preparation, excluding Twilio and network latency. Fast checks can finish before the browser paints the progress indicator.
4. Send “TCS hiring for Data Analyst in Pune. Apply on the official careers portal.” The result changes automatically. Explain why an absence of warnings cannot verify an offer. Send “ok” for Insufficient information or “Send Aadhaar immediately” for Caution.
5. Exit fullscreen, select a previous result, then clear the current view. **Reset** and **Clear history** discard the shared history and current result. **Lock** before leaving the laptop. Stop the Serve terminal with Ctrl+C when done. Clear the two remote settings and restart for local-only use.

## Data handling and troubleshooting

- Only signed, deduplicated webhook requests enter the live pipeline. The sender is the submitter, never a recruiter input. The existing engine runs once on the message. All 13 rule definitions and the website's concern policy are reused. No online research, AI, community submission or attachment download takes place.
- The server sends masked previews and selected analysis fields over SSE. It keeps at most 10 entries in memory for up to 15 minutes, purged on the next heartbeat or request. Capture starts on unlock. An unlocked session lasts up to two hours. Lock clears history, closes streams and invalidates cookies. Restarting the server resets sessions. No dashboard history is written to browser storage or disk. Existing webhook deduplication stores only MessageSid digests and times. Twilio, WhatsApp and ngrok have their own data handling. Automatic masking is best-effort. Use synthetic text and a dedicated test sender for demonstrations.
- The stream sends a heartbeat every 10 seconds. A lost connection triggers an automatic retry and a fresh snapshot. If Node restarts, unlock again. If a device is offline when you try to lock, reconnect and confirm lock or stop the server on the PC.
- A 403 means check the Tailscale login, hostname, forwarded HTTPS origin and device tags. Use the exact HTTPS hostname shown by Serve. A 502 from Serve usually means Node is down or the target port differs. Check `tailscale serve status`. If the dashboard stays connected but no messages arrive, verify the ngrok port and Twilio URL and send a **new** WhatsApp message. Restarting the webhook does not remove duplicate protection.
- The direct PC address works independently of remote setup. The presenting laptop must use the Tailscale URL. Both use the same React bundle and same-origin API paths.

## Verification commands

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:live
npm.cmd run test:live:remote
npm.cmd run test:whatsapp
npm.cmd run test:community
npm.cmd run test:deepscan
npm.cmd run test:preview
```

The dashboard browser tests use Edge and synthetic signed traffic. The remote test uses a local HTTPS fixture, temporary test certificate and emulated Serve headers. It requires OpenSSL on PATH or Git for Windows with its standard OpenSSL installation. No live tailnet or Twilio account is used by these tests. Rehearse from the actual second laptop before presenting.
