# Chrome Web Store Listing Draft

Use this as copy/paste source for the Chrome Developer Dashboard. Replace maintainer placeholders before publishing.

## Name

YouTube Feed Customiser

## Short Description

Hide Shorts and non-subscribed channels from your YouTube home feed.

## Detailed Description

YouTube Feed Customiser helps keep the YouTube home page focused on channels you already subscribe to.

Open your YouTube subscriptions page, click Sync subscriptions in the extension popup, then return to the YouTube home page. The extension hides Shorts and videos from channels outside your synced subscription list.

Features:

- Sync subscribed channels from `youtube.com/feed/channels`.
- Hide YouTube Shorts on the home page.
- Hide home-feed videos from channels you are not subscribed to.
- Toggle filtering on or off from the popup.
- Store all data locally in Chrome.
- No ads, analytics, tracking, accounts, or external servers.

This extension is not affiliated with YouTube or Google.

## Category

Productivity

## Language

English

## Single Purpose Statement

The extension lets users filter their YouTube home feed so it only shows non-Shorts videos from their synced subscriptions.

## Permission Justifications

### `storage`

Used to save the synced subscription channel identifiers, last sync time, and filter enabled setting locally in Chrome.

### `activeTab`

Used when the user opens the popup to interact with the current YouTube tab.

### `scripting`

Used to inject the content script into an already-open YouTube tab if Chrome has not loaded it yet.

### Host permission: `https://www.youtube.com/*`

Required to read channel links on the YouTube subscriptions page and hide matching items on the YouTube home page.

## Privacy Practices

Suggested dashboard answers:

- This extension does not collect or transmit user data.
- This extension does not sell or share user data.
- This extension does not use user data for purposes unrelated to its single purpose.
- This extension does not use remote code.

Data handled locally:

- Website content from YouTube pages: used locally to identify channel links and feed items.
- User activity on YouTube pages: used locally only when filtering the YouTube home feed.

## Privacy Policy URL

Publish `PRIVACY.md` in your GitHub repository and use that public URL, for example:

`https://github.com/YOUR_USERNAME/youtube-feed-customiser/blob/main/PRIVACY.md`

## Suggested Screenshots

Chrome Web Store screenshots should show:

- Popup on `youtube.com/feed/channels` before syncing.
- Popup after a successful sync with saved channel count.
- YouTube home page after filtering.
- Filter toggle in the popup.

## Reviewer Notes

To test:

1. Load the extension.
2. Open `https://www.youtube.com/feed/channels` while signed into a YouTube account with subscriptions.
3. Open the extension popup and click Sync subscriptions.
4. Open `https://www.youtube.com/`.
5. Confirm Shorts and non-subscribed channel videos are hidden.
