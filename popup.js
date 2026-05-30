const STORAGE_KEYS = {
  subscribedChannels: "subscribedChannels",
  lastSyncedAt: "lastSyncedAt",
  filterEnabled: "filterEnabled",
  filterType: "filterType",
  blockedKeywords: "blockedKeywords",
  lifetimeShortsHidden: "lifetimeShortsHidden",
  lifetimeVideosHidden: "lifetimeVideosHidden"
};

// --- DOM ELEMENTS ---
const channelCount = document.getElementById("channel-count");
const lastSync = document.getElementById("last-sync");
const preventedCount = document.getElementById("prevented-count");
const pageStatus = document.getElementById("page-status");
const message = document.getElementById("message");
const syncButton = document.getElementById("sync-button");
const filterButton = document.getElementById("filter-button");
const filterToggle = document.getElementById("filter-toggle");

// Profile Selector Bar Elements
const profileSelect = document.getElementById("profile-select");
const profileFilterType = document.getElementById("profile-filter-type");
const addProfileBtn = document.getElementById("add-profile-btn");
const deleteProfileBtn = document.getElementById("delete-profile-btn");

// Tabs & Panels
const tabDashboard = document.getElementById("tab-dashboard");
const tabChannels = document.getElementById("tab-channels");
const tabAdvanced = document.getElementById("tab-advanced");
const panelDashboard = document.getElementById("panel-dashboard");
const panelChannels = document.getElementById("panel-channels");
const panelAdvanced = document.getElementById("panel-advanced");

// Channel Management Panel
const quickActionCard = document.getElementById("quick-action-card");
const quickChannelName = document.getElementById("quick-channel-name");
const quickActionBtn = document.getElementById("quick-action-btn");

const addChannelForm = document.getElementById("add-channel-form");
const addChannelInput = document.getElementById("add-channel-input");
const addFeedback = document.getElementById("add-feedback");

const searchChannelsInput = document.getElementById("search-channels-input");
const searchCount = document.getElementById("search-count");
const channelList = document.getElementById("channel-list");
const noChannelsMessage = document.getElementById("no-channels-message");
const emptyListMessage = document.getElementById("empty-list-message");
const channelsFooterCount = document.getElementById("channels-footer-count");
const clearAllBtn = document.getElementById("clear-all-btn");

// Advanced Tab / Developer Tools Panel
const keywordBlocklistInput = document.getElementById("keyword-blocklist-input");
const saveKeywordsBtn = document.getElementById("save-keywords-btn");
const keywordFeedback = document.getElementById("keyword-feedback");

const bulkJsonInput = document.getElementById("bulk-json-input");
const bulkFeedback = document.getElementById("bulk-feedback");
const bulkImportBtn = document.getElementById("bulk-import-btn");
const bulkExportBtn = document.getElementById("bulk-export-btn");
const resetStatsBtn = document.getElementById("reset-stats-btn");

// --- STATE ---
let activeTab = null;
let savedChannelsList = [];
let detectedActiveChannel = null;

let activeProfile = "Default";
let profiles = {};
let filterType = "whitelist";
let blockedKeywords = [];

// --- INITIALIZATION ---
init();

async function init() {
  activeTab = await getActiveTab();
  await ensureDefaults();
  await loadState();
  renderTabState();
  detectChannelPage();

  // Tab switcher listeners
  tabDashboard.addEventListener("click", () => switchTab("dashboard"));
  tabChannels.addEventListener("click", () => switchTab("channels"));
  tabAdvanced.addEventListener("click", () => switchTab("advanced"));

  // Profile Selector & Type listeners
  profileSelect.addEventListener("change", handleProfileChange);
  profileFilterType.addEventListener("change", handleProfileFilterTypeChange);
  addProfileBtn.addEventListener("click", handleAddProfileClick);
  deleteProfileBtn.addEventListener("click", handleDeleteProfileClick);

  // Dashboard listeners
  syncButton.addEventListener("click", syncSubscriptions);
  filterButton.addEventListener("click", filterNow);
  filterToggle.addEventListener("change", updateFilterToggle);

  // Channels management listeners
  addChannelForm.addEventListener("submit", handleAddChannelSubmit);
  searchChannelsInput.addEventListener("input", handleSearchInput);
  clearAllBtn.addEventListener("click", handleClearAllClick);
  quickActionBtn.addEventListener("click", handleQuickActionClick);

  // Advanced panel listeners
  saveKeywordsBtn.addEventListener("click", handleSaveKeywordsClick);
  bulkImportBtn.addEventListener("click", handleBulkImportClick);
  bulkExportBtn.addEventListener("click", handleBulkExportCopyClick);
  resetStatsBtn.addEventListener("click", handleResetStatsClick);

  // Focus transitions
  addChannelInput.addEventListener("input", () => {
    addFeedback.className = "form-feedback hidden";
  });
  keywordBlocklistInput.addEventListener("input", () => {
    keywordFeedback.className = "form-feedback hidden";
  });
  bulkJsonInput.addEventListener("input", () => {
    bulkFeedback.className = "form-feedback hidden";
  });
}

