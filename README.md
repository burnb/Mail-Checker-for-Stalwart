# Mail Checker for Stalwart

A Chrome extension that checks your Stalwart inbox over JMAP, displays an unread count and shows desktop notifications for new mail. It connects directly to the server you choose. No backend or build step is required. English is the default language. Open **⋮ → Settings** to switch between English and Russian. Use the sun icon to toggle dark and light themes.

![Inbox in dark mode](screenshots/inbox.png)

[Light theme](screenshots/light.png) · [Connection form](screenshots/form.png)

## Install

1. Download the source from **Code → Download ZIP** and extract it to a permanent folder, or clone this repository.
2. Open `chrome://extensions/` in Chrome 120 or later and enable **Developer mode**.
3. Choose **Load unpacked** and select the `extension` folder containing `manifest.json`.
4. Pin the extension and open it.

## Connect your mailbox

Choose **Connect Stalwart Mail** to open the form.

| Field | What to enter |
| --- | --- |
| Stalwart server | The HTTPS origin of your Stalwart server, such as `https://mail.example.com` or `https://mail.example.com:8443`. Omit the JMAP path. |
| Webmail (optional) | Optional HTTPS link to your webmail client, such as `https://webmail.example.com/inbox`. |
| Username | Your Stalwart login. |
| App password | A dedicated [Stalwart app password](https://stalw.art/docs/auth/authentication/app-password/) with JMAP access. |

Verify the server address before choosing **Connect Stalwart Mail**. Approve access to that host in Chrome. The server must support HTTP Basic authentication at `/jmap/session` and return a JMAP API URL on the same origin. Redirects and cross-origin API URLs are rejected.

Click your email address or avatar to open webmail in a new tab. If no webmail URL is configured, these shortcuts open the Stalwart server URL.

Choose **⋮ → Sign Out** to clear the account and change servers. When upgrading from a version with a fixed server, sign in again. The extension discards credentials that were saved without a server address.

## Settings

Open **⋮ → Settings** inside the extension or choose **Extension options** in Chrome. Select **Back to Mail** to return.

- **Interface** controls the language, dark mode, message previews and automatic loading of external images.
- **Notifications** controls new mail alerts and the unread badge. Use **Test notification** to check desktop delivery.
- **Account** displays the connected Stalwart server. Edit the webmail URL and click **Save** to change it without signing out. Other preferences save automatically.

[View the settings page](screenshots/settings.png)

## Reading mail

Select a message to load its body. Once readable content is displayed, the extension marks the message as read on the server. Click the subject, sender or date to open that specific message in a new Bulwark tab. This shortcut requires a configured webmail URL and uses the Bulwark 1.25 message permalink format. Sign in to the same account in webmail. Use the back arrow to return. Messages marked as read stay dimmed in the current list until you refresh or reopen the popup.

- Click **✉ Mark as unread** in the message toolbar or on a dimmed row to restore the unread flag on the server. The message stays open until you go back. Reopening it marks it as read again.
- Hover over a row and click **✓** to mark it as read without opening it.
- Click the yellow unread counter to mark **only the displayed unread messages** as read, up to 20 at a time. The count can include messages outside the list.
- The extension updates only the JMAP `$seen` keyword. The account needs permission to change message flags. If an update fails, the previous flag is preserved and you can retry.

![Reading a sample message](screenshots/reader.png)

HTML messages open in a sandboxed frame with the original tables, inline styles, embedded style sheets and images. HTTP and HTTPS links open in a new tab. Scripts, forms, external stylesheets and nested frames are blocked. Plain text messages remain plain text.

- Embedded raster images referenced by Content-ID are fetched directly from your JMAP server (up to 64 images and 20 MiB per message). Inline data images also work.
- Choose **Load images** to load external HTTPS images for the current message. For automatic loading, enable **⋮ → Settings → Always load images**. External requests can reveal that you opened an email. This setting is off by default and resets on sign-out.
- Use **⋮ → Open webmail** for attachments and unsupported content. Full message bodies and images are not saved to extension storage.

## Inbox and notifications

While Chrome is running, the extension opens a [JMAP event stream](https://www.rfc-editor.org/rfc/rfc8620.html#section-7.3) to the same HTTPS origin as the server. Email and mailbox events trigger an inbox refresh. The stream requests a heartbeat every 15 seconds and reconnects automatically. The server and any reverse proxy must support unbuffered event streaming.

- **Green dot** — the event stream is active. The extension also reconciles the inbox about every five minutes.
- **Yellow dot** — connecting or using fallback polling about once a minute. This also covers a suspended Chrome worker. Browser sleep and throttling can delay updates.
- **Gray dot** — the last mailbox check failed.
- Open the popup to refresh data older than 15 seconds or click the refresh button to check immediately.
- The badge shows the unread inbox count, capped at 999+. Reading the snippets in the list does not change message flags.
- The first check after sign-in is silent. Later checks compare the 20 most recent unread messages with previously seen IDs. Large bursts of mail can result in missed alerts.
- Desktop notifications are enabled by default. Each newly detected message gets a separate notification with its sender and subject. An open popup also shows a brief banner. Turn off **⋮ → Settings → Notifications** to disable both.
- Choose **⋮ → Settings → Test notification** to check delivery. If Chrome accepts the test but no banner appears, check your system notification settings for Chrome and Do Not Disturb mode.
- Click a new mail notification to open that message in Bulwark, or the extension inbox if no webmail URL was supplied. Webmail handles its own sign-in.
- A **!** badge indicates a failed check. Open the popup to see the error. Hover over the status dot for the last successful check time. **↗** means sign-in is required.

## Privacy and permissions

The extension declares optional HTTPS host access to support user-selected servers. It requests access to the chosen hostname when connecting. Chrome grants host permissions across ports, while authenticated requests are restricted to the configured HTTPS origin, including its port. The webmail link is opened in a separate tab without passing the JMAP credentials.

Chrome stores the server and webmail addresses, login, notification preference and up to 200 message IDs in the local profile. Message previews and the app password are kept in session storage by default. **Remember me on this device** persists the credentials in the Chrome profile using reversible Base64 encoding without additional encryption. Leave it unchecked on shared devices. Sign out to clear the connection data and revoke the app password in Stalwart if necessary.

## Development

Use Node.js 22 or later and OpenSSL 3 for the local HTTPS image test. Run these commands from the repository root.

```sh
npm ci
npx playwright install chromium
npm test
```

The smoke test loads the extension in a temporary Chromium profile and mocks JMAP, permission prompts and notifications. It checks address validation, cross-origin rejection, sign-in, live events, reconnection, message rendering, read flags, partial failures, the badge, notification deduplication, authentication errors and sign-out. The test also serves a sample image over loopback HTTPS with a temporary in-memory certificate. No live mailbox is required.

Run `npm run icons` to regenerate the PNG icons from `extension/icon.svg`. Set `PREVIEW=screenshots` when running the tests to capture sample views.

## Credits

Popup styles and controls are adapted from [Mail Checker for Zoho](https://github.com/burnb/Mail-Checker-for-Zoho). See the [MIT notice](extension/NOTICE.txt).

The extension icon uses the [Stalwart favicon](https://stalw.art/favicon.svg).
