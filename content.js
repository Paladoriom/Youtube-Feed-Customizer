(() => {
if (globalThis.__ytFeedCustomiserContentLoaded) {
  return;
}

globalThis.__ytFeedCustomiserContentLoaded = true;

const STORAGE_KEYS = {
  subscribedChannels: "subscribedChannels",
  lastSyncedAt: "lastSyncedAt",
  filterEnabled: "filterEnabled",
  filterType: "filterType",
  blockedKeywords: "blockedKeywords",
  lifetimeShortsHidden: "lifetimeShortsHidden",
  lifetimeVideosHidden: "lifetimeVideosHidden"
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
let statsFlushTimer = null;

// State Cache
let knownChannels = new Set();
let isFilterEnabled = true;
let filterType = "whitelist"; // "whitelist" or "blacklist"
let blockedKeywords = [];     // Array of lowercase strings

// Session stats accumulator to prevent redundant disk writes
let sessionShortsCount = 0;
let sessionVideosCount = 0;

let lastPathname = location.pathname;

injectHideStyles();
hydrateState();
installNavigationWatcher();

// Browser action/popup messaging listeners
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

// Watch storage shifts to update active filters in real-time
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }

  let needsReFilter = false;

  if (changes[STORAGE_KEYS.subscribedChannels]) {
    knownChannels = new Set(changes[STORAGE_KEYS.subscribedChannels].newValue || []);
    needsReFilter = true;
  }

  if (changes[STORAGE_KEYS.filterEnabled]) {
    isFilterEnabled = changes[STORAGE_KEYS.filterEnabled].newValue !== false;
    needsReFilter = true;
  }

  if (changes[STORAGE_KEYS.filterType]) {
    filterType = changes[STORAGE_KEYS.filterType].newValue || "whitelist";
    needsReFilter = true;
  }

  if (changes[STORAGE_KEYS.blockedKeywords]) {
    blockedKeywords = (changes[STORAGE_KEYS.blockedKeywords].newValue || []).map(k => k.toLowerCase().trim());
    needsReFilter = true;
  }

  if (needsReFilter) {
    scheduleFilter();
  }
});

// Hydrate cached local configurations
async function hydrateState() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.filterEnabled]: true,
    [STORAGE_KEYS.filterType]: "whitelist",
    [STORAGE_KEYS.blockedKeywords]: []
  });

  knownChannels = new Set(stored[STORAGE_KEYS.subscribedChannels] || []);
  isFilterEnabled = stored[STORAGE_KEYS.filterEnabled] !== false;
  filterType = stored[STORAGE_KEYS.filterType] || "whitelist";
  blockedKeywords = (stored[STORAGE_KEYS.blockedKeywords] || []).map(k => k.toLowerCase().trim());

  scheduleFilter();
}

// Synced list triggers scraping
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

// Scrape helper scrolling loop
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

// Reads anchors from scraped channel listing page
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

// Core home feed filtering sweep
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
    const isShorts = isShortsItem(item);
    const isClickbait = hasBlockedKeyword(item);
    const channelId = getVideoChannelId(item);
    
    // Check whitelisting or blacklisting match
    const isChannelFiltered = channelId ? matchChannelFilter(channelId) : true;
    
    const shouldHide = isShorts || isClickbait || isChannelFiltered;
    
    item.classList.toggle(HIDDEN_CLASS, shouldHide);

    if (shouldHide) {
      hiddenCount += 1;
      
      // Lifetime stats accounting (prevent duplicate counting)
      if (!item.hasAttribute("data-ytfc-counted")) {
        item.setAttribute("data-ytfc-counted", "true");
        if (isShorts) {
          sessionShortsCount++;
        } else {
          sessionVideosCount++;
        }
        scheduleStatsFlush();
      }
    } else {
      // If it was previously hidden and counted, but now allowed, decrement accumulator
      if (item.hasAttribute("data-ytfc-counted")) {
        item.removeAttribute("data-ytfc-counted");
        if (isShorts) {
          sessionShortsCount = Math.max(0, sessionShortsCount - 1);
        } else {
          sessionVideosCount = Math.max(0, sessionVideosCount - 1);
        }
        scheduleStatsFlush();
      }
    }
  });

  return hiddenCount;
}

