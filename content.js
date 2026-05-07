(() => {
if (globalThis.__ytFeedCustomiserContentLoaded) {
  return;
}

globalThis.__ytFeedCustomiserContentLoaded = true;

const STORAGE_KEYS = {
  subscribedChannels: "subscribedChannels",
  lastSyncedAt: "lastSyncedAt",
  filterEnabled: "filterEnabled"
};

const HIDDEN_CLASS = "yt-feed-customiser-hidden";
const HOME_PATHS = new Set(["/", "/feed/recommendations"]);
const CHANNEL_LINK_SELECTOR = [
  'a[href^="/@"]',
  'a[href^="/channel/"]',
  'a[href^="/c/"]',
  'a[href^="/user/"]'
].join(",");

let observer = null;
let filterTimer = null;
let knownChannels = new Set();
let isFilterEnabled = true;
let lastPathname = location.pathname;

injectHideStyles();
hydrateState();
installNavigationWatcher();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return false;
  }

  if (message.type === "SYNC_SUBSCRIPTIONS") {
    syncSubscriptions()
      .then(sendResponse)
      .catch((error) => {
        sendResponse({ ok: false, error: error.message || "Unable to sync subscriptions." });
      });
    return true;
  }

  if (message.type === "PING") {
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "FILTER_NOW") {
    filterHomeFeed()
      .then((hiddenCount) => sendResponse({ ok: true, hiddenCount }))
      .catch((error) => {
        sendResponse({ ok: false, error: error.message || "Unable to filter feed." });
      });
    return true;
  }

  return false;
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }

  if (changes[STORAGE_KEYS.subscribedChannels]) {
    knownChannels = new Set(changes[STORAGE_KEYS.subscribedChannels].newValue || []);
    scheduleFilter();
  }

  if (changes[STORAGE_KEYS.filterEnabled]) {
    isFilterEnabled = changes[STORAGE_KEYS.filterEnabled].newValue !== false;
    scheduleFilter();
  }
});

async function hydrateState() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.filterEnabled]: true
  });

  knownChannels = new Set(stored[STORAGE_KEYS.subscribedChannels] || []);
  isFilterEnabled = stored[STORAGE_KEYS.filterEnabled] !== false;
  scheduleFilter();
}

async function syncSubscriptions() {
  if (location.hostname !== "www.youtube.com" || location.pathname !== "/feed/channels") {
    return {
      ok: false,
      count: knownChannels.size,
      error: "Open youtube.com/feed/channels before syncing."
    };
  }

  const channels = await collectSubscriptionChannels();

  if (channels.length === 0) {
    return {
      ok: false,
      count: 0,
      error: "No subscription channels were found on this page."
    };
  }

  const lastSyncedAt = new Date().toISOString();
  knownChannels = new Set(channels);

  await chrome.storage.local.set({
    [STORAGE_KEYS.subscribedChannels]: channels,
    [STORAGE_KEYS.lastSyncedAt]: lastSyncedAt,
    [STORAGE_KEYS.filterEnabled]: isFilterEnabled
  });

  return { ok: true, count: channels.length };
}

async function collectSubscriptionChannels() {
  const channels = new Set();
  let previousCount = -1;
  let stablePasses = 0;

  window.scrollTo({ top: 0, behavior: "auto" });
  await wait(400);

  while (stablePasses < 3) {
    readSubscriptionChannels(channels);

    if (channels.size === previousCount) {
      stablePasses += 1;
    } else {
      stablePasses = 0;
      previousCount = channels.size;
    }

    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" });
    await wait(800);
  }

  readSubscriptionChannels(channels);
  return [...channels].sort((a, b) => a.localeCompare(b));
}

function readSubscriptionChannels(channels) {
  const renderers = document.querySelectorAll(
    "#grid-container > ytd-channel-renderer, ytd-expanded-shelf-contents-renderer ytd-channel-renderer, ytd-channel-renderer"
  );

  renderers.forEach((renderer) => {
    const link = renderer.querySelector("a#main-link[href], a.channel-link[href]");
    const channelId = normalizeChannelHref(link?.getAttribute("href"));

    if (channelId) {
      channels.add(channelId);
    }
  });
}