// Ensures correct default values in local storage, handles migrations
async function ensureDefaults() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.lastSyncedAt]: "",
    [STORAGE_KEYS.filterEnabled]: true,
    activeProfile: "Default",
    profiles: null,
    [STORAGE_KEYS.filterType]: "whitelist",
    [STORAGE_KEYS.blockedKeywords]: [],
    [STORAGE_KEYS.lifetimeShortsHidden]: 0,
    [STORAGE_KEYS.lifetimeVideosHidden]: 0
  });

  let migratedProfiles = stored.profiles;
  let activeProf = stored.activeProfile || "Default";

  // Data migration check
  if (!migratedProfiles) {
    migratedProfiles = {
      "Default": {
        subscribedChannels: stored[STORAGE_KEYS.subscribedChannels] || [],
        lastSyncedAt: stored[STORAGE_KEYS.lastSyncedAt] || "",
        filterType: stored[STORAGE_KEYS.filterType] || "whitelist"
      }
    };
  }

  // Backwards compatibility sync for profile level whitelist/blacklist types
  Object.keys(migratedProfiles).forEach(pName => {
    if (!migratedProfiles[pName].filterType) {
      migratedProfiles[pName].filterType = "whitelist";
    }
  });

  if (!migratedProfiles[activeProf]) {
    activeProf = Object.keys(migratedProfiles)[0] || "Default";
  }

  await chrome.storage.local.set({
    [STORAGE_KEYS.subscribedChannels]: migratedProfiles[activeProf].subscribedChannels || [],
    [STORAGE_KEYS.lastSyncedAt]: migratedProfiles[activeProf].lastSyncedAt || "",
    [STORAGE_KEYS.filterEnabled]: stored[STORAGE_KEYS.filterEnabled] !== false,
    [STORAGE_KEYS.filterType]: migratedProfiles[activeProf].filterType || "whitelist",
    activeProfile: activeProf,
    profiles: migratedProfiles
  });
}