// Fuzzy logic keyword blocker on titles
function hasBlockedKeyword(item) {
  if (blockedKeywords.length === 0) return false;

  const title = getVideoTitle(item);
  if (!title) return false;

  const text = title.toLowerCase().trim();
  return blockedKeywords.some(keyword => text.includes(keyword));
}

// Extracts the video title comprehensively from modern or legacy templates
function getVideoTitle(item) {
  // 1. Check title attribute of H3 or class
  const heading = item.querySelector('.ytLockupMetadataViewModelHeadingReset') || item.querySelector('h3');
  if (heading) {
    const titleAttr = heading.getAttribute("title");
    if (titleAttr) return titleAttr;
  }

  // 2. Check title attribute of legacy #video-title
  const legacyTitle = item.querySelector("#video-title");
  if (legacyTitle) {
    const titleAttr = legacyTitle.getAttribute("title");
    if (titleAttr) return titleAttr;
  }

  // 3. Check for specific title anchor tags
  const titleLink = item.querySelector('a.ytLockupMetadataViewModelTitle') || item.querySelector('.yt-simple-endpoint.ytd-video-renderer');
  if (titleLink) {
    const titleAttr = titleLink.getAttribute("title") || titleLink.getAttribute("aria-label");
    if (titleAttr) return titleAttr;
  }

  // 4. TextContent fallbacks (if no title attributes exist)
  if (heading) return heading.textContent;
  if (legacyTitle) return legacyTitle.textContent;
  if (titleLink) return titleLink.textContent;

  return "";
}


// Logic selector for Whitelist mode vs Blacklist mode
function matchChannelFilter(channelId) {
  const isPresent = knownChannels.has(channelId);

  if (filterType === "blacklist") {
    // Blacklist Mode: Hide if channel is in list
    return isPresent;
  } else {
    // Whitelist Mode (Default): Hide if list is non-empty and channel is NOT in it
    return knownChannels.size > 0 ? !isPresent : false;
  }
}

// Returns channel handle or ID for matching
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

// Checks if element represents a Short video
function isShortsItem(item) {
  return Boolean(
    item.hasAttribute("is-shelf-item") ||
      item.classList.contains("ytd-rich-shelf-renderer") ||
      item.querySelector('a[href^="/shorts/"]') ||
      item.querySelector("ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2")
  );
}

// Normalizes anchor paths to lowercase formats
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
    return pathname; // Keep ID casing sensitive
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

// Schedules writing to disk on a debounced schedule
function scheduleStatsFlush() {
  clearTimeout(statsFlushTimer);
  statsFlushTimer = setTimeout(flushStatsToDisk, 2000);
}

async function flushStatsToDisk() {
  if (sessionShortsCount === 0 && sessionVideosCount === 0) return;

  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.lifetimeShortsHidden]: 0,
    [STORAGE_KEYS.lifetimeVideosHidden]: 0
  });

  const updatedShorts = stored[STORAGE_KEYS.lifetimeShortsHidden] + sessionShortsCount;
  const updatedVideos = stored[STORAGE_KEYS.lifetimeVideosHidden] + sessionVideosCount;

  // Reset session accumulators
  sessionShortsCount = 0;
  sessionVideosCount = 0;

  await chrome.storage.local.set({
    [STORAGE_KEYS.lifetimeShortsHidden]: updatedShorts,
    [STORAGE_KEYS.lifetimeVideosHidden]: updatedVideos
  });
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
    
    /* Reflow YouTube grid cards smoothly to eliminate filtered gaps */
    ytd-rich-grid-row,
    ytd-rich-grid-row > #contents,
    ytd-rich-row-renderer,
    ytd-rich-row-renderer > #contents {
      display: contents !important;
    }
  `;
  document.documentElement.appendChild(style);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
})();
