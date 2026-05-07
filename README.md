# YouTube Feed Customiser

A Chrome extension that keeps the YouTube home page focused on channels you already subscribe to.

The extension lets you sync your subscriptions from `youtube.com/feed/channels`, then hides Shorts and home-feed videos from channels that are not in that saved subscription list.

## Features

- Sync subscriptions from the YouTube subscriptions management page.
- Hide Shorts from the YouTube home page.
- Hide home-feed videos from channels outside your saved subscription list.
- Store all extension data locally in Chrome.
- No account, server, analytics, ads, tracking, or remote code.

## Install Locally

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click Load unpacked.
4. Select this project folder.
5. Open or refresh YouTube.

## Use

1. Go to `https://www.youtube.com/feed/channels`.
2. Open the extension popup.
3. Click Sync subscriptions.
4. Go to `https://www.youtube.com/`.
5. The home feed will hide Shorts and videos from channels that were not synced.

The popup includes a filter toggle if you want to temporarily disable filtering.

## Privacy

The extension stores your synced channel identifiers and settings in `chrome.storage.local` on your device. It does not send data to any server. See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

## Chrome Web Store Release

Use [STORE_LISTING.md](STORE_LISTING.md) for suggested listing text and privacy declarations. Use [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) before uploading a ZIP package to the Chrome Developer Dashboard.

## Development

This is a plain Manifest V3 extension with no build step.

- `manifest.json`: extension metadata and permissions.
- `content.js`: YouTube page scanning, syncing, and feed filtering.
- `popup.html`, `popup.css`, `popup.js`: popup UI.
- `icons/`: PNG icons required by Chrome and the Chrome Web Store.

## License

MIT. See [LICENSE](LICENSE).