// Loads state from local storage and renders UI
async function loadState() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEYS.subscribedChannels]: [],
    [STORAGE_KEYS.lastSyncedAt]: "",
    [STORAGE_KEYS.filterEnabled]: true,
    activeProfile: "Default",
    profiles: {},
    [STORAGE_KEYS.filterType]: "whitelist",
    [STORAGE_KEYS.blockedKeywords]: [],
    [STORAGE_KEYS.lifetimeShortsHidden]: 0,
    [STORAGE_KEYS.lifetimeVideosHidden]: 0
  });

  savedChannelsList = stored[STORAGE_KEYS.subscribedChannels] || [];
  activeProfile = stored.activeProfile || "Default";
  profiles = stored.profiles || {};
  filterType = stored[STORAGE_KEYS.filterType] || "whitelist";
  blockedKeywords = stored[STORAGE_KEYS.blockedKeywords] || [];

  // Create active profile record if missing
  if (!profiles[activeProfile]) {
    profiles[activeProfile] = {
      subscribedChannels: [],
      lastSyncedAt: "",
      filterType: "whitelist"
    };
  }

  // Detect and sync any changes from Content Script scans
  const cachedChannels = profiles[activeProfile].subscribedChannels || [];
  const currentTimestamp = profiles[activeProfile].lastSyncedAt || "";
  const isSyncDataUpdated = JSON.stringify(cachedChannels) !== JSON.stringify(savedChannelsList) || currentTimestamp !== stored[STORAGE_KEYS.lastSyncedAt];

  if (isSyncDataUpdated) {
    profiles[activeProfile].subscribedChannels = savedChannelsList;
    profiles[activeProfile].lastSyncedAt = stored[STORAGE_KEYS.lastSyncedAt];
    await chrome.storage.local.set({ profiles: profiles });
  }

  // Render profiles selector
  renderProfileSelectOptions();

  // Update profile type select
  profileFilterType.value = filterType;

  // Sync values to DOM
  channelCount.textContent = String(savedChannelsList.length);
  channelsFooterCount.textContent = `${savedChannelsList.length} channel${savedChannelsList.length === 1 ? '' : 's'}`;
  lastSync.textContent = formatLastSyncedAt(profiles[activeProfile].lastSyncedAt || stored[STORAGE_KEYS.lastSyncedAt]);
  filterToggle.checked = stored[STORAGE_KEYS.filterEnabled] !== false;

  // Update lifetime prevented stats
  const totalPrevented = (stored[STORAGE_KEYS.lifetimeShortsHidden] || 0) + (stored[STORAGE_KEYS.lifetimeVideosHidden] || 0);
  preventedCount.textContent = String(totalPrevented);

  // Hydrate clickbait blocker keyword field
  keywordBlocklistInput.value = blockedKeywords.join(", ");

  renderChannelList();
  updateAdvancedExportArea();
}

// Tab navigation handler
function switchTab(targetTab) {
  // Reset tab active indicators
  tabDashboard.classList.remove("active");
  tabDashboard.setAttribute("aria-selected", "false");
  tabChannels.classList.remove("active");
  tabChannels.setAttribute("aria-selected", "false");
  tabAdvanced.classList.remove("active");
  tabAdvanced.setAttribute("aria-selected", "false");

  panelDashboard.classList.remove("active");
  panelChannels.classList.remove("active");
  panelAdvanced.classList.remove("active");

  if (targetTab === "dashboard") {
    tabDashboard.classList.add("active");
    tabDashboard.setAttribute("aria-selected", "true");
    panelDashboard.classList.add("active");
    loadState(); // reload stats on enter
  } else if (targetTab === "channels") {
    tabChannels.classList.add("active");
    tabChannels.setAttribute("aria-selected", "true");
    panelChannels.classList.add("active");
    detectChannelPage();
    renderChannelList();
  } else if (targetTab === "advanced") {
    tabAdvanced.classList.add("active");
    tabAdvanced.setAttribute("aria-selected", "true");
    panelAdvanced.classList.add("active");
    updateAdvancedExportArea();
  }
}

// Renders page tab details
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

// --- PROFILE SELECTION & MANAGEMENT ---

function renderProfileSelectOptions() {
  profileSelect.innerHTML = "";
  Object.keys(profiles).forEach(pName => {
    const opt = document.createElement("option");
    opt.value = pName;
    opt.textContent = pName;
    if (pName === activeProfile) {
      opt.selected = true;
    }
    profileSelect.appendChild(opt);
  });
}

async function handleProfileChange() {
  const selected = profileSelect.value;
  if (!profiles[selected]) return;

  activeProfile = selected;
  savedChannelsList = profiles[selected].subscribedChannels || [];
  filterType = profiles[selected].filterType || "whitelist";
  const lastSynced = profiles[selected].lastSyncedAt || "";

  await chrome.storage.local.set({
    activeProfile: activeProfile,
    [STORAGE_KEYS.subscribedChannels]: savedChannelsList,
    [STORAGE_KEYS.filterType]: filterType,
    [STORAGE_KEYS.lastSyncedAt]: lastSynced
  });

  await loadState();
  detectChannelPage();
  setMessage(`Switched to profile: ${activeProfile}`);
}

async function handleProfileFilterTypeChange() {
  const selectedType = profileFilterType.value;
  filterType = selectedType;

  // Save to active profile record
  profiles[activeProfile].filterType = selectedType;

  await chrome.storage.local.set({
    [STORAGE_KEYS.filterType]: selectedType,
    profiles: profiles
  });

  setMessage(`Profile "${activeProfile}" filtering mode set to ${selectedType}.`);
}

