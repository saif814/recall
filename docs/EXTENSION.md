# Chrome extension

Manifest V3, plain JavaScript, no build step.

## Install (developer mode)

1. Start the API (`npm run dev`).
2. Open `chrome://extensions` in Chrome (or Edge: `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `apps\extension` folder.
5. Pin the Recall icon (puzzle-piece menu).
6. Click it, enter the server URL (`http://localhost:4000` locally, your Render URL in production), your Recall email and password, and press **Sign in**. Chrome asks permission to contact a non-localhost server the first time.

## Use

- **Save page**: click the icon → optionally add comma-separated tags → *Save page*.
- **Save selection**: select text on a page, click the icon → *Save selection* (the page is saved together with the highlighted text).
- Right-click menu: *Save page to Recall* / *Save selection to Recall*. The toolbar badge shows ✓ (saved), = (already saved), ! (error) or ? (sign in via the popup first).

## Security notes

- No secrets are embedded. The server URL and session token live in `chrome.storage.local` of your browser profile; **Sign out** deletes the token.
- Only `http://localhost:4000` is pre-authorised. Any other server needs an explicit permission prompt (`optional_host_permissions`). Plain `http://` is only accepted for localhost.
- `activeTab` + `scripting` are used only to read the selected text of the tab you clicked on. The extension cannot read pages in the background.
- Pages such as `chrome://` or the Chrome Web Store cannot be saved or scripted.
- The server fetches and parses the page itself, so the extension only sends URL, title, selected text and tags.

## Tests

`npm test -w @recall/extension` validates payload building and the API client (success, 401, duplicate, validation, rate limit, server error, network failure, timeout). The popup and context menu glue code (`popup.js`, `background.js`) calls `chrome.*` APIs and is **not** covered by automated tests: verify it manually.

## Limitations

No toolbar icon images are included (Chrome shows a default). Tokens expire after `JWT_EXPIRES_IN` (7 days default); the popup then asks you to sign in again.