async function filterHomeFeed() {
  if (!isHomePage()) {
    disconnectFeedObserver();
    restoreHiddenItems();
    return 0;
  }

  ensureFeedObserver();

  if (!isFilterEnabled) {
    restoreHiddenItems();
    return 0;
  }

  let hiddenCount = 0;
  const items = document.querySelectorAll("#contents > ytd-rich-item-renderer");

  items.forEach((item) => {
    const shouldHide = isShortsItem(item) || (knownChannels.size > 0 && isUnsubscribedVideo(item));
    item.classList.toggle(HIDDEN_CLASS, shouldHide);

    if (shouldHide) {
      hiddenCount += 1;
    }
  });

  return hiddenCount;
}

function isUnsubscribedVideo(item) {
  const channelId = getVideoChannelId(item);
  return channelId ? !knownChannels.has(channelId) : true;
}

function getVideoChannelId(item) {
  const metadataContainer =
    item.querySelector(".ytLockupMetadataViewModelMetadata") ||
    item.querySelector("#meta") ||
    item;

  const links = metadataContainer.querySelectorAll(CHANNEL_LINK_SELECTOR);

  for (const link of links) {
    const href = link.getAttribute("href");

    if (href && !href.startsWith("/watch") && !href.startsWith("/shorts")) {
      const normalized = normalizeChannelHref(href);

      if (normalized) {
        return normalized;
      }
    }
  }

  const avatar = item.querySelector('[aria-label^="Go to channel "]');
  const channelName = avatar?.getAttribute("aria-label")?.replace(/^Go to channel\s+/i, "").trim();

  return channelName ? `name:${normalizeText(channelName)}` : "";
}

function isShortsItem(item) {
  return Boolean(
    item.hasAttribute("is-shelf-item") ||
      item.classList.contains("ytd-rich-shelf-renderer") ||
      item.querySelector('a[href^="/shorts/"]') ||
      item.querySelector("ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2")
  );
}

function normalizeChannelHref(href) {
  if (!href || typeof href !== "string") {
    return "";
  }

  let url;

  try {
    url = new URL(href, location.origin);
  } catch {
    return "";
  }

  if (url.hostname && url.hostname !== "www.youtube.com" && url.hostname !== "youtube.com") {
    return "";
  }

  const pathname = url.pathname.replace(/\/+$/, "");
  const lowerPathname = pathname.toLowerCase();

  if (lowerPathname.startsWith("/@")) {
    return lowerPathname;
  }

  if (pathname.startsWith("/channel/")) {
    return pathname;
  }

  if (lowerPathname.startsWith("/c/") || lowerPathname.startsWith("/user/")) {
    return lowerPathname;
  }

  return "";
}

function normalizeText(value) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function scheduleFilter() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    filterHomeFeed().catch(() => {});
  }, 150);
}

function ensureFeedObserver() {
  if (observer) {
    return;
  }

  observer = new MutationObserver(() => scheduleFilter());
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
}

function disconnectFeedObserver() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

function restoreHiddenItems() {
  document.querySelectorAll(`.${HIDDEN_CLASS}`).forEach((item) => {
    item.classList.remove(HIDDEN_CLASS);
  });
}

function isHomePage() {
  return location.hostname === "www.youtube.com" && HOME_PATHS.has(location.pathname);
}

function installNavigationWatcher() {
  document.addEventListener("yt-navigate-finish", handleNavigation);
  window.addEventListener("popstate", handleNavigation);

  setInterval(() => {
    if (lastPathname !== location.pathname) {
      handleNavigation();
    }
  }, 1000);
}

function handleNavigation() {
  lastPathname = location.pathname;
  scheduleFilter();
}

function injectHideStyles() {
  if (document.getElementById("yt-feed-customiser-style")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "yt-feed-customiser-style";
  style.textContent = `
    .${HIDDEN_CLASS} {
      display: none !important;
    }
  `;
  document.documentElement.appendChild(style);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
})();