async function handleAddProfileClick() {
  const name = prompt("Enter a name for the new profile:");
  if (name === null) return;

  const cleaned = name.trim();
  if (!cleaned) {
    alert("Profile name cannot be empty.");
    return;
  }

  if (profiles[cleaned]) {
    alert(`A profile named "${cleaned}" already exists.`);
    return;
  }

  // Instantiate profile
  profiles[cleaned] = {
    subscribedChannels: [],
    lastSyncedAt: "",
    filterType: "whitelist"
  };

  activeProfile = cleaned;
  savedChannelsList = [];
  filterType = "whitelist";

  await chrome.storage.local.set({
    profiles: profiles,
    activeProfile: activeProfile,
    [STORAGE_KEYS.subscribedChannels]: savedChannelsList,
    [STORAGE_KEYS.filterType]: filterType,
    [STORAGE_KEYS.lastSyncedAt]: ""
  });

  await loadState();
  detectChannelPage();
  setMessage(`Profile "${cleaned}" created.`);
}

async function handleDeleteProfileClick() {
  if (activeProfile === "Default") {
    alert("The 'Default' profile is system-protected and cannot be deleted.");
    return;
  }

  const keys = Object.keys(profiles);
  if (keys.length <= 1) {
    alert("You must keep at least one active profile.");
    return;
  }

  const confirmDel = confirm(`Are you sure you want to delete profile "${activeProfile}" and all its saved channels?`);
  if (!confirmDel) return;

  // Perform deletion
  delete profiles[activeProfile];

  // Fallback to Default or next available
  const nextProfile = profiles["Default"] ? "Default" : Object.keys(profiles)[0];
  activeProfile = nextProfile;
  savedChannelsList = profiles[nextProfile].subscribedChannels || [];
  filterType = profiles[nextProfile].filterType || "whitelist";
  const lastSynced = profiles[nextProfile].lastSyncedAt || "";

  await chrome.storage.local.set({
    profiles: profiles,
    activeProfile: activeProfile,
    [STORAGE_KEYS.subscribedChannels]: savedChannelsList,
    [STORAGE_KEYS.filterType]: filterType,
    [STORAGE_KEYS.lastSyncedAt]: lastSynced
  });

  await loadState();
  detectChannelPage();
  setMessage(`Profile deleted. Switched to "${activeProfile}".`);
}

// --- TITLE KEYWORDS FILTER MANAGEMENT ---

async function handleSaveKeywordsClick() {
  const rawInput = keywordBlocklistInput.value.trim();
  
  // Split comma separated list, lowercase, trim and clean duplicates
  const list = rawInput
    .split(",")
    .map(k => k.trim())
    .filter(k => k.length > 0);

  blockedKeywords = [...new Set(list)];

  await chrome.storage.local.set({
    [STORAGE_KEYS.blockedKeywords]: blockedKeywords
  });

  showKeywordFeedback("Blocked keywords list saved successfully!", "success");
  setMessage("Title keyword blocklist updated.");

  if (isYouTubeTab()) {
    await filterNow();
  }
}

function showKeywordFeedback(txt, type) {
  keywordFeedback.textContent = txt;
  keywordFeedback.className = `form-feedback ${type}`;
  setTimeout(() => {
    if (keywordFeedback.textContent === txt) {
      keywordFeedback.className = "form-feedback hidden";
    }
  }, 4000);
}

// --- CHANNEL WHITELISHING LOGIC ---

