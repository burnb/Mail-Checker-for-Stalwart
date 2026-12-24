# Mail Checker for Stalwart

A Chrome extension that checks your Stalwart inbox over JMAP, displays an unread count and shows desktop notifications for new mail. It connects directly to the server you choose. No backend or build step is required. The popup interface is in Russian.

## Install

1. Download the source from **Code → Download ZIP** and extract it to a permanent folder, or clone this repository.
2. Open `chrome://extensions/` in Chrome 120 or later and enable **Developer mode**.
3. Choose **Load unpacked** and select the `extension` folder containing `manifest.json`.
4. Pin the extension and open it.

## Connect your mailbox

| Field | What to enter |
| --- | --- |
| Сервер Stalwart | The HTTPS origin of your Stalwart server, such as `https://mail.example.com` or `https://mail.example.com:8443`. Omit the JMAP path. |
| Веб-почта | Optional HTTPS link to your webmail client, such as `https://webmail.example.com/inbox`. |
| Логин Stalwart | Your Stalwart login. |
| Пароль приложения | A dedicated [Stalwart app password](https://stalw.art/docs/auth/authentication/app-password/) with JMAP access. |

Verify the server address before choosing **Подключить почту**. Approve access to that host in Chrome. The server must support HTTP Basic authentication at `/jmap/session` and return a JMAP API URL on the same origin. Redirects and cross-origin API URLs are rejected.

Choose **Выйти** to clear the account and change servers. When upgrading from a version with a fixed server, sign in again. The extension discards credentials that were saved without a server address.

## Inbox and notifications

- While Chrome is running, the extension checks for mail about once a minute. Use the refresh button to check immediately.
- The badge shows the unread inbox count, capped at 999+. Expand a message to preview it without marking it as read.
- The first check after sign-in is silent. Later checks compare the 20 most recent unread messages with previously seen IDs. Large bursts of mail can result in missed alerts.
- Notifications can expose the sender and subject on your desktop. Toggle **Уведомления** to disable them.
- Click a notification to open your configured webmail page, or the extension inbox if no link was supplied. Webmail handles its own sign-in.
- A **!** badge indicates a failed check. Open the popup to see the error and the last successful check time. **↗** means sign-in is required.

## Privacy and permissions

The extension declares optional HTTPS host access to support user-selected servers. It requests access to the chosen hostname when connecting. Chrome grants host permissions across ports, while authenticated requests are restricted to the configured HTTPS origin, including its port. The webmail link is opened in a separate tab without passing the JMAP credentials.

Chrome stores the server and webmail addresses, login, notification preference and up to 200 message IDs in the local profile. Message previews and the app password are kept in session storage by default. **Запомнить вход** persists the credentials in the Chrome profile using reversible Base64 encoding without additional encryption. Leave it unchecked on shared devices. Sign out to clear the connection data and revoke the app password in Stalwart if necessary.

## Development

Use Node.js 22 or later. Run these commands from the repository root.

```sh
npm ci
npx playwright install chromium
npm test
```

The smoke test loads the extension in a temporary Chromium profile and mocks JMAP, permission prompts and notifications. It checks address validation, cross-origin rejection, sign-in, previews, the badge, notification deduplication, authentication errors and sign-out. No live mailbox is required.

Run `npm run icons` to regenerate the PNG icons.
