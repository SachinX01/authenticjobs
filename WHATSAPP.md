# WhatsApp text scanning with Twilio

Use [WhatsApp Live Scanner](WHATSAPP-LIVE.md) to present scans in React on this PC or a second authorised laptop. The instructions below cover the original terminal preview.

## What you can test

The current [Try out WhatsApp trial](https://www.twilio.com/docs/usage/trials/try-out-whatsapp) forwards incoming messages to a custom webhook. It disallows direct TwiML replies and restricts outbound messages to Twilio-provided templates. This overrides the general Sandbox examples for this account type.

| TWILIO_REPLY_MODE | Behaviour |
| --- | --- |
| trial (default) | Validate, scan, print the formatted answer in the private local preview and return HTTP 204. No WhatsApp reply. |
| template | Same preview, plus one Messages API request for the specified trial template. Only the exact configured recipient and sender are accepted. No scan data is sent in the template. |
| twiml | For a sender that supports free-form replies after upgrading. Return the welcome or scan result in a MessagingResponse to the inbound webhook. |

The WhatsApp text goes through the same scan, local report and concern policy as the website. All 13 rule definitions are shared. The conflicting-sources rule needs online evidence and cannot trigger on text alone. No searches, attachment downloads, AI calls or community submissions occur. All detected warning labels and up to three primary explanations are shown. Company and position use the site's sharing filter. They can be missing or mistaken.

## Windows PowerShell

Use Node 24.21 or newer, as for the website. From a fresh checkout run `npm.cmd ci` in the repository first. The official Twilio SDK is already included in the manifest.

### Terminal 1 • HTTPS tunnel

If ngrok is missing, install it and reopen PowerShell. See [ngrok for Windows](https://ngrok.com/download/windows?tab=install).

```powershell
winget install ngrok -s msstore
```

Connect ngrok once with the token from your ngrok dashboard. Use a private shell. The ngrok token is separate from the Twilio Auth Token.

```powershell
ngrok config add-authtoken "YOUR_NGROK_AUTHTOKEN"
ngrok http 8790 --inspect=false
```

Keep it open. Copy the HTTPS forwarding origin. The [inspect flag](https://ngrok.com/docs/gateway/agent/cli) disables local HTTP inspection. Twilio and ngrok still handle the traffic, so test with synthetic messages.

### Terminal 2 • Configure and start the Node webhook

```powershell
Set-Location C:\path\to\authenticjobs
if (!(Test-Path .env.whatsapp.local)) { Copy-Item .env.example .env.whatsapp.local }
notepad .env.whatsapp.local
```

Set TWILIO_AUTH_TOKEN to the Auth Token from the Twilio account receiving the message. Set TWILIO_WEBHOOK_URL to your HTTPS forwarding origin plus /api/whatsapp/webhook. Example settings follow.

```dotenv
TWILIO_AUTH_TOKEN=REPLACE_WITH_TWILIO_AUTH_TOKEN
TWILIO_WEBHOOK_URL=https://your-domain.ngrok-free.app/api/whatsapp/webhook
TWILIO_REPLY_MODE=trial
```

Leave optional filters empty for the initial test. Save, close the editor and run the following.

```powershell
npm.cmd run whatsapp
```

This starts the existing Node server in webhook-only mode on 127.0.0.1 port 8790. The website can keep using 8787. Tunnel only 8790. Keep this preview terminal private because the answer includes detected company and position. There is no public preview endpoint. The normal Node server also handles the same webhook path when given the settings through its environment, with no preview logging. React needs no credentials. Do not use VITE_ variables.

### Twilio console

In Try out WhatsApp choose **Receive a message** (also labelled **Inbound**), then **Auto-reply → Custom**. Paste the exact TWILIO_WEBHOOK_URL value into **Webhook URL**, select **HTTP POST** and save. Do not add a trailing slash, query parameters or the variable name. When the tunnel origin changes, update both places and restart Node. See [Twilio inbound settings](https://help.twilio.com/articles/55716571409819-How-do-I-receive-WhatsApp-messages-while-testing) and [signature validation](https://www.twilio.com/docs/usage/webhooks/webhooks-security).

Send these messages from the phone already linked in the console to the displayed Twilio number.

1. Send **Hi**, **Hello** or **Start**. Check Terminal 2 for a welcome and privacy instructions.
2. Send **TCS hiring for Data Analyst in Pune. Pay registration fee Rs 5000 and send OTP now.** Expect High concern, Tata Consultancy Services, Data Analyst, credential and payment warnings and safety actions.
3. Send **TCS hiring for Data Analyst in Pune. Apply on the official careers portal.** Expect No major warning signs detected. This cannot establish legitimacy.

In trial mode, seeing no WhatsApp response is expected. The private preview is the actual prepared reply. To test an outbound template, set TWILIO_REPLY_MODE=template, TWILIO_ACCOUNT_SID to your AC SID, TWILIO_WHATSAPP_FROM to the trial WhatsApp sender, TWILIO_TRIAL_RECIPIENT to the linked verified phone and TWILIO_TRIAL_CONTENT_SID to an HX SID from a suitable Twilio trial example. Use whatsapp:+ followed by country code and digits for both addresses. Choose a template that needs no user-supplied variables and whose content is appropriate. If none is suitable, leave trial mode on. Template sends can consume trial quota. Restart Node and send a new message. The REST request contains only from, to and contentSid. An API acceptance does not guarantee delivery.

After upgrading and configuring a [WhatsApp sender](https://www.twilio.com/docs/whatsapp/quickstart) that permits dynamic replies, configure its inbound webhook, set TWILIO_REPLY_MODE=twiml and restart. Clear the trial recipient restriction if appropriate, update the sender and verify the account settings. This only replies to inbound messages. Account policies, the customer service window and messaging charges apply.

## Diagnostics and testing

- A browser GET on the webhook returns 405. Unsigned requests fail with 403. Check the exact external HTTPS URL, Auth Token and any address filters for 403. A missing or invalid configuration disables the route with 503 in normal mode and stops webhook-only startup.
- Requests must be URL-encoded POSTs up to 256 KiB. The SDK authenticates the entire form before use. Body, From, MessageSid and NumMedia are parsed. Media receives text-only guidance. A 502 indicates a failed outbound template request. Check Twilio's logs and send a new inbound message.
- The SQLite file at %USERPROFILE%\\.authenticatejobs\\whatsapp.sqlite contains only a MessageSid digest and processing time. New valid requests prune entries older than seven days. The atomic claim precedes scanning and sending. Duplicate events return 204 even after a restart. If the process crashes or delivery fails after the claim, send a new message. No automatic resend occurs.
- Stop ngrok and Node with Ctrl+C after the test. Return Auto-reply to Standard to disconnect the webhook. Keep .env.whatsapp.local out of version control.

```powershell
npm.cmd test -- tests/whatsapp.test.mjs
npm.cmd run test:whatsapp
```

The tests use synthetic signatures, mocked template delivery and a temporary local server. The HTTP test restarts Node to verify duplicate protection. No Twilio credentials, tunnel or live sends are needed.