// Detects if current tab is a YouTube channel page
function detectChannelPage() {
  if (!activeTab?.url) {
    quickActionCard.classList.add("hidden");
    return;
  }

  const url = new URL(activeTab.url);
  if (url.hostname !== "www.youtube.com" && url.hostname !== "youtube.com") {
    quickActionCard.classList.add("hidden");
    return;
  }

  const pathname = url.pathname.replace(/\/+$/, "");
  const lowerPath = pathname.toLowerCase();
  let channelPattern = "";

  if (lowerPath.startsWith("/@")) {
    channelPattern = lowerPath;
  } else if (pathname.startsWith("/channel/")) {
    channelPattern = pathname;
  } else if (lowerPath.startsWith("/c/") || lowerPath.startsWith("/user/")) {
    channelPattern = lowerPath;
  }

  if (channelPattern) {
    detectedActiveChannel = channelPattern;
    // Format presentation label
    const friendlyName = channelPattern.startsWith("/@") ? channelPattern.substring(1) : channelPattern;
    quickChannelName.textContent = friendlyName;
    quickActionCard.classList.remove("hidden");
    
    // Check whitelist presence to update quick action button styles
    updateQuickActionButton();
  } else {
    detectedActiveChannel = null;
    quickActionCard.classList.add("hidden");
  }
}

// Adjusts styling on quick add button depending on whitelist status
function updateQuickActionButton() {
  if (!detectedActiveChannel) return;

  const isWhitelisted = savedChannelsList.includes(detectedActiveChannel);
  if (isWhitelisted) {
    quickActionBtn.textContent = "Remove";
    quickActionBtn.style.borderColor = "var(--error-color)";
    quickActionBtn.style.color = "var(--error-color)";
    quickActionBtn.onmouseenter = () => {
      quickActionBtn.style.backgroundColor = "var(--error-color)";
      quickActionBtn.style.color = "#fff";
    };
    quickActionBtn.onmouseleave = () => {
      quickActionBtn.style.backgroundColor = "transparent";
      quickActionBtn.style.color = "var(--error-color)";
    };
  } else {
    quickActionBtn.textContent = "Add to List";
    quickActionBtn.style.borderColor = "var(--accent-color)";
    quickActionBtn.style.color = "var(--text-primary)";
    quickActionBtn.onmouseenter = () => {
      quickActionBtn.style.backgroundColor = "var(--accent-color)";
      quickActionBtn.style.color = "#fff";
    };
    quickActionBtn.onmouseleave = () => {
      quickActionBtn.style.backgroundColor = "transparent";
      quickActionBtn.style.color = "var(--text-primary)";
    };
  }
}

// Click listener for Quick Action block
async function handleQuickActionClick() {
  if (!detectedActiveChannel) return;

  const index = savedChannelsList.indexOf(detectedActiveChannel);
  if (index > -1) {
    // Unsubscribe (Remove)
    savedChannelsList.splice(index, 1);
    await saveChannels();
    showAddFeedback("Removed channel from whitelist.", "success");
    setMessage("Channel removed.");
  } else {
    // Subscribe (Add)
    savedChannelsList.push(detectedActiveChannel);
    savedChannelsList.sort((a, b) => a.localeCompare(b));
    await saveChannels();
    showAddFeedback("Channel added to whitelist!", "success");
    setMessage("Channel added.");
  }

  await loadState();
  updateQuickActionButton();
}

// Normalizes input to match content.js channel keys exactly. Fixes leading slash bug!
function normalizeChannel(input) {
  if (!input || typeof input !== "string") {
    return "";
  }
  let cleaned = input.trim();

  // Case 0: Already normalized handles starting with /@
  if (cleaned.startsWith("/@")) {
    return cleaned.toLowerCase();
  }

  // Case 0.5: Already normalized channel IDs starting with /channel/
  if (cleaned.startsWith("/channel/")) {
    return cleaned; // Keep case sensitivity
  }

  // Case 0.7: Already normalized custom names starting with /c/ or /user/
  if (cleaned.startsWith("/c/") || cleaned.startsWith("/user/")) {
    return cleaned.toLowerCase();
  }

  // Case 1: Full URL e.g. https://www.youtube.com/@johnhammond
  if (cleaned.includes("youtube.com") || cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    try {
      if (!cleaned.startsWith("http://") && !cleaned.startsWith("https://")) {
        cleaned = "https://" + cleaned;
      }
      const url = new URL(cleaned);
      const pathname = url.pathname.replace(/\/+$/, "");
      const lowerPath = pathname.toLowerCase();

      if (lowerPath.startsWith("/@") || lowerPath.startsWith("/channel/") || lowerPath.startsWith("/c/") || lowerPath.startsWith("/user/")) {
        if (pathname.startsWith("/channel/")) {
          return pathname;
        }
        return lowerPath;
      }
      return "";
    } catch {
      // Fail through to fallback
    }
  }

  // Case 2: Handle starting with @ (e.g. @_johnhammond)
  if (cleaned.startsWith("@")) {
    return "/" + cleaned.toLowerCase();
  }

  // Case 3: Direct Channel ID UC...
  if (cleaned.startsWith("UC") && cleaned.length === 24) {
    return "/channel/" + cleaned;
  }

  // Case 4: Plain handle/username e.g. _johnhammond
  if (/^[a-zA-Z0-9_\-\.]+$/.test(cleaned)) {
    return "/@" + cleaned.toLowerCase();
  }

  return "";
}

