const STORAGE_KEYS = {
  subscribedChannels: "subscribedChannels",
  lastSyncedAt: "lastSyncedAt",
  filterEnabled: "filterEnabled"
};

const channelCount = document.getElementById("channel-count");
const lastSync = document.getElementById("last-sync");
const pageStatus = document.getElementById("page-status");
const message = document.getElementById("message");
const syncButton = document.getElementById("sync-button");
const filterButton = document.getElementById("filter-button");
const filterToggle = document.getElementById("filter-toggle");

let activeTab = null;

init();

async function init() {
  activeTab = await getActiveTab();
  await ensureDefaults();
  await renderStorageState();
  renderTabState();

  syncButton.addEventListener("click", syncSubscriptions);
  filterButton.addEventListener("click", filterNow);
  filterToggle.addEventListener("change", updateFilterToggle);
}

async function ensureDefaults() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.filterEnabled]: true
  });

  await chrome.storage.local.set({
    [STORAGE_KEYS.subscribedChannels]: stored[STORAGE_KEYS.subscribedChannels],
    [STORAGE_KEYS.filterEnabled]: stored[STORAGE_KEYS.filterEnabled] !== false
  });
}

async function renderStorageState() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.lastSyncedAt]: "",
    [STORAGE_KEYS.filterEnabled]: true
  });

  const channels = stored[STORAGE_KEYS.subscribedChannels] || [];
  channelCount.textContent = String(channels.length);
  lastSync.textContent = formatLastSyncedAt(stored[STORAGE_KEYS.lastSyncedAt]);
  filterToggle.checked = stored[STORAGE_KEYS.filterEnabled] !== false;
}

function renderTabState() {
  const url = activeTab?.url ? new URL(activeTab.url) : null;
  const isYouTube = url?.hostname === "www.youtube.com";
  const isSubscriptionsPage = isYouTube && url.pathname === "/feed/channels";
  const isHomePage = isYouTube && (url.pathname === "/" || url.pathname === "/feed/recommendations");

  syncButton.disabled = !isYouTube;
  filterButton.disabled = !isYouTube;

  if (!isYouTube) {
    pageStatus.textContent = "Open YouTube to use this extension.";
    setMessage("Go to youtube.com/feed/channels to sync your subscriptions.");
    return;
  }

  if (isSubscriptionsPage) {
    pageStatus.textContent = "Ready to sync subscriptions from this page.";
    setMessage("Click sync after the subscriptions page has loaded.");
    return;
  }

  if (isHomePage) {
    pageStatus.textContent = "Ready to filter the YouTube home feed.";
    setMessage("Use Filter now if the page loaded before the extension was ready.");
    return;
  }

  pageStatus.textContent = "You are on YouTube.";
  setMessage("Sync works on /feed/channels. Filtering works on the home page.");
}

async function syncSubscriptions() {
  setBusy(true);
  setMessage("Scanning subscriptions...");

  try {
    const response = await sendMessageToActiveTab({ type: "SYNC_SUBSCRIPTIONS" });

    if (!response?.ok) {
      setMessage(response?.error || "Could not sync subscriptions.");
      return;
    }

    await renderStorageState();
    setMessage(`Saved ${response.count} subscribed channels.`);
  } catch (error) {
    setMessage(error.message || "Could not contact the YouTube tab.");
  } finally {
    setBusy(false);
  }
}

async function filterNow() {
  setBusy(true);
  setMessage("Filtering feed...");

  try {
    const response = await sendMessageToActiveTab({ type: "FILTER_NOW" });

    if (!response?.ok) {
      setMessage(response?.error || "Could not filter this page.");
      return;
    }

    setMessage(`Hidden items on this pass: ${response.hiddenCount || 0}.`);
  } catch (error) {
    setMessage(error.message || "Could not contact the YouTube tab.");
  } finally {
    setBusy(false);
  }
}

async function updateFilterToggle() {
  await chrome.storage.local.set({
    [STORAGE_KEYS.filterEnabled]: filterToggle.checked
  });

  if (isYouTubeTab()) {
    await filterNow();
  } else {
    setMessage(filterToggle.checked ? "Filtering enabled." : "Filtering disabled.");
  }
}

function setBusy(isBusy) {
  syncButton.disabled = isBusy || !isYouTubeTab();
  filterButton.disabled = isBusy || !isYouTubeTab();
  filterToggle.disabled = isBusy;
}

function isYouTubeTab() {
  if (!activeTab?.url) {
    return false;
  }

  try {
    return new URL(activeTab.url).hostname === "www.youtube.com";
  } catch {
    return false;
  }
}

function setMessage(value) {
  message.textContent = value;
}

function formatLastSyncedAt(value) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessageToActiveTab(payload) {
  if (!activeTab?.id) {
    throw new Error("No active tab found.");
  }

  try {
    return await chrome.tabs.sendMessage(activeTab.id, payload);
  } catch (error) {
    if (!isMissingContentScriptError(error)) {
      throw error;
    }

    await injectContentScript();
    return chrome.tabs.sendMessage(activeTab.id, payload);
  }
}

async function injectContentScript() {
  if (!activeTab?.id || !isYouTubeTab()) {
    throw new Error("Open a YouTube tab before using this extension.");
  }

  await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    files: ["content.js"]
  });
}

function isMissingContentScriptError(error) {
  return /Receiving end does not exist|Could not establish connection/i.test(error?.message || "");
}