// Add channel form submission logic
async function handleAddChannelSubmit(e) {
  e.preventDefault();
  const inputVal = addChannelInput.value;
  const normalized = normalizeChannel(inputVal);

  if (!normalized) {
    showAddFeedback("Invalid channel format. Use @handle, URL, or ID.", "error");
    return;
  }

  if (savedChannelsList.includes(normalized)) {
    showAddFeedback("Channel is already saved.", "error");
    return;
  }

  // Save the normalized channel
  savedChannelsList.push(normalized);
  savedChannelsList.sort((a, b) => a.localeCompare(b));
  await saveChannels();

  addChannelInput.value = "";
  showAddFeedback(`Added ${normalized.startsWith("/@") ? normalized.substring(1) : normalized}!`, "success");
  setMessage("New channel whitelisted.");
  
  await loadState();
  updateQuickActionButton();
}

// Renders the list in Tab 2
function renderChannelList() {
  const searchQuery = searchChannelsInput.value.toLowerCase().trim();
  channelList.innerHTML = "";

  const filteredChannels = savedChannelsList.filter(channel => {
    const friendlyName = channel.startsWith("/@") ? channel.substring(1) : channel;
    return friendlyName.toLowerCase().includes(searchQuery);
  });

  // Render Realtime count label
  if (searchQuery) {
    searchCount.textContent = `${filteredChannels.length} / ${savedChannelsList.length}`;
    searchCount.classList.remove("hidden");
  } else {
    searchCount.textContent = "";
    searchCount.classList.add("hidden");
  }

  // Toggle empty states
  if (savedChannelsList.length === 0) {
    emptyListMessage.classList.remove("hidden");
    noChannelsMessage.classList.add("hidden");
    clearAllBtn.disabled = true;
    return;
  } else {
    emptyListMessage.classList.add("hidden");
  }

  if (filteredChannels.length === 0) {
    noChannelsMessage.classList.remove("hidden");
    clearAllBtn.disabled = false;
    return;
  } else {
    noChannelsMessage.classList.add("hidden");
    clearAllBtn.disabled = false;
  }

  // Render each item
  filteredChannels.forEach(channel => {
    const li = document.createElement("li");
    li.className = "channel-item";

    const span = document.createElement("span");
    span.className = "channel-handle";
    span.textContent = channel.startsWith("/@") ? channel.substring(1) : channel;
    span.title = channel; // Tooltip shows full stored key path
    li.appendChild(span);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn-unsubscribe";
    deleteBtn.type = "button";
    deleteBtn.ariaLabel = `Unsubscribe from ${span.textContent}`;
    deleteBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
      </svg>
    `;
    
    deleteBtn.addEventListener("click", async () => {
      li.style.transform = "translateX(-10px)";
      li.style.opacity = "0";
      li.style.transition = "all 0.2s ease";

      setTimeout(async () => {
        const index = savedChannelsList.indexOf(channel);
        if (index > -1) {
          savedChannelsList.splice(index, 1);
          await saveChannels();
          await loadState();
          updateQuickActionButton();
          setMessage("Channel removed.");
        }
      }, 200);
    });

    li.appendChild(deleteBtn);
    channelList.appendChild(li);
  });
}

// List search real-time filter
function handleSearchInput() {
  renderChannelList();
}

// Clear all channels
async function handleClearAllClick() {
  const confirmClear = confirm(`Are you sure you want to clear all channels in profile "${activeProfile}"? This will reset home feed filtering.`);
  if (!confirmClear) return;

  savedChannelsList = [];
  await saveChannels();
  await loadState();
  updateQuickActionButton();
  showAddFeedback("Cleared all channels.", "success");
  setMessage("Cleared channels whitelist.");
}

// Local helper to save channels array to storage
async function saveChannels() {
  profiles[activeProfile].subscribedChannels = savedChannelsList;
  await chrome.storage.local.set({
    [STORAGE_KEYS.subscribedChannels]: savedChannelsList,
    profiles: profiles
  });
}

// Banners inline feedback alerts
function showAddFeedback(txt, type) {
  addFeedback.textContent = txt;
  addFeedback.className = `form-feedback ${type}`;
  
  // Auto fade out feedback after 4 seconds
  setTimeout(() => {
    if (addFeedback.textContent === txt) {
      addFeedback.className = "form-feedback hidden";
    }
  }, 4000);
}

// --- DEVELOPER / BULK OPTIONS PANEL ---

function updateAdvancedExportArea() {
  bulkJsonInput.value = JSON.stringify(savedChannelsList);
}

async function handleBulkImportClick() {
  const rawInput = bulkJsonInput.value.trim();
  if (!rawInput) {
    showBulkFeedback("Please paste a JSON array.", "error");
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawInput);
  } catch (e) {
    showBulkFeedback(`Invalid JSON syntax: ${e.message}`, "error");
    return;
  }

  if (!Array.isArray(parsed)) {
    showBulkFeedback("Invalid JSON array format. Must be like: [\"/@name\", \"/@another\"]", "error");
    return;
  }

  let added = 0;
  let skipped = 0;
  const currentSet = new Set(savedChannelsList);

  parsed.forEach(item => {
    const normalized = normalizeChannel(String(item));
    if (normalized) {
      if (!currentSet.has(normalized)) {
        savedChannelsList.push(normalized);
        currentSet.add(normalized);
        added++;
      } else {
        skipped++;
      }
    } else {
      skipped++;
    }
  });

  if (added === 0) {
    showBulkFeedback(`No new channels added (skipped ${skipped} duplicate/invalid entries).`, "success");
    return;
  }

  savedChannelsList.sort((a, b) => a.localeCompare(b));
  
  // Update storage & profiles representation
  profiles[activeProfile].subscribedChannels = savedChannelsList;
  await chrome.storage.local.set({
    [STORAGE_KEYS.subscribedChannels]: savedChannelsList,
    profiles: profiles
  });

  await loadState();
  detectChannelPage();
  showBulkFeedback(`Successfully imported ${added} channels! (Skipped ${skipped} duplicates/invalid formats).`, "success");
  setMessage(`Imported ${added} channels into "${activeProfile}".`);
}

async function handleBulkExportCopyClick() {
  try {
    await navigator.clipboard.writeText(bulkJsonInput.value);
    showBulkFeedback("Copied JSON array to clipboard!", "success");
  } catch (err) {
    // Fallback selection copy
    bulkJsonInput.select();
    document.execCommand("copy");
    showBulkFeedback("Copied JSON array to clipboard!", "success");
  }
}

async function handleResetStatsClick() {
  const confirmReset = confirm("Are you sure you want to reset all distraction statistics counters to zero?");
  if (!confirmReset) return;

  await chrome.storage.local.set({
    [STORAGE_KEYS.lifetimeShortsHidden]: 0,
    [STORAGE_KEYS.lifetimeVideosHidden]: 0
  });

  await loadState();
  setMessage("Lifetime distraction statistics reset.");
}

function showBulkFeedback(txt, type) {
  bulkFeedback.textContent = txt;
  bulkFeedback.className = `form-feedback ${type}`;
  setTimeout(() => {
    if (bulkFeedback.textContent === txt) {
      bulkFeedback.className = "form-feedback hidden";
    }
  }, 4000);
}

// --- SYNC & FILTER CORE FUNCTIONS ---

async function syncSubscriptions() {
  setBusy(true);
  setMessage("Scanning subscriptions...");

  try {
    const response = await sendMessageToActiveTab({ type: "SYNC_SUBSCRIPTIONS" });

    if (!response?.ok) {
      setMessage(response?.error || "Could not sync subscriptions.");
      return;
    }

    await loadState();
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
