// Excerpt Popup Script

// HTML escape helper to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Only allow #rrggbb colors in style attributes / storage
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
function safeColor(color) {
  return typeof color === "string" && HEX_COLOR_RE.test(color)
    ? color
    : "#06b6d4";
}

// Settings defaults and color definitions
const DEFAULT_SETTINGS = {
  markerColor: "yellow",
  showMarkers: true,
  showButton: true,
  theme: "system",
};

const COLOR_MAP = {
  yellow: {
    primary: "#d3ae60",
    hover: "#c49d50",
    bg: "rgba(211, 174, 96, 0.5)",
    bgHover: "rgba(211, 174, 96, 0.7)",
    textOnColor: "#1c3447",
  },
  cyan: {
    primary: "#06b6d4",
    hover: "#0891b2",
    bg: "rgba(6, 182, 212, 0.5)",
    bgHover: "rgba(6, 182, 212, 0.7)",
    textOnColor: "#000000",
  },
  green: {
    primary: "#22c55e",
    hover: "#16a34a",
    bg: "rgba(34, 197, 94, 0.5)",
    bgHover: "rgba(34, 197, 94, 0.7)",
    textOnColor: "#000000",
  },
  white: {
    primary: "#ffffff",
    hover: "#e5e5e5",
    bg: "rgba(255, 255, 255, 0.5)",
    bgHover: "rgba(255, 255, 255, 0.7)",
    textOnColor: "#1c3447",
  },
};

// Simple BookmarkStorage class for popup context
class BookmarkStorage {
  constructor() {
    this.storageKey = "bookmarks";
  }

  async getAllBookmarks() {
    const result = await chrome.storage.local.get([this.storageKey]);
    return result[this.storageKey] || {};
  }

  async getBookmarksForVideo(videoId) {
    const allBookmarks = await this.getAllBookmarks();
    return allBookmarks[videoId] || [];
  }

  async saveBookmark(bookmark) {
    const allBookmarks = await this.getAllBookmarks();

    if (!allBookmarks[bookmark.videoId]) {
      allBookmarks[bookmark.videoId] = [];
    }

    // Check for duplicate bookmarks (same start time within 1 second)
    const existingBookmark = allBookmarks[bookmark.videoId].find(
      (b) => Math.abs(b.startTime - bookmark.startTime) < 1,
    );

    if (existingBookmark) {
      Object.assign(existingBookmark, bookmark);
    } else {
      allBookmarks[bookmark.videoId].push(bookmark);
    }

    allBookmarks[bookmark.videoId].sort((a, b) => a.startTime - b.startTime);

    await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
    return bookmark;
  }

  async deleteBookmark(videoId, bookmarkId) {
    const allBookmarks = await this.getAllBookmarks();

    if (!allBookmarks[videoId]) {
      throw new Error("Video not found");
    }

    const initialLength = allBookmarks[videoId].length;
    allBookmarks[videoId] = allBookmarks[videoId].filter(
      (b) => b.id !== bookmarkId,
    );

    if (allBookmarks[videoId].length === initialLength) {
      throw new Error("Bookmark not found");
    }

    if (allBookmarks[videoId].length === 0) {
      delete allBookmarks[videoId];
    }

    await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
    return true;
  }

  async deleteAllBookmarksForVideo(videoId) {
    const allBookmarks = await this.getAllBookmarks();
    delete allBookmarks[videoId];
    await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
    return true;
  }

  async getBookmarkStats() {
    const allBookmarks = await this.getAllBookmarks();
    const stats = {
      totalVideos: Object.keys(allBookmarks).length,
      totalBookmarks: 0,
      videos: {},
    };

    for (const [videoId, bookmarks] of Object.entries(allBookmarks)) {
      stats.totalBookmarks += bookmarks.length;
      stats.videos[videoId] = {
        count: bookmarks.length,
        title: bookmarks[0]?.videoTitle || "Unknown Video",
      };
    }

    return stats;
  }

  async clearAllBookmarks() {
    await chrome.storage.local.set({ [this.storageKey]: {} });
    return true;
  }
}

// Tag colors available for selection
const TAG_COLORS = {
  cyan: "#06b6d4",
  green: "#22c55e",
  purple: "#a855f7",
  pink: "#ec4899",
  orange: "#f97316",
  yellow: "#eab308",
  blue: "#3b82f6",
  red: "#ef4444",
};

// TagStorage class for managing tags and video-tag associations
class TagStorage {
  constructor() {
    this.tagsKey = "tags";
    this.videoTagsKey = "videoTags";
  }

  async getAllTags() {
    const result = await chrome.storage.local.get([this.tagsKey]);
    return result[this.tagsKey] || {};
  }

  async createTag(name, color) {
    const tags = await this.getAllTags();

    // Check for duplicate names (case-insensitive)
    const normalizedName = name.trim().toLowerCase();
    const isDuplicate = Object.values(tags).some(
      (tag) => tag.name.toLowerCase() === normalizedName
    );
    if (isDuplicate) {
      throw new Error("A tag with this name already exists");
    }

    const id = `tag_${Date.now()}`;
    const tag = {
      id,
      name: name.trim(),
      color: safeColor(color),
      createdAt: new Date().toISOString(),
    };

    tags[id] = tag;
    await chrome.storage.local.set({ [this.tagsKey]: tags });
    return tag;
  }

  async updateTag(tagId, updates) {
    const tags = await this.getAllTags();

    if (!tags[tagId]) {
      throw new Error("Tag not found");
    }

    // Check for duplicate names if name is being updated
    if (updates.name) {
      const normalizedName = updates.name.trim().toLowerCase();
      const isDuplicate = Object.values(tags).some(
        (tag) => tag.id !== tagId && tag.name.toLowerCase() === normalizedName
      );
      if (isDuplicate) {
        throw new Error("A tag with this name already exists");
      }
    }

    if (updates.color !== undefined) {
      updates = { ...updates, color: safeColor(updates.color) };
    }
    tags[tagId] = { ...tags[tagId], ...updates };
    await chrome.storage.local.set({ [this.tagsKey]: tags });
    return tags[tagId];
  }

  async deleteTag(tagId) {
    const tags = await this.getAllTags();

    if (!tags[tagId]) {
      throw new Error("Tag not found");
    }

    delete tags[tagId];
    await chrome.storage.local.set({ [this.tagsKey]: tags });

    // Remove this tag from all video associations
    const videoTags = await this.getAllVideoTags();
    let hasChanges = false;

    for (const videoId in videoTags) {
      const index = videoTags[videoId].indexOf(tagId);
      if (index !== -1) {
        videoTags[videoId].splice(index, 1);
        hasChanges = true;

        // Remove empty arrays
        if (videoTags[videoId].length === 0) {
          delete videoTags[videoId];
        }
      }
    }

    if (hasChanges) {
      await chrome.storage.local.set({ [this.videoTagsKey]: videoTags });
    }

    return true;
  }

  async getAllVideoTags() {
    const result = await chrome.storage.local.get([this.videoTagsKey]);
    return result[this.videoTagsKey] || {};
  }

  async getTagsForVideo(videoId) {
    const videoTags = await this.getAllVideoTags();
    const tagIds = videoTags[videoId] || [];
    const tags = await this.getAllTags();

    return tagIds
      .map((id) => tags[id])
      .filter((tag) => tag !== undefined);
  }

  async addTagToVideo(videoId, tagId) {
    const videoTags = await this.getAllVideoTags();

    if (!videoTags[videoId]) {
      videoTags[videoId] = [];
    }

    if (!videoTags[videoId].includes(tagId)) {
      videoTags[videoId].push(tagId);
      await chrome.storage.local.set({ [this.videoTagsKey]: videoTags });
    }

    return true;
  }

  async removeTagFromVideo(videoId, tagId) {
    const videoTags = await this.getAllVideoTags();

    if (!videoTags[videoId]) {
      return true;
    }

    const index = videoTags[videoId].indexOf(tagId);
    if (index !== -1) {
      videoTags[videoId].splice(index, 1);

      if (videoTags[videoId].length === 0) {
        delete videoTags[videoId];
      }

      await chrome.storage.local.set({ [this.videoTagsKey]: videoTags });
    }

    return true;
  }

  async setTagsForVideo(videoId, tagIds) {
    const videoTags = await this.getAllVideoTags();

    if (tagIds.length === 0) {
      delete videoTags[videoId];
    } else {
      videoTags[videoId] = [...tagIds];
    }

    await chrome.storage.local.set({ [this.videoTagsKey]: videoTags });
    return true;
  }

  async getVideosByTag(tagId) {
    const videoTags = await this.getAllVideoTags();
    const videoIds = [];

    for (const [videoId, tags] of Object.entries(videoTags)) {
      if (tags.includes(tagId)) {
        videoIds.push(videoId);
      }
    }

    return videoIds;
  }

  async removeVideoTags(videoId) {
    const videoTags = await this.getAllVideoTags();
    delete videoTags[videoId];
    await chrome.storage.local.set({ [this.videoTagsKey]: videoTags });
    return true;
  }

  async clearAllTags() {
    await chrome.storage.local.set({
      [this.tagsKey]: {},
      [this.videoTagsKey]: {},
    });
    return true;
  }
}

class YouTubeBookmarkerPopup {
  constructor() {
    this.bookmarkStorage = new BookmarkStorage();
    this.tagStorage = new TagStorage();
    this.isOnYouTubeVideo = false;
    this.realTimeUpdateInterval = null;
    this.currentTabId = null;
    this.settings = { ...DEFAULT_SETTINGS };
    this.previousView = null; // Track which view to return to from settings
    this.viewingFromLibrary = false; // Track if viewing bookmarks from library
    this.currentTagFilter = "all"; // "all", "untagged", or tag ID
    this.initializeElements();
    this.setupEventListeners();
    this.loadSettings();
    const loaded = this.checkCurrentPageAndLoad();
    // Opened in a tab for Firefox import: show settings (has the Import button)
    if (new URLSearchParams(location.search).has("import")) {
      loaded.then(() => this.showSettingsView());
    }
  }

  initializeElements() {
    // Form elements
    this.bookmarkForm = document.getElementById("bookmark-form");
    this.startTimeInput = document.getElementById("start-time");
    this.endTimeInput = document.getElementById("end-time");
    this.notesInput = document.getElementById("notes");
    this.getCurrentTimeBtn = document.getElementById("get-current-time");
    this.getEndTimeBtn = document.getElementById("get-end-time");
    this.saveBookmarkBtn = document.getElementById("save-bookmark");
    this.cancelBookmarkBtn = document.getElementById("cancel-bookmark");

    // Video Player View elements
    this.videoPlayerView = document.getElementById("video-player-view");
    this.videoTitleEl = document.getElementById("video-title");
    this.videoThumbnailEl = document.getElementById("video-thumbnail");
    this.videoHeaderTags = document.getElementById("video-header-tags");
    this.bookmarksCountEl = document.getElementById("bookmarks-count");
    this.bookmarksList = document.getElementById("bookmarks-list");
    this.noBookmarksEl = document.getElementById("no-bookmarks");
    this.deleteCurrentVideoBtn = document.getElementById(
      "delete-current-video-btn",
    );
    this.watchVideoBtn = document.querySelector(
      "#bookmarks-section-header .btn-watch-video",
    );

    // Form View elements
    this.bookmarkFormSection = document.getElementById("bookmark-form-section");
    this.contextVideoThumbnail = document.getElementById(
      "context-video-thumbnail",
    );
    this.contextVideoTitle = document.getElementById("context-video-title");

    // Buttons
    this.createBookmarkBtn = document.getElementById("create-bookmark-btn");

    // Container
    this.popupContainer = document.getElementById("popup-container");

    // Settings View elements
    this.settingsView = document.getElementById("settings-view");
    this.settingsBtn = document.getElementById("settings-btn");
    this.settingsBackBtn = document.getElementById("settings-back-btn");
    this.colorOptions = document.querySelectorAll(".color-option");
    this.themeOptions = document.querySelectorAll(".theme-option");
    this.showMarkersToggle = document.getElementById("show-markers");
    this.showButtonToggle = document.getElementById("show-button");
    this.saveStatus = document.getElementById("save-status");

    // Import/Export elements
    this.exportBookmarksBtn = document.getElementById("export-bookmarks-btn");
    this.importBookmarksBtn = document.getElementById("import-bookmarks-btn");
    this.importFileInput = document.getElementById("import-file-input");

    // Danger zone elements
    this.deleteAllDataBtn = document.getElementById("delete-all-data-btn");

    // Tag filter elements
    this.tagFilterBtn = document.getElementById("tag-filter-btn");
    this.tagFilterLabel = document.getElementById("tag-filter-label");

    // Edit video tags button (in video player view)
    this.editVideoTagsBtn = document.getElementById("edit-video-tags-btn");

    // Header search
    this.headerEl = document.getElementById("header");
    this.searchBtn = document.getElementById("search-btn");
    this.headerSearch = document.getElementById("header-search");
    this.searchInput = document.getElementById("search-input");
  }

  setupEventListeners() {
    // Form submission
    this.bookmarkForm.addEventListener("submit", (e) =>
      this.handleBookmarkSubmit(e),
    );

    // Full-page library
    document
      .getElementById("open-library-btn")
      .addEventListener("click", () => this.openLibraryPage());

    // Header search
    this.searchBtn.addEventListener("click", () => {
      if (this.headerSearch.hidden) {
        this.openSearch();
      } else {
        this.closeSearch();
      }
    });
    this.searchInput.addEventListener("input", () => this.applySearch());
    this.searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeSearch();
        this.searchBtn.focus();
      }
    });

    // Get current time button
    this.getCurrentTimeBtn.addEventListener("click", () =>
      this.getCurrentVideoTime(),
    );

    // Get current time for end time button
    this.getEndTimeBtn.addEventListener("click", () =>
      this.getCurrentVideoTimeForEnd(),
    );

    // Time input formatting
    this.startTimeInput.addEventListener("input", (e) =>
      this.formatTimeInput(e.target),
    );
    this.endTimeInput.addEventListener("input", (e) =>
      this.formatTimeInput(e.target),
    );

    // Create bookmark button
    if (this.createBookmarkBtn) {
      this.createBookmarkBtn.addEventListener("click", () =>
        this.showBookmarkForm(),
      );
    }

    // Cancel bookmark button
    if (this.cancelBookmarkBtn) {
      this.cancelBookmarkBtn.addEventListener("click", () =>
        this.hideBookmarkForm(),
      );
    }

    // Watch video button (in bookmarks section header)
    if (this.watchVideoBtn) {
      this.watchVideoBtn.addEventListener("click", () => {
        const videoId = this.currentVideoId;
        if (videoId) {
          this.viewVideoBookmarks(videoId);
        }
      });
    }

    // Delete current video button (in video detail view)
    if (this.deleteCurrentVideoBtn) {
      this.deleteCurrentVideoBtn.addEventListener("click", () =>
        this.deleteCurrentVideo(),
      );
    }

    // View library button (in video player view)
    const viewLibraryBtn = document.getElementById("view-library-btn");
    if (viewLibraryBtn) {
      viewLibraryBtn.addEventListener("click", () => this.navigateToLibrary());
    }

    // Settings button
    if (this.settingsBtn) {
      this.settingsBtn.addEventListener("click", () => this.showSettingsView());
    }

    // Settings back button
    if (this.settingsBackBtn) {
      this.settingsBackBtn.addEventListener("click", () =>
        this.hideSettingsView(),
      );
    }

    // Color selection
    this.colorOptions.forEach((option) => {
      option.addEventListener("click", () => {
        const color = option.dataset.color;
        this.settings.markerColor = color;

        // Update UI
        this.colorOptions.forEach((opt) => opt.classList.remove("selected"));
        option.classList.add("selected");

        this.saveSettings();
      });
    });

    // Theme selection
    this.themeOptions.forEach((option) => {
      option.addEventListener("click", () => {
        const theme = option.dataset.theme;
        this.settings.theme = theme;

        // Update UI
        this.themeOptions.forEach((opt) => opt.classList.remove("selected"));
        option.classList.add("selected");

        this.applyTheme(theme);
        this.saveSettings();
      });
    });

    // Toggle switches
    if (this.showMarkersToggle) {
      this.showMarkersToggle.addEventListener("change", () => {
        this.settings.showMarkers = this.showMarkersToggle.checked;
        this.saveSettings();
      });
    }

    if (this.showButtonToggle) {
      this.showButtonToggle.addEventListener("change", () => {
        this.settings.showButton = this.showButtonToggle.checked;
        this.saveSettings();
      });
    }

    // Export/Import event listeners
    if (this.exportBookmarksBtn) {
      this.exportBookmarksBtn.addEventListener("click", () =>
        this.handleExport(),
      );
    }
    if (this.importBookmarksBtn) {
      this.importBookmarksBtn.addEventListener("click", () => {
        // Firefox closes the toolbar popup when the file picker opens, losing
        // the chosen file. Reopen the popup page in a tab and import there.
        const isFirefox =
          typeof browser !== "undefined" &&
          typeof browser.runtime?.getBrowserInfo === "function";
        const inTab = new URLSearchParams(location.search).has("import");
        if (isFirefox && !inTab) {
          chrome.tabs.create({
            url: chrome.runtime.getURL("popup/popup.html?import=1"),
          });
          window.close();
          return;
        }
        this.importFileInput.click();
      });
    }
    if (this.importFileInput) {
      this.importFileInput.addEventListener("change", (e) =>
        this.handleImportFileSelect(e),
      );
    }

    // Delete all data button
    if (this.deleteAllDataBtn) {
      this.deleteAllDataBtn.addEventListener("click", () =>
        this.showDeleteAllDataModal(),
      );
    }

    // Tag filter button
    if (this.tagFilterBtn) {
      this.tagFilterBtn.addEventListener("click", () =>
        this.showTagFilterDropdown(),
      );
    }

    // Edit video tags button (in video player view)
    if (this.editVideoTagsBtn) {
      this.editVideoTagsBtn.addEventListener("click", async () => {
        if (this.currentVideoId) {
          const videoTitle = this.videoTitleEl?.textContent || "this video";
          await this.showVideoTagEditor(this.currentVideoId, videoTitle);
        }
      });
    }
  }

  async checkCurrentPageAndLoad() {
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      // tab.url is undefined for non-YouTube sites (no "tabs" permission)
      this.isOnYouTubeVideo = !!this.getVideoIdFromUrl(tab && tab.url);

      if (this.isOnYouTubeVideo) {
        // We're on a YouTube video page - show video-specific view
        await this.loadCurrentVideoInfo(tab);
      } else {
        // We're not on a YouTube video page - show history view
        this.stopRealTimeUpdates();
        await this.loadVideoHistory();
      }
    } catch (error) {
      console.error("Error checking current page:", error);
      this.showError("Error loading extension. Please try again.");
    }
  }

  // Returns the video id of a youtube.com/watch URL, or null
  getVideoIdFromUrl(url) {
    if (!url) return null;
    try {
      const u = new URL(url);
      if (!/(^|\.)youtube\.com$/.test(u.hostname) || u.pathname !== "/watch") {
        return null;
      }
      return u.searchParams.get("v") || null;
    } catch (e) {
      return null;
    }
  }

  // Set currentVideoId and a safe videoTitle together: stored bookmarks,
  // then the tab title (minus " - YouTube"), then "Unknown Video".
  async setCurrentVideo(videoId, tabTitle) {
    this.currentVideoId = videoId;
    let title = null;
    try {
      const stored = await this.bookmarkStorage.getBookmarksForVideo(videoId);
      title = (stored.find((b) => b.videoTitle) || {}).videoTitle || null;
    } catch (e) {
      // fall through to the tab title
    }
    if (!title && tabTitle) {
      title = tabTitle.replace(/ - YouTube$/, "").trim() || null;
    }
    this.videoTitle = title || "Unknown Video";
  }

  async loadCurrentVideoInfo(tab) {
    try {
      // Extract video ID from URL
      const videoId = this.getVideoIdFromUrl(tab.url);
      this.editingBookmarkId = null;

      if (!videoId) {
        this.showError("Unable to extract video ID from URL");
        this.showHistoryView();
        await this.loadVideoHistory();
        return;
      }
      await this.setCurrentVideo(videoId, tab.title);

      // Set thumbnail immediately
      const thumbnailUrl = `https://img.youtube.com/vi/${this.currentVideoId}/mqdefault.jpg`;
      if (this.videoThumbnailEl) {
        this.videoThumbnailEl.src = thumbnailUrl;
      }
      if (this.contextVideoThumbnail) {
        this.contextVideoThumbnail.src = thumbnailUrl;
      }

      // Try to get video info with retries (content script may not be ready yet)
      let reached = false;
      try {
        reached = await this.getVideoInfoWithRetry(tab.id, 10, 1000);
      } catch (error) {
        console.error("Error loading video info:", error);
      }

      // Show the video-specific sections
      this.showYouTubeVideoView();

      if (reached) {
        // Start real-time time updates
        this.startRealTimeUpdates(tab.id);
      } else {
        // Content script unreachable: show stored bookmarks with a hint
        this.updateVideoDisplay();
        this.loadBookmarks();
        this.loadVideoTags();
        if (this.createBookmarkBtn) {
          this.createBookmarkBtn.style.display = "none";
        }
        this.showError("Reload the YouTube tab to add bookmarks.");
      }
    } catch (error) {
      console.error("Error loading video info:", error);
      this.showError("Reload the YouTube tab to add bookmarks.");
      this.showYouTubeVideoView();
    }
  }

  async getVideoInfoWithRetry(tabId, maxRetries, delay) {
    let contentScriptInjected = false;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Add timeout to prevent hanging
        const response = await this.sendMessageWithTimeout(
          tabId,
          { action: "getVideoInfo" },
          2000,
        );

        if (response && response.adShowing) {
          // Init is deferred during ads; show the message and stored bookmarks
          if (this.videoTitleEl) {
            this.videoTitleEl.textContent = response.error;
          }
          this.showError(response.error + ", then reopen this popup.");
          this.loadBookmarks();
          return true;
        }

        if (response && response.ready) {
          // Content script is ready; keep existing title if none verified
          if (response.title) this.videoTitle = response.title;
          this.currentTime = response.currentTime || 0;

          this.updateVideoDisplay();
          this.loadBookmarks();
          this.loadVideoTags();
          return true; // Success, exit retry loop
        } else if (response && !response.ready) {
          // Content script responded but not ready yet
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }
        } else if (response && response.error) {
          // Content script returned an error
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          } else {
            throw new Error(response.error);
          }
        }
      } catch (error) {
        // Check if it's a connection error (content script not injected)
        const isConnectionError =
          error.message.includes("Could not establish connection") ||
          error.message.includes("Receiving end does not exist");

        if (isConnectionError && !contentScriptInjected) {
          // Try to inject the content script programmatically
          try {
            await chrome.scripting.executeScript({
              target: { tabId: tabId },
              files: ["content/content-script.js"],
            });
            await chrome.scripting.insertCSS({
              target: { tabId: tabId },
              files: ["content/content-script.css"],
            });
            contentScriptInjected = true;
            console.log("Content script injected programmatically");
          } catch (injectError) {
            console.debug("Could not inject content script:", injectError);
          }
        }

        // Content script not ready yet, or communication error
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw error; // Re-throw on final attempt
      }
    }

    // If we get here, all retries failed
    return false;
  }

  async sendMessageWithTimeout(tabId, message, timeout = 2000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("Message timeout"));
      }, timeout);

      chrome.tabs.sendMessage(tabId, message, (response) => {
        clearTimeout(timer);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
  }

  updateVideoDisplay() {
    if (this.videoTitleEl) {
      this.videoTitleEl.textContent = this.videoTitle;
    }
    if (this.contextVideoTitle) {
      this.contextVideoTitle.textContent = this.videoTitle;
    }
    if (this.startTimeInput) {
      this.startTimeInput.value = this.formatTime(this.currentTime);
    }
  }

  startRealTimeUpdates(tabId) {
    // Clear any existing interval
    this.stopRealTimeUpdates();

    this.currentTabId = tabId;

    // Start polling every 500ms for smooth updates
    this.realTimeUpdateInterval = setInterval(async () => {
      try {
        const response = await this.sendMessageWithTimeout(
          tabId,
          { action: "getCurrentTime" },
          500,
        );

        if (response && response.ready && response.currentTime !== undefined) {
          // Only update if the time has changed significantly
          if (Math.abs((this.currentTime || 0) - response.currentTime) >= 0.5) {
            this.currentTime = response.currentTime;
            // Update bookmark active states
            this.updateBookmarkActiveStates();
          }
        }
      } catch (error) {
        // Silently handle errors during real-time updates
        console.debug("Real-time update error:", error);
      }
    }, 500);
  }

  stopRealTimeUpdates() {
    if (this.realTimeUpdateInterval) {
      clearInterval(this.realTimeUpdateInterval);
      this.realTimeUpdateInterval = null;
      this.currentTabId = null;
    }
  }

  async getCurrentVideoTime() {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const response = await this.sendMessageWithTimeout(
        tab.id,
        { action: "getCurrentTime" },
        2000,
      );

      if (response && response.ready && response.currentTime !== undefined) {
        this.currentTime = response.currentTime;
        this.startTimeInput.value = this.formatTime(this.currentTime);
      } else if (response && response.adShowing) {
        this.showError(response.error);
      } else if (response && !response.ready) {
        this.showError("YouTube page is still loading. Please wait a moment.");
      }
    } catch (error) {
      console.error("Error getting current time:", error);
      this.showError("Unable to get current video time.");
    }
  }

  async getCurrentVideoTimeForEnd() {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const response = await this.sendMessageWithTimeout(
        tab.id,
        { action: "getCurrentTime" },
        2000,
      );

      if (response && response.ready && response.currentTime !== undefined) {
        this.currentTime = response.currentTime;
        this.endTimeInput.value = this.formatTime(this.currentTime);
      } else if (response && response.adShowing) {
        this.showError(response.error);
      } else if (response && !response.ready) {
        this.showError("YouTube page is still loading. Please wait a moment.");
      }
    } catch (error) {
      console.error("Error getting current time:", error);
      this.showError("Unable to get current video time.");
    }
  }

  async handleBookmarkSubmit(e) {
    e.preventDefault();

    if (!this.currentVideoId) {
      this.showError("No video loaded");
      return;
    }

    const startTime = this.parseTime(this.startTimeInput.value);
    const hasEndTime = this.endTimeInput.value.trim() !== "";
    const endTime = hasEndTime ? this.parseTime(this.endTimeInput.value) : null;
    const notes = this.notesInput.value.trim();

    if (startTime === null) {
      this.showError("Start time should look like 12:34 or 1:02:34");
      this.startTimeInput.focus();
      return;
    }

    if (hasEndTime && endTime === null) {
      this.showError("End time should look like 12:34 or 1:02:34");
      this.endTimeInput.focus();
      return;
    }

    if (endTime !== null && endTime <= startTime) {
      this.showError("End time must be after start time");
      return;
    }

    this.setLoading(true);

    try {
      if (this.editingBookmarkId != null) {
        // Edit: update the existing bookmark in place by id (no 1s merge)
        const editingId = String(this.editingBookmarkId);
        const allBookmarks = await this.bookmarkStorage.getAllBookmarks();
        const list = allBookmarks[this.currentVideoId];
        const existing = Array.isArray(list)
          ? list.find((b) => String(b.id) === editingId)
          : null;
        if (!existing) {
          this.editingBookmarkId = null;
          this.showError("This bookmark no longer exists.");
          return;
        }
        existing.startTime = startTime;
        existing.endTime = endTime;
        existing.notes = notes;
        list.sort((a, b) => a.startTime - b.startTime);
        await chrome.storage.local.set({
          [this.bookmarkStorage.storageKey]: allBookmarks,
        });
      } else {
      const bookmark = {
        id: Date.now().toString(),
        videoId: this.currentVideoId,
        startTime: startTime,
        endTime: endTime,
        notes: notes,
        createdAt: new Date().toISOString(),
        videoTitle: this.videoTitle || "Unknown Video",
      };

      // Save bookmark using storage utility
      await this.saveBookmark(bookmark);
      }

      this.editingBookmarkId = null;

      // Clear form
      this.notesInput.value = "";
      this.endTimeInput.value = "";

      // Hide form and show video player view
      this.hideBookmarkForm();

      // Reload bookmarks list
      await this.loadBookmarks();

      this.showSuccess("Bookmark saved successfully!");
    } catch (error) {
      console.error("Error saving bookmark:", error);
      this.showError("Failed to save bookmark");
    } finally {
      this.setLoading(false);
    }
  }

  async saveBookmark(bookmark) {
    return await this.bookmarkStorage.saveBookmark(bookmark);
  }

  async loadBookmarks() {
    if (!this.currentVideoId) return;

    try {
      const videoBookmarks = await this.bookmarkStorage.getBookmarksForVideo(
        this.currentVideoId,
      );
      this.displayBookmarks(videoBookmarks);
    } catch (error) {
      console.error("Error loading bookmarks:", error);
      this.showError("Failed to load bookmarks");
    }
  }

  async loadVideoTags() {
    if (!this.currentVideoId || !this.videoHeaderTags) return;

    try {
      const tags = await this.tagStorage.getTagsForVideo(this.currentVideoId);
      this.displayVideoTags(tags);
    } catch (error) {
      console.error("Error loading video tags:", error);
    }
  }

  displayVideoTags(tags) {
    if (!this.videoHeaderTags) return;

    if (tags.length === 0) {
      this.videoHeaderTags.innerHTML = "";
      return;
    }

    this.videoHeaderTags.innerHTML = tags
      .map(
        (tag) =>
          `<span class="video-tag-pill" style="background-color: ${safeColor(tag.color)}">${escapeHtml(tag.name)}</span>`
      )
      .join("");
  }

  displayBookmarks(bookmarks) {
    this.bookmarksList.innerHTML = "";

    // Update bookmark count
    if (this.bookmarksCountEl) {
      this.bookmarksCountEl.textContent = bookmarks.length;
    }

    if (bookmarks.length === 0) {
      this.noBookmarksEl.textContent = "No bookmarks found for this video";
      this.noBookmarksEl.style.display = "block";
      return;
    }

    this.noBookmarksEl.style.display = "none";

    bookmarks.forEach((bookmark) => {
      const isActive = this.isBookmarkActive(bookmark);
      const bookmarkEl = this.createBookmarkElement(bookmark, isActive);
      this.bookmarksList.appendChild(bookmarkEl);
    });

    // Keep an open search applied after the list re-renders (e.g. after a delete)
    this.applySearch();
  }

  updateBookmarkActiveStates() {
    // Get all bookmark items and update their active state based on current time
    const bookmarkItems = this.bookmarksList.querySelectorAll(".bookmark-item");
    bookmarkItems.forEach((item, index) => {
      // We need to match the bookmark data - use the time badge to identify
      const timeBadge = item.querySelector(".bookmark-time-badge");
      if (!timeBadge) return;

      // Find the matching bookmark by checking start time from the badge
      const timeText = timeBadge.textContent;
      const hasEndTime = timeText.includes(" - ");

      if (hasEndTime) {
        // Parse the time range from the badge
        const [startStr, endStr] = timeText.split(" - ");
        const startTime = this.parseTime(startStr.trim());
        const endTime = this.parseTime(endStr.trim());

        if (startTime !== null && endTime !== null) {
          const isActive =
            this.currentTime >= startTime && this.currentTime <= endTime;
          item.classList.toggle("active", isActive);
        }
      } else {
        // Point bookmark - never auto-highlight
        item.classList.remove("active");
      }
    });
  }

  isBookmarkActive(bookmark) {
    // Only highlight if we have a current time and the bookmark has an end time (segment)
    if (this.currentTime === undefined || this.currentTime === null) {
      return false;
    }

    // For segment bookmarks (with endTime), check if current time is within the range
    if (bookmark.endTime && bookmark.endTime > bookmark.startTime) {
      return (
        this.currentTime >= bookmark.startTime &&
        this.currentTime <= bookmark.endTime
      );
    }

    // For point bookmarks (no endTime), don't auto-highlight
    return false;
  }

  createBookmarkElement(bookmark, isActive = false) {
    const div = document.createElement("article");
    div.className = `bookmark-item${isActive ? " active" : ""}`;

    const timeRange = bookmark.endTime
      ? `${this.formatTime(bookmark.startTime)} - ${this.formatTime(bookmark.endTime)}`
      : this.formatTime(bookmark.startTime);

    // Split notes into a title and body without showing the same text twice:
    // a short first line becomes the title and the rest is the body; a long
    // first line means the notes are one paragraph, so show them as body only.
    // String() guards against non-string notes from imported files (e.g. a number)
    const notes = String(bookmark.notes ?? "").trim();
    const [firstLine = "", ...restLines] = notes.split("\n");
    let title = "";
    let body = "";
    if (!notes) {
      title = "Untitled Bookmark";
    } else if (firstLine.trim().length <= 60) {
      title = firstLine.trim();
      body = restLines.join("\n").trim();
    } else {
      body = notes;
    }

    div.dataset.search = `${timeRange} ${notes}`.toLowerCase();

    div.innerHTML = `
      <div class="bookmark-header">
        <button type="button" class="bookmark-time-badge" aria-label="Jump to ${escapeHtml(timeRange)}">${escapeHtml(timeRange)}</button>
        <div class="bookmark-actions">
          <button class="bookmark-action-btn btn-edit" data-id="${escapeHtml(bookmark.id)}" title="Edit">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
            </svg>
          </button>
          <button class="bookmark-action-btn btn-more" data-id="${escapeHtml(bookmark.id)}" title="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
            </svg>
          </button>
        </div>
      </div>
      ${title ? `<h3 class="bookmark-title">${escapeHtml(title)}</h3>` : ""}
      ${body ? `<p class="bookmark-notes">${escapeHtml(body)}</p>` : ""}
    `;

    // Add event listeners
    const editBtn = div.querySelector(".btn-edit");
    const moreBtn = div.querySelector(".btn-more");

    // Click on card to jump to time
    div.addEventListener("click", (e) => {
      if (!e.target.closest(".bookmark-action-btn")) {
        this.jumpToBookmark(bookmark.startTime);
      }
    });

    editBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.editBookmark(bookmark);
    });

    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.showBookmarkMenu(bookmark, moreBtn);
    });

    return div;
  }

  showBookmarkMenu(bookmark, button) {
    // Remove existing menu if any
    const existingMenu = document.querySelector(".bookmark-menu");
    if (existingMenu) {
      existingMenu.remove();
    }

    const menu = document.createElement("div");
    menu.className = "bookmark-menu";

    menu.innerHTML = `
      <button class="menu-item" data-action="jump">Jump to time</button>
      <button class="menu-item menu-item-danger" data-action="delete">Delete</button>
    `;

    // Position menu
    const rect = button.getBoundingClientRect();
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.right = `${window.innerWidth - rect.right}px`;

    document.body.appendChild(menu);

    // Handle menu actions
    menu.querySelector('[data-action="jump"]').addEventListener("click", () => {
      this.jumpToBookmark(bookmark.startTime);
      menu.remove();
    });

    menu
      .querySelector('[data-action="delete"]')
      .addEventListener("click", () => {
        this.deleteBookmark(bookmark.id);
        menu.remove();
      });

    // Close menu on click outside
    const closeMenu = (e) => {
      if (!menu.contains(e.target) && e.target !== button) {
        menu.remove();
        document.removeEventListener("click", closeMenu);
      }
    };
    setTimeout(() => document.addEventListener("click", closeMenu), 0);
  }

  async jumpToBookmark(time) {
    try {
      // If viewing from library, open the video at the timestamp
      if (this.viewingFromLibrary && this.currentVideoId) {
        const videoUrl = `https://www.youtube.com/watch?v=${this.currentVideoId}&t=${Math.floor(time)}s`;
        await chrome.tabs.create({ url: videoUrl });
        window.close();
        return;
      }

      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const response = await this.sendMessageWithTimeout(
        tab.id,
        {
          action: "jumpToTime",
          time: time,
        },
        2000,
      );

      if (response && response.success) {
        window.close(); // Close popup after jumping
      } else {
        this.showError(
          (response && response.adShowing && response.error) ||
            "Failed to jump to bookmark",
        );
      }
    } catch (error) {
      console.error("Error jumping to bookmark:", error);
      this.showError("Failed to jump to bookmark");
    }
  }

  editBookmark(bookmark) {
    // Show form and populate with bookmark data
    this.showBookmarkForm();
    this.editingBookmarkId = bookmark.id; // after showBookmarkForm, which clears it

    this.startTimeInput.value = this.formatTime(bookmark.startTime);
    if (bookmark.endTime) {
      this.endTimeInput.value = this.formatTime(bookmark.endTime);
    }
    this.notesInput.value = bookmark.notes || "";
    this.notesInput.focus();
  }

  // Styled replacement for window.confirm(), matching the delete-video modal.
  // Resolves true when the user confirms.
  showConfirmModal({ title, message, confirmLabel = "Delete" }) {
    return new Promise((resolve) => {
      // Only one confirm modal at a time (e.g. double-clicked delete button)
      if (document.getElementById("confirm-modal-title")) {
        resolve(false);
        return;
      }
      const overlay = document.createElement("div");
      overlay.className = "modal-overlay";
      overlay.innerHTML = `
        <div class="modal-content" role="alertdialog" aria-modal="true" aria-labelledby="confirm-modal-title" aria-describedby="confirm-modal-message">
          <div class="modal-header">
            <h3 id="confirm-modal-title">${escapeHtml(title)}</h3>
            <p id="confirm-modal-message">${escapeHtml(message)}</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="modal-btn modal-btn-cancel">Cancel</button>
            <button type="button" class="modal-btn modal-btn-danger">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;

      const onKeydown = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close(false);
        }
      };
      const close = (result) => {
        document.removeEventListener("keydown", onKeydown, true);
        overlay.remove();
        resolve(result);
      };

      overlay
        .querySelector(".modal-btn-cancel")
        .addEventListener("click", () => close(false));
      overlay
        .querySelector(".modal-btn-danger")
        .addEventListener("click", () => close(true));
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) close(false);
      });
      document.addEventListener("keydown", onKeydown, true);

      document.body.appendChild(overlay);
      overlay.querySelector(".modal-btn-cancel").focus();
    });
  }

  async deleteBookmark(bookmarkId) {
    const confirmed = await this.showConfirmModal({
      title: "Delete bookmark",
      message: "This bookmark and its notes will be permanently deleted.",
    });
    if (!confirmed) {
      return;
    }

    try {
      await this.bookmarkStorage.deleteBookmark(
        this.currentVideoId,
        bookmarkId,
      );
      const remaining = await this.bookmarkStorage.getBookmarksForVideo(
        this.currentVideoId,
      );
      if (!remaining || remaining.length === 0) {
        await this.tagStorage.removeVideoTags(this.currentVideoId);
      }
      await this.loadBookmarks();
      this.showSuccess("Bookmark deleted!");
    } catch (error) {
      console.error("Error deleting bookmark:", error);
      this.showError("Failed to delete bookmark");
    }
  }

  // Utility methods
  formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${minutes.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  }

  // Returns seconds, or null for anything that isn't MM:SS or HH:MM:SS
  // (e.g. "12:", "5", "1:75"), so half-typed times never get saved.
  parseTime(timeString) {
    const value = (timeString || "").trim();
    if (!/^\d+(:\d{1,2}){1,2}$/.test(value)) return null;

    const parts = value.split(":").map(Number);
    if (parts[parts.length - 1] > 59) return null;

    if (parts.length === 3) {
      // HH:MM:SS
      if (parts[1] > 59) return null;
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    // MM:SS
    return parts[0] * 60 + parts[1];
  }

  formatTimeInput(input) {
    // Auto-format time input as user types
    let value = input.value.replace(/[^\d:]/g, "");
    const parts = value.split(":");

    if (parts.length > 3) {
      parts.splice(3);
    }

    // Ensure each part has max 2 digits
    parts.forEach((part, index) => {
      if (part.length > 2) {
        parts[index] = part.slice(0, 2);
      }
    });

    input.value = parts.join(":");
  }

  setLoading(loading) {
    this.popupContainer.classList.toggle("loading", loading);
    if (this.saveBookmarkBtn) {
      this.saveBookmarkBtn.disabled = loading;
    }
  }

  showSuccess(message) {
    this.showMessage(message, "success");
  }

  showError(message) {
    this.showMessage(message, "error");
  }

  // ========================================
  // HEADER SEARCH
  // Filters whichever list is on screen: videos in the library view,
  // bookmarks in the video view. Hidden on the form and settings views.
  // ========================================

  getSearchTarget() {
    const historyView = document.getElementById("history-view");
    if (historyView && historyView.style.display !== "none") {
      return {
        items: document.querySelectorAll("#history-list .video-history-item"),
        emptyEl: document.getElementById("no-history"),
        noun: "videos",
      };
    }
    if (this.videoPlayerView && this.videoPlayerView.style.display !== "none") {
      return {
        items: this.bookmarksList.querySelectorAll(".bookmark-item"),
        emptyEl: this.noBookmarksEl,
        noun: "bookmarks",
      };
    }
    return null;
  }

  openSearch() {
    const target = this.getSearchTarget();
    this.searchInput.placeholder =
      target && target.noun === "bookmarks"
        ? "Search this video's bookmarks"
        : "Search videos and notes";
    this.headerSearch.hidden = false;
    this.headerEl.classList.add("is-searching");
    this.searchBtn.setAttribute("aria-expanded", "true");
    this.searchBtn.setAttribute("aria-label", "Close search");
    this.searchBtn.title = "Close search";
    this.searchInput.focus();
  }

  closeSearch() {
    const hadQuery = this.searchInput.value !== "";
    this.searchInput.value = "";
    this.headerSearch.hidden = true;
    this.headerEl.classList.remove("is-searching");
    this.searchBtn.setAttribute("aria-expanded", "false");
    this.searchBtn.setAttribute("aria-label", "Search");
    this.searchBtn.title = "Search";
    if (hadQuery) {
      this.applySearch();
      // Defensive: clear any stale filter on both lists, visible or not
      const lists = [
        [
          document.querySelectorAll("#history-list .video-history-item"),
          document.getElementById("no-history"),
        ],
        [
          this.bookmarksList.querySelectorAll(".bookmark-item"),
          this.noBookmarksEl,
        ],
      ];
      lists.forEach(([items, emptyEl]) => {
        items.forEach((item) => {
          item.hidden = false;
        });
        if (emptyEl && emptyEl.dataset.searchMsg === "1") {
          delete emptyEl.dataset.searchMsg;
          emptyEl.textContent = emptyEl.dataset.origText || "";
          if (items.length > 0) emptyEl.style.display = "none";
        }
      });
    }
  }

  // Search only makes sense on the library and video views.
  setSearchAvailable(available) {
    this.closeSearch();
    this.searchBtn.hidden = !available;
  }

  applySearch() {
    const target = this.getSearchTarget();
    if (!target || target.items.length === 0) return;

    const query = this.searchInput.value.trim().toLowerCase();
    let visibleCount = 0;
    target.items.forEach((item) => {
      const matches = !query || (item.dataset.search || "").includes(query);
      item.hidden = !matches;
      if (matches) visibleCount++;
    });

    if (visibleCount === 0) {
      if (target.emptyEl.dataset.searchMsg !== "1") {
        target.emptyEl.dataset.origText = target.emptyEl.textContent;
        target.emptyEl.dataset.searchMsg = "1";
      }
      target.emptyEl.textContent = `No ${target.noun} match "${this.searchInput.value.trim()}"`;
      target.emptyEl.style.display = "block";
    } else {
      target.emptyEl.style.display = "none";
    }
  }

  showYouTubeVideoView() {
    this.editingBookmarkId = null;
    // Show video player view
    if (this.videoPlayerView) {
      this.videoPlayerView.style.display = "flex";
    }

    // Hide other views
    document.getElementById("history-view").style.display = "none";
    if (this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "none";
    }

    // Show/hide create bookmark button based on whether we're on actual video page
    if (this.createBookmarkBtn) {
      this.createBookmarkBtn.style.display = this.viewingFromLibrary
        ? "none"
        : "flex";
    }

    this.setSearchAvailable(true);
  }

  showBookmarkForm() {
    this.editingBookmarkId = null;
    // Clear search while the video view is still visible
    this.setSearchAvailable(false);
    // Hide video player view
    if (this.videoPlayerView) {
      this.videoPlayerView.style.display = "none";
    }

    // Show form view
    if (this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "flex";
    }

    // Update current time in form
    if (this.startTimeInput && this.currentTime !== undefined) {
      this.startTimeInput.value = this.formatTime(this.currentTime);
    }
  }

  hideBookmarkForm() {
    this.editingBookmarkId = null;
    // Hide form view
    if (this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "none";
    }

    // Show video player view
    if (this.videoPlayerView) {
      this.videoPlayerView.style.display = "flex";
    }
    this.setSearchAvailable(true);

    // Clear form
    if (this.endTimeInput) this.endTimeInput.value = "";
    if (this.notesInput) this.notesInput.value = "";
  }

  showHistoryView() {
    this.editingBookmarkId = null;
    // Show history view
    document.getElementById("history-view").style.display = "block";

    // Hide video-specific views
    if (this.videoPlayerView) {
      this.videoPlayerView.style.display = "none";
    }
    if (this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "none";
    }
    this.setSearchAvailable(true);
  }

  async loadVideoHistory() {
    try {
      const allBookmarks = await this.bookmarkStorage.getAllBookmarks();
      await this.displayVideoHistory(allBookmarks);
      this.showHistoryView();
    } catch (error) {
      console.error("Error loading video history:", error);
      this.showError("Failed to load video history");
    }
  }

  async displayVideoHistory(allBookmarks) {
    const historyList = document.getElementById("history-list");
    const noHistoryEl = document.getElementById("no-history");
    const collectionCount = document.getElementById("collection-count");

    historyList.innerHTML = "";

    // Get all video tags for filtering
    const allVideoTags = await this.tagStorage.getAllVideoTags();
    const allTags = await this.tagStorage.getAllTags();

    // Get unique videos from bookmarks
    const videoMap = new Map();

    Object.entries(allBookmarks).forEach(([videoId, bookmarks]) => {
      if (bookmarks.length > 0) {
        // Get the most recent bookmark for this video to get the title
        const mostRecentBookmark = bookmarks.sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        )[0];

        const title = mostRecentBookmark.videoTitle || "Unknown Video";
        const tags = (allVideoTags[videoId] || [])
          .map((tagId) => allTags[tagId])
          .filter((tag) => tag !== undefined);

        videoMap.set(videoId, {
          videoId,
          title,
          bookmarkCount: bookmarks.length,
          lastBookmarked: mostRecentBookmark.createdAt,
          tags,
          // Library search matches the title, tag names and any bookmark's notes
          searchText: [
            title,
            ...tags.map((tag) => tag.name),
            ...bookmarks.map((b) => b.notes || ""),
          ]
            .join(" ")
            .toLowerCase(),
        });
      }
    });

    // Apply tag filter
    let filteredVideos = Array.from(videoMap.values());

    if (this.currentTagFilter === "untagged") {
      filteredVideos = filteredVideos.filter((video) => video.tags.length === 0);
    } else if (this.currentTagFilter !== "all") {
      filteredVideos = filteredVideos.filter((video) =>
        video.tags.some((tag) => tag.id === this.currentTagFilter)
      );
    }

    // Update collection count (show filtered count)
    const totalVideos = videoMap.size;
    if (collectionCount) {
      if (this.currentTagFilter === "all") {
        collectionCount.textContent = `${totalVideos} Video${totalVideos !== 1 ? "s" : ""}`;
      } else {
        collectionCount.textContent = `${filteredVideos.length} of ${totalVideos} Video${totalVideos !== 1 ? "s" : ""}`;
      }
    }

    if (filteredVideos.length === 0) {
      if (totalVideos === 0) {
        noHistoryEl.textContent = "No bookmarked videos found. Visit a YouTube video to create your first bookmark!";
      } else {
        noHistoryEl.textContent = "No videos match the selected filter.";
      }
      noHistoryEl.style.display = "block";
      return;
    }

    noHistoryEl.style.display = "none";

    // Sort by most recently bookmarked
    const sortedVideos = filteredVideos.sort(
      (a, b) => new Date(b.lastBookmarked) - new Date(a.lastBookmarked),
    );

    sortedVideos.forEach((video) => {
      const videoEl = this.createVideoHistoryElement(video);
      historyList.appendChild(videoEl);
    });

    // Keep an open search applied after the list re-renders
    this.applySearch();
  }

  async showTagFilterDropdown() {
    // Remove existing dropdown if any
    const existingDropdown = document.querySelector(".tag-filter-dropdown");
    if (existingDropdown) {
      existingDropdown.remove();
      return;
    }

    const tags = await this.tagStorage.getAllTags();
    const tagList = Object.values(tags).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    const dropdown = document.createElement("div");
    dropdown.className = "tag-filter-dropdown";

    let dropdownHTML = `
      <button class="tag-filter-option${this.currentTagFilter === "all" ? " selected" : ""}" data-filter="all">
        <span class="tag-filter-option-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7"></rect>
            <rect x="14" y="3" width="7" height="7"></rect>
            <rect x="14" y="14" width="7" height="7"></rect>
            <rect x="3" y="14" width="7" height="7"></rect>
          </svg>
        </span>
        All Videos
      </button>
      <button class="tag-filter-option${this.currentTagFilter === "untagged" ? " selected" : ""}" data-filter="untagged">
        <span class="tag-filter-option-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
            <line x1="7" y1="7" x2="7.01" y2="7"></line>
            <line x1="4" y1="4" x2="20" y2="20"></line>
          </svg>
        </span>
        Untagged
      </button>
    `;

    if (tagList.length > 0) {
      dropdownHTML += `<div class="tag-filter-divider"></div>`;

      tagList.forEach((tag) => {
        const isSelected = this.currentTagFilter === tag.id;
        dropdownHTML += `
          <button class="tag-filter-option${isSelected ? " selected" : ""}" data-filter="${escapeHtml(tag.id)}">
            <span class="tag-filter-color-dot" style="background-color: ${safeColor(tag.color)}"></span>
            ${escapeHtml(tag.name)}
          </button>
        `;
      });
    }

    dropdownHTML += `
      <div class="tag-filter-divider"></div>
      <button class="tag-filter-option tag-filter-manage" data-action="manage">
        <span class="tag-filter-option-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </span>
        Manage Tags
      </button>
    `;

    dropdown.innerHTML = dropdownHTML;

    // Position dropdown below the filter button
    const btnRect = this.tagFilterBtn.getBoundingClientRect();
    dropdown.style.top = `${btnRect.bottom + 4}px`;
    dropdown.style.left = `${btnRect.left}px`;

    document.body.appendChild(dropdown);

    // Handle option clicks
    dropdown.querySelectorAll(".tag-filter-option").forEach((option) => {
      option.addEventListener("click", async (e) => {
        const filter = option.dataset.filter;
        const action = option.dataset.action;

        dropdown.remove();

        if (action === "manage") {
          await this.showTagManagementModal();
          return;
        }

        this.currentTagFilter = filter;
        this.updateTagFilterLabel();
        await this.loadVideoHistory();
      });
    });

    // Close dropdown on click outside
    const closeDropdown = (e) => {
      if (!dropdown.contains(e.target) && e.target !== this.tagFilterBtn) {
        dropdown.remove();
        document.removeEventListener("click", closeDropdown);
      }
    };
    setTimeout(() => document.addEventListener("click", closeDropdown), 0);
  }

  async updateTagFilterLabel() {
    if (!this.tagFilterLabel) return;

    if (this.currentTagFilter === "all") {
      this.tagFilterLabel.textContent = "All Videos";
    } else if (this.currentTagFilter === "untagged") {
      this.tagFilterLabel.textContent = "Untagged";
    } else {
      const tags = await this.tagStorage.getAllTags();
      const tag = tags[this.currentTagFilter];
      if (tag) {
        this.tagFilterLabel.textContent = tag.name;
      } else {
        this.currentTagFilter = "all";
        this.tagFilterLabel.textContent = "All Videos";
      }
    }
  }

  async showTagManagementModal() {
    // Remove existing modal if any to prevent duplicates
    const existingModal = document.getElementById("tag-management-modal");
    if (existingModal) {
      existingModal.remove();
    }

    const tags = await this.tagStorage.getAllTags();
    const tagList = Object.values(tags).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    const colorOptions = Object.entries(TAG_COLORS)
      .map(
        ([name, color]) =>
          `<button type="button" class="tag-color-swatch" data-color="${color}" title="${name}" style="background-color: ${color}"></button>`
      )
      .join("");

    const tagListHTML =
      tagList.length > 0
        ? tagList
            .map(
              (tag) => `
            <div class="tag-management-item" data-tag-id="${escapeHtml(tag.id)}">
              <span class="tag-management-color" style="background-color: ${safeColor(tag.color)}"></span>
              <span class="tag-management-name">${escapeHtml(tag.name)}</span>
              <div class="tag-management-actions">
                <button class="tag-action-btn tag-edit-btn" data-tag-id="${escapeHtml(tag.id)}" title="Edit">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                  </svg>
                </button>
                <button class="tag-action-btn tag-delete-btn" data-tag-id="${escapeHtml(tag.id)}" title="Delete">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </div>
          `
            )
            .join("")
        : '<div class="tag-management-empty">No tags created yet</div>';

    const modalHtml = `
      <div class="modal-overlay" id="tag-management-modal">
        <div class="modal-content tag-management-modal-content">
          <div class="modal-header">
            <h3>Manage Tags</h3>
            <p>Create and organize tags for your videos</p>
          </div>
          <div class="modal-body">
            <div class="tag-create-form">
              <div class="tag-create-input-row">
                <input type="text" id="new-tag-name" placeholder="New tag name" maxlength="30" />
                <button type="button" id="create-tag-btn" class="btn-create-tag">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                  </svg>
                </button>
              </div>
              <div class="tag-color-picker">
                <span class="tag-color-label">Color:</span>
                <div class="tag-color-swatches">
                  ${colorOptions}
                </div>
              </div>
            </div>
            <div class="tag-management-list">
              ${tagListHTML}
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="tag-management-close-btn">Done</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("tag-management-modal");
    const closeBtn = document.getElementById("tag-management-close-btn");
    const createBtn = document.getElementById("create-tag-btn");
    const nameInput = document.getElementById("new-tag-name");
    const colorSwatches = modal.querySelectorAll(".tag-color-swatch");

    // Select first color by default
    let selectedColor = Object.values(TAG_COLORS)[0];
    colorSwatches[0].classList.add("selected");

    // Color swatch selection
    colorSwatches.forEach((swatch) => {
      swatch.addEventListener("click", () => {
        colorSwatches.forEach((s) => s.classList.remove("selected"));
        swatch.classList.add("selected");
        selectedColor = swatch.dataset.color;
      });
    });

    // Create tag
    const createTag = async () => {
      const name = nameInput.value.trim();
      if (!name) {
        this.showError("Please enter a tag name");
        return;
      }

      try {
        const newTag = await this.tagStorage.createTag(name, selectedColor);
        console.log("Tag created:", newTag);
        modal.remove();
        await this.showTagManagementModal();
        this.showSuccess("Tag created!");
      } catch (error) {
        console.error("Error creating tag:", error);
        this.showError(error.message);
      }
    };

    createBtn.addEventListener("click", createTag);
    nameInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        createTag();
      }
    });

    // Edit tag buttons
    modal.querySelectorAll(".tag-edit-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const tagId = btn.dataset.tagId;
        const tag = tags[tagId];
        modal.remove();
        await this.showEditTagModal(tag);
      });
    });

    // Delete tag buttons
    modal.querySelectorAll(".tag-delete-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const tagId = btn.dataset.tagId;
        const tag = tags[tagId];

        const confirmed = await this.showConfirmModal({
          title: "Delete tag",
          message: `Delete "${tag.name}"? It will be removed from all videos.`,
        });
        if (confirmed) {
          try {
            await this.tagStorage.deleteTag(tagId);

            // Reset filter if the deleted tag was selected
            if (this.currentTagFilter === tagId) {
              this.currentTagFilter = "all";
              await this.updateTagFilterLabel();
            }

            modal.remove();
            await this.loadVideoHistory();
            await this.showTagManagementModal();
            this.showSuccess("Tag deleted!");
          } catch (error) {
            console.error("Error deleting tag:", error);
            this.showError(error.message);
          }
        }
      });
    });

    // Close modal
    closeBtn.addEventListener("click", () => modal.remove());

    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });

    // Focus input
    nameInput.focus();
  }

  async showEditTagModal(tag) {
    // Remove existing modal if any to prevent duplicates
    const existingModal = document.getElementById("edit-tag-modal");
    if (existingModal) {
      existingModal.remove();
    }

    const colorOptions = Object.entries(TAG_COLORS)
      .map(
        ([name, color]) =>
          `<button type="button" class="tag-color-swatch${color === tag.color ? " selected" : ""}" data-color="${color}" title="${name}" style="background-color: ${color}"></button>`
      )
      .join("");

    const modalHtml = `
      <div class="modal-overlay" id="edit-tag-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Edit Tag</h3>
            <p>Update tag name and color</p>
          </div>
          <div class="modal-body">
            <div class="tag-edit-form">
              <div class="tag-edit-field">
                <label for="edit-tag-name">Name</label>
                <input type="text" id="edit-tag-name" value="${escapeHtml(tag.name)}" maxlength="30" />
              </div>
              <div class="tag-color-picker">
                <span class="tag-color-label">Color:</span>
                <div class="tag-color-swatches">
                  ${colorOptions}
                </div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="edit-tag-cancel-btn">Cancel</button>
            <button class="modal-btn modal-btn-replace" id="edit-tag-save-btn">Save</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("edit-tag-modal");
    const cancelBtn = document.getElementById("edit-tag-cancel-btn");
    const saveBtn = document.getElementById("edit-tag-save-btn");
    const nameInput = document.getElementById("edit-tag-name");
    const colorSwatches = modal.querySelectorAll(".tag-color-swatch");

    let selectedColor = tag.color;

    // Color swatch selection
    colorSwatches.forEach((swatch) => {
      swatch.addEventListener("click", () => {
        colorSwatches.forEach((s) => s.classList.remove("selected"));
        swatch.classList.add("selected");
        selectedColor = swatch.dataset.color;
      });
    });

    // Save changes
    saveBtn.addEventListener("click", async () => {
      const name = nameInput.value.trim();
      if (!name) {
        this.showError("Please enter a tag name");
        return;
      }

      try {
        await this.tagStorage.updateTag(tag.id, { name, color: selectedColor });
        modal.remove();
        await this.updateTagFilterLabel();
        await this.loadVideoHistory();
        await this.showTagManagementModal();
        this.showSuccess("Tag updated!");
      } catch (error) {
        console.error("Error updating tag:", error);
        this.showError(error.message);
      }
    });

    // Cancel
    cancelBtn.addEventListener("click", async () => {
      modal.remove();
      await this.showTagManagementModal();
    });

    modal.addEventListener("click", async (e) => {
      if (e.target === modal) {
        modal.remove();
        await this.showTagManagementModal();
      }
    });

    // Focus input and select all
    nameInput.focus();
    nameInput.select();
  }

  createVideoHistoryElement(video) {
    const div = document.createElement("div");
    div.className = "video-history-item";
    div.dataset.search = video.searchText || video.title.toLowerCase();

    const thumbnailUrl = `https://img.youtube.com/vi/${video.videoId}/mqdefault.jpg`;

    // Generate tag pills HTML
    const tagPillsHTML = video.tags && video.tags.length > 0
      ? `<div class="video-tags">
          ${video.tags.map((tag) => `<span class="video-tag-pill" style="background-color: ${safeColor(tag.color)}">${escapeHtml(tag.name)}</span>`).join("")}
        </div>`
      : "";

    div.innerHTML = `
      <div class="video-thumbnail-container">
        <img class="video-thumbnail" src="${escapeHtml(thumbnailUrl)}" alt="" loading="lazy" />
      </div>
      <div class="video-history-content">
        <div class="video-history-title">${escapeHtml(video.title)}</div>
        ${tagPillsHTML}
        <div class="video-history-meta">
          <span class="bookmark-icon">🔖</span>
          ${video.bookmarkCount} Bookmark${video.bookmarkCount !== 1 ? "s" : ""}
        </div>
        <div class="video-history-actions">
          <button class="btn-open-bookmarks" data-video-id="${escapeHtml(video.videoId)}">
            Open
          </button>
          <button class="btn-watch-video" data-video-id="${escapeHtml(video.videoId)}">
            Watch
          </button>
          <button class="btn-video-more" data-video-id="${escapeHtml(video.videoId)}" title="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="12" cy="19" r="2"></circle>
            </svg>
          </button>
        </div>
      </div>
    `;

    // Make entire card clickable - open bookmarks view
    div.addEventListener("click", () => this.showVideoBookmarksView(video));

    // Handle "Open Bookmarks" button click
    const openBookmarksBtn = div.querySelector(".btn-open-bookmarks");
    openBookmarksBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.showVideoBookmarksView(video);
    });

    // Handle "Watch Video" button click
    const viewBtn = div.querySelector(".btn-watch-video");
    viewBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.viewVideoBookmarks(video.videoId);
    });

    // Handle more options button click
    const moreBtn = div.querySelector(".btn-video-more");
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.showVideoMenu(video, moreBtn);
    });

    return div;
  }

  showVideoMenu(video, button) {
    // Remove existing menu if any
    const existingMenu = document.querySelector(".video-menu");
    if (existingMenu) {
      existingMenu.remove();
    }

    const menu = document.createElement("div");
    menu.className = "video-menu";

    menu.innerHTML = `
      <button class="menu-item" data-action="open-library">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2"></rect>
          <path d="M9 4v16"></path>
        </svg>
        Open in Full Library
      </button>
      <button class="menu-item" data-action="edit-tags">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
          <line x1="7" y1="7" x2="7.01" y2="7"></line>
        </svg>
        Edit Tags
      </button>
      <button class="menu-item menu-item-danger" data-action="delete">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
        Delete Video
      </button>
    `;

    // Position menu
    const rect = button.getBoundingClientRect();
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.right = `${window.innerWidth - rect.right}px`;

    document.body.appendChild(menu);

    // Handle menu actions
    menu
      .querySelector('[data-action="open-library"]')
      .addEventListener("click", () => {
        menu.remove();
        this.openLibraryPage(video.videoId);
      });

    menu
      .querySelector('[data-action="edit-tags"]')
      .addEventListener("click", async () => {
        menu.remove();
        await this.showVideoTagEditor(video.videoId, video.title);
      });

    menu
      .querySelector('[data-action="delete"]')
      .addEventListener("click", () => {
        menu.remove();
        this.showDeleteVideoModal(
          video.videoId,
          video.title,
          video.bookmarkCount,
        );
      });

    // Close menu on click outside
    const closeMenu = (e) => {
      if (!menu.contains(e.target) && e.target !== button) {
        menu.remove();
        document.removeEventListener("click", closeMenu);
      }
    };
    setTimeout(() => document.addEventListener("click", closeMenu), 0);
  }

  async showVideoTagEditor(videoId, videoTitle) {
    // Remove existing modal if any to prevent duplicates
    const existingModal = document.getElementById("video-tag-editor-modal");
    if (existingModal) {
      existingModal.remove();
    }

    const allTags = await this.tagStorage.getAllTags();
    const tagList = Object.values(allTags).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const videoTagIds = (await this.tagStorage.getAllVideoTags())[videoId] || [];

    const tagCheckboxes =
      tagList.length > 0
        ? tagList
            .map(
              (tag) => `
            <label class="video-tag-checkbox">
              <input type="checkbox" value="${escapeHtml(tag.id)}" ${videoTagIds.includes(tag.id) ? "checked" : ""} />
              <span class="video-tag-checkbox-color" style="background-color: ${safeColor(tag.color)}"></span>
              <span class="video-tag-checkbox-name">${escapeHtml(tag.name)}</span>
            </label>
          `
            )
            .join("")
        : '<div class="video-tag-editor-empty">No tags yet. Create one above.</div>';

    const modalHtml = `
      <div class="modal-overlay" id="video-tag-editor-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Edit Video Tags</h3>
            <p class="video-tag-editor-title">${escapeHtml(videoTitle)}</p>
          </div>
          <div class="modal-body">
            <div class="tag-create-input-row video-tag-create-row">
              <input type="text" id="video-tag-new-name" placeholder="New tag name" maxlength="30" />
              <button class="btn-create-tag" id="video-tag-create-btn" type="button" aria-label="Add tag" title="Add tag">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </button>
            </div>
            <div class="video-tag-editor-list">
              ${tagCheckboxes}
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="video-tag-cancel-btn">Cancel</button>
            <button class="modal-btn modal-btn-replace" id="video-tag-save-btn">Save</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("video-tag-editor-modal");
    const cancelBtn = document.getElementById("video-tag-cancel-btn");
    const saveBtn = document.getElementById("video-tag-save-btn");
    const newTagInput = document.getElementById("video-tag-new-name");
    const createTagBtn = document.getElementById("video-tag-create-btn");
    const tagListEl = modal.querySelector(".video-tag-editor-list");

    // Inline tag creation (tag is assigned to the video only on Save)
    const createInlineTag = async () => {
      const name = newTagInput.value.trim();
      if (!name) {
        this.showError("Please enter a tag name");
        return;
      }
      try {
        const existing = Object.values(await this.tagStorage.getAllTags());
        const palette = Object.values(TAG_COLORS);
        const used = new Set(existing.map((t) => t.color));
        const color =
          palette.find((c) => !used.has(c)) ||
          palette[existing.length % palette.length];

        const tag = await this.tagStorage.createTag(name, color);
        newTagInput.value = "";

        const emptyEl = tagListEl.querySelector(".video-tag-editor-empty");
        if (emptyEl) emptyEl.remove();

        const label = document.createElement("label");
        label.className = "video-tag-checkbox";
        label.innerHTML = `
              <input type="checkbox" value="${escapeHtml(tag.id)}" checked />
              <span class="video-tag-checkbox-color" style="background-color: ${safeColor(tag.color)}"></span>
              <span class="video-tag-checkbox-name">${escapeHtml(tag.name)}</span>
            `;
        const next = Array.from(
          tagListEl.querySelectorAll(".video-tag-checkbox")
        ).find(
          (el) =>
            el.querySelector(".video-tag-checkbox-name").textContent
              .localeCompare(tag.name) > 0
        );
        tagListEl.insertBefore(label, next || null);

        this.showSuccess("Tag created!");
      } catch (error) {
        this.showError(error.message);
      }
    };
    createTagBtn.addEventListener("click", createInlineTag);
    newTagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        createInlineTag();
      }
    });
    if (tagList.length === 0) newTagInput.focus();

    // Save tags
    saveBtn.addEventListener("click", async () => {
      const checkedBoxes = modal.querySelectorAll(
        '.video-tag-checkbox input[type="checkbox"]:checked'
      );
      const selectedTagIds = Array.from(checkedBoxes).map((cb) => cb.value);

      try {
        await this.tagStorage.setTagsForVideo(videoId, selectedTagIds);
        modal.remove();

        // Refresh video header tags if we're in video player view
        if (this.currentVideoId === videoId) {
          await this.loadVideoTags();
        }

        // Refresh library if visible (for tag pills on video cards)
        const historyView = document.getElementById("history-view");
        if (historyView && historyView.style.display !== "none") {
          await this.loadVideoHistory();
        }

        this.showSuccess("Tags updated!");
      } catch (error) {
        console.error("Error saving video tags:", error);
        this.showError(error.message);
      }
    });

    // Cancel
    cancelBtn.addEventListener("click", () => modal.remove());

    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  async viewVideoBookmarks(videoId) {
    try {
      // Open the video in a new tab
      const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
      await chrome.tabs.create({ url: videoUrl });
      window.close(); // Close the popup
    } catch (error) {
      console.error("Error viewing video bookmarks:", error);
      this.showError("Failed to open video");
    }
  }

  // Opens library/library.html in a tab, reusing an open library tab if
  // there is one. Pass a videoId to open the page on that video.
  async openLibraryPage(videoId = null) {
    const baseUrl = chrome.runtime.getURL("library/library.html");
    const url = videoId
      ? `${baseUrl}?v=${encodeURIComponent(videoId)}`
      : baseUrl;

    try {
      // getContexts needs no "tabs" permission (unlike tabs.query + tab.url).
      // Missing in some browsers (e.g. older Safari): just open a new tab.
      const contexts =
        typeof chrome.runtime.getContexts === "function"
          ? await chrome.runtime.getContexts({ contextTypes: ["TAB"] })
          : [];
      const existing = contexts.find(
        (c) => c.documentUrl && c.documentUrl.startsWith(baseUrl) && c.tabId >= 0,
      );
      if (existing) {
        const updated = await chrome.tabs.update(
          existing.tabId,
          videoId ? { active: true, url } : { active: true },
        );
        const windowId = updated ? updated.windowId : existing.windowId;
        await chrome.windows.update(windowId, { focused: true });
      } else {
        await chrome.tabs.create({ url });
      }
      window.close();
    } catch (error) {
      console.error("Error opening library page:", error);
      this.showError("Could not open the library page");
    }
  }

  async navigateToLibrary() {
    // Stop real-time updates when leaving video view
    this.stopRealTimeUpdates();

    // Reset library viewing state
    this.viewingFromLibrary = false;

    // Load and show the library view
    await this.loadVideoHistory();
  }

  async showVideoBookmarksView(video) {
    // Store the selected video info for use in the view
    this.selectedVideoId = video.videoId;
    this.selectedVideoTitle = video.title;

    // Set video info in the video player view
    if (this.videoTitleEl) {
      this.videoTitleEl.textContent = video.title;
    }

    // Set thumbnail
    const thumbnailUrl = `https://img.youtube.com/vi/${video.videoId}/mqdefault.jpg`;
    if (this.videoThumbnailEl) {
      this.videoThumbnailEl.src = thumbnailUrl;
    }

    // Temporarily set currentVideoId to load bookmarks
    const previousVideoId = this.currentVideoId;
    await this.setCurrentVideo(video.videoId, video.title);
    this.editingBookmarkId = null;

    // Load bookmarks and tags for this video
    await this.loadBookmarks();
    await this.loadVideoTags();

    // Show video player view (reusing existing view)
    this.showYouTubeVideoView();

    // Hide the create bookmark button since we're not on the actual video page
    if (this.createBookmarkBtn) {
      this.createBookmarkBtn.style.display = "none";
    }

    // Mark that we're viewing from library (not on actual video page)
    this.viewingFromLibrary = true;
  }

  showDeleteVideoModal(
    videoId,
    videoTitle,
    bookmarkCount,
    closePopupAfter = false,
  ) {
    const modalHtml = `
      <div class="modal-overlay" id="delete-video-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Delete Video</h3>
            <p>This will delete the video and all its bookmarks</p>
          </div>
          <div class="modal-body">
            <div class="stats-group">
              <div class="stats-group-label">Video to Delete</div>
              <div class="stats-row">
                <span>Title</span>
                <span class="stats-value" style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(videoTitle)}</span>
              </div>
              <div class="stats-row">
                <span>Bookmarks</span>
                <span class="stats-value">${bookmarkCount}</span>
              </div>
            </div>
            <div class="danger-warning">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
              </svg>
              <p><strong>Warning:</strong> This action cannot be undone. All ${bookmarkCount} bookmark${bookmarkCount !== 1 ? "s" : ""} for this video will be permanently deleted.</p>
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="delete-video-cancel-btn">Cancel</button>
            <button class="modal-btn modal-btn-danger" id="delete-video-confirm-btn">Delete Video</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("delete-video-modal");
    const cancelBtn = document.getElementById("delete-video-cancel-btn");
    const confirmBtn = document.getElementById("delete-video-confirm-btn");

    const closeModal = () => modal.remove();

    cancelBtn.addEventListener("click", closeModal);

    confirmBtn.addEventListener("click", async () => {
      closeModal();
      await this.deleteVideo(videoId, closePopupAfter);
    });

    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  async deleteVideo(videoId, closePopupAfter = false) {
    try {
      await this.bookmarkStorage.deleteAllBookmarksForVideo(videoId);
      // Also remove any video tags associated with this video
      await this.tagStorage.removeVideoTags(videoId);

      if (closePopupAfter) {
        window.close();
      } else {
        // Reset library viewing state and return to library
        this.viewingFromLibrary = false;
        await this.loadVideoHistory();
        this.showSuccess("Video and all bookmarks deleted!");
      }
    } catch (error) {
      console.error("Error deleting video:", error);
      this.showError("Failed to delete video");
    }
  }

  async deleteCurrentVideo() {
    // Get current video info
    const videoId = this.currentVideoId;
    const videoTitle = this.videoTitleEl?.textContent || "this video";
    const bookmarkCount = parseInt(
      this.bookmarksCountEl?.textContent || "0",
      10,
    );

    // When viewing from library, return to library after delete; otherwise close popup
    const closePopupAfter = !this.viewingFromLibrary;
    this.showDeleteVideoModal(
      videoId,
      videoTitle,
      bookmarkCount,
      closePopupAfter,
    );
  }

  async showDeleteAllDataModal() {
    // Get current stats for the modal
    const stats = await this.bookmarkStorage.getBookmarkStats();

    const modalHtml = `
      <div class="modal-overlay" id="delete-all-data-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Delete All Data</h3>
            <p>Permanently delete all bookmarks and settings</p>
          </div>
          <div class="modal-body">
            <div class="stats-group">
              <div class="stats-group-label">Data to Delete</div>
              <div class="stats-row">
                <span>Total Videos</span>
                <span class="stats-value">${stats.totalVideos}</span>
              </div>
              <div class="stats-row">
                <span>Total Bookmarks</span>
                <span class="stats-value">${stats.totalBookmarks}</span>
              </div>
            </div>
            <div class="danger-warning">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
              </svg>
              <p><strong>Warning:</strong> This action cannot be undone. All your bookmarks, settings, and data will be permanently deleted.</p>
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="delete-all-cancel-btn">Cancel</button>
            <button class="modal-btn modal-btn-danger" id="delete-all-confirm-btn">Delete Everything</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("delete-all-data-modal");
    const cancelBtn = document.getElementById("delete-all-cancel-btn");
    const confirmBtn = document.getElementById("delete-all-confirm-btn");

    const closeModal = () => modal.remove();

    cancelBtn.addEventListener("click", closeModal);

    confirmBtn.addEventListener("click", async () => {
      closeModal();
      await this.deleteAllData();
    });

    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  async deleteAllData() {
    try {
      // Clear all bookmarks
      await this.bookmarkStorage.clearAllBookmarks();

      // Clear all tags
      await this.tagStorage.clearAllTags();

      // Reset tag filter
      this.currentTagFilter = "all";
      this.updateTagFilterLabel();

      // Reset settings to defaults
      await chrome.storage.local.remove(["settings"]);
      this.settings = { ...DEFAULT_SETTINGS };
      this.applySettingsToUI();
      this.applyTheme(this.settings.theme);

      // Refresh the view
      if (!this.isOnYouTubeVideo) {
        await this.loadVideoHistory();
      } else {
        await this.loadBookmarks();
      }

      this.showSuccess("All data deleted successfully!");
    } catch (error) {
      console.error("Error deleting all data:", error);
      this.showError("Failed to delete all data");
    }
  }

  showMessage(message, type) {
    // Remove existing messages
    const existingMessages = document.querySelectorAll(".message");
    existingMessages.forEach((msg) => msg.remove());

    const messageEl = document.createElement("div");
    messageEl.className = `message ${type}`;
    messageEl.textContent = message;

    // Insert after header
    const header = document.getElementById("header");
    if (header && header.nextSibling) {
      header.parentNode.insertBefore(messageEl, header.nextSibling);
    } else {
      this.popupContainer.insertBefore(
        messageEl,
        this.popupContainer.firstChild,
      );
    }

    // Auto-remove after 3 seconds
    setTimeout(() => {
      if (messageEl.parentNode) {
        messageEl.remove();
      }
    }, 3000);
  }

  // Settings methods
  async loadSettings() {
    try {
      const result = await chrome.storage.local.get(["settings"]);
      if (result.settings) {
        this.settings = { ...DEFAULT_SETTINGS, ...result.settings };
        if (!COLOR_MAP[this.settings.markerColor]) this.settings.markerColor = "yellow";
      }
      this.applySettingsToUI();
    } catch (error) {
      console.error("Error loading settings:", error);
    }
  }

  applySettingsToUI() {
    // Apply color selection
    this.colorOptions.forEach((option) => {
      const color = option.dataset.color;
      option.classList.toggle("selected", color === this.settings.markerColor);
    });

    // Apply theme selection
    this.themeOptions.forEach((option) => {
      const theme = option.dataset.theme;
      option.classList.toggle("selected", theme === this.settings.theme);
    });

    // Apply actual theme to document
    this.applyTheme(this.settings.theme);

    // Apply toggle states
    if (this.showMarkersToggle) {
      this.showMarkersToggle.checked = this.settings.showMarkers;
    }
    if (this.showButtonToggle) {
      this.showButtonToggle.checked = this.settings.showButton;
    }
  }

  applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
  }

  async saveSettings() {
    try {
      await chrome.storage.local.set({ settings: this.settings });
      this.showSaveStatus("Settings saved");

      // Notify content scripts about settings change
      this.notifyContentScripts();
    } catch (error) {
      console.error("Error saving settings:", error);
      this.showSaveStatus("Error saving settings", true);
    }
  }

  async notifyContentScripts() {
    try {
      // Get all YouTube tabs and send them a message to refresh settings
      const tabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
      for (const tab of tabs) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            action: "settingsChanged",
            settings: this.settings,
          });
        } catch (e) {
          // Tab might not have content script loaded
          console.debug("Could not notify tab:", tab.id);
        }
      }
    } catch (error) {
      console.error("Error notifying content scripts:", error);
    }
  }

  showSaveStatus(message, isError = false) {
    if (!this.saveStatus) return;

    this.saveStatus.textContent = message;
    this.saveStatus.classList.toggle("saved", !isError);

    // Clear after 2 seconds
    setTimeout(() => {
      if (this.saveStatus) {
        this.saveStatus.textContent = "";
        this.saveStatus.classList.remove("saved");
      }
    }, 2000);
  }

  showSettingsView() {
    // Track which view we came from
    if (this.videoPlayerView && this.videoPlayerView.style.display !== "none") {
      this.previousView = "video";
    } else if (
      this.bookmarkFormSection &&
      this.bookmarkFormSection.style.display !== "none"
    ) {
      this.previousView = "form";
    } else {
      this.previousView = "history";
    }

    // Clear search while the current list is still visible
    this.setSearchAvailable(false);

    // Hide all other views
    if (this.videoPlayerView) {
      this.videoPlayerView.style.display = "none";
    }
    if (this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "none";
    }
    const historyView = document.getElementById("history-view");
    if (historyView) {
      historyView.style.display = "none";
    }

    // Show settings view
    if (this.settingsView) {
      this.settingsView.style.display = "flex";
    }
  }

  hideSettingsView() {
    // Hide settings view
    if (this.settingsView) {
      this.settingsView.style.display = "none";
    }
    this.setSearchAvailable(this.previousView !== "form");

    // Return to previous view
    if (this.previousView === "video" && this.videoPlayerView) {
      this.videoPlayerView.style.display = "flex";
    } else if (this.previousView === "form" && this.bookmarkFormSection) {
      this.bookmarkFormSection.style.display = "flex";
    } else {
      // Settings was opened from the library: go back to the library
      const historyView = document.getElementById("history-view");
      if (historyView) {
        historyView.style.display = "block";
      }
    }
  }

  // Import/Export methods
  async handleExport() {
    try {
      const allBookmarks = await this.bookmarkStorage.getAllBookmarks();
      const allTags = await this.tagStorage.getAllTags();
      const allVideoTags = await this.tagStorage.getAllVideoTags();

      const exportData = {
        version: "1.1",
        exportDate: new Date().toISOString(),
        bookmarks: allBookmarks,
        tags: allTags,
        videoTags: allVideoTags,
      };

      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      // Generate filename with date
      const date = new Date().toISOString().split("T")[0];
      const filename = `youtube-bookmarks-export-${date}.json`;

      // Trigger download
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showSuccess("Bookmarks exported successfully!");
    } catch (error) {
      console.error("Error exporting bookmarks:", error);
      this.showError("Failed to export bookmarks");
    }
  }

  async handleImportFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    // Reset file input for future selections
    this.importFileInput.value = "";

    try {
      const fileContent = await this.readFileAsText(file);
      const importData = JSON.parse(fileContent);

      // Validate import data
      const validationError = this.validateImportData(importData);
      if (validationError) {
        this.showError(validationError);
        return;
      }

      // Calculate stats for the modal
      const importStats = this.calculateImportStats(importData.bookmarks);
      const currentBookmarks = await this.bookmarkStorage.getAllBookmarks();
      const currentStats = this.calculateImportStats(currentBookmarks);
      const mergeStats = this.calculateMergeStats(
        currentBookmarks,
        importData.bookmarks,
      );

      // Show confirmation modal
      this.showImportConfirmationModal({
        exportDate: importData.exportDate,
        importStats,
        currentStats,
        mergeStats,
        importData,
      });
    } catch (error) {
      console.error("Error reading import file:", error);
      if (error instanceof SyntaxError) {
        this.showError("Invalid JSON file. Please select a valid export file.");
      } else {
        this.showError("Failed to read import file");
      }
    }
  }

  readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsText(file);
    });
  }

  validateImportData(data) {
    if (!data || typeof data !== "object") {
      return "Invalid file format";
    }

    if (!data.bookmarks || typeof data.bookmarks !== "object") {
      return "Invalid file format: missing bookmarks data";
    }

    // Validate bookmark structure
    for (const [videoId, bookmarks] of Object.entries(data.bookmarks)) {
      if (!Array.isArray(bookmarks)) {
        return "Invalid bookmark data structure";
      }

      for (const bookmark of bookmarks) {
        if (
          !bookmark.id ||
          !bookmark.videoId ||
          typeof bookmark.startTime !== "number"
        ) {
          return "Invalid bookmark structure: missing required fields";
        }
      }
    }

    // Tags and videoTags are optional (v1.1+): drop invalid entries and
    // count them so the user can be told. Mutates `data`.
    let skipped = 0;
    if (data.tags !== undefined) {
      const clean = {};
      const raw =
        data.tags && typeof data.tags === "object" && !Array.isArray(data.tags)
          ? Object.values(data.tags)
          : [];
      if (raw.length === 0 && data.tags && Object.keys(data.tags).length) {
        skipped += Object.keys(data.tags).length;
      }
      for (const tag of raw) {
        if (
          tag &&
          typeof tag === "object" &&
          typeof tag.id === "string" &&
          tag.id &&
          typeof tag.name === "string" &&
          tag.name.trim() &&
          typeof tag.color === "string" &&
          HEX_COLOR_RE.test(tag.color)
        ) {
          clean[tag.id] = tag;
        } else {
          skipped++;
        }
      }
      data.tags = clean;
    }
    if (data.videoTags !== undefined) {
      const clean = {};
      const entries =
        data.videoTags &&
        typeof data.videoTags === "object" &&
        !Array.isArray(data.videoTags)
          ? Object.entries(data.videoTags)
          : [];
      for (const [videoId, ids] of entries) {
        if (Array.isArray(ids)) {
          const valid = ids.filter((id) => typeof id === "string" && id);
          skipped += ids.length - valid.length;
          clean[videoId] = valid;
        } else {
          skipped++;
        }
      }
      data.videoTags = clean;
    }
    data._skipped = skipped;

    return null; // No error
  }

  calculateImportStats(bookmarks) {
    let totalBookmarks = 0;
    const videoCount = Object.keys(bookmarks).length;

    for (const videoBookmarks of Object.values(bookmarks)) {
      totalBookmarks += videoBookmarks.length;
    }

    return { totalBookmarks, videoCount };
  }

  calculateMergeStats(currentBookmarks, importedBookmarks) {
    let newBookmarks = 0;
    let newVideos = 0;

    for (const [videoId, importedVideoBookmarks] of Object.entries(
      importedBookmarks,
    )) {
      const currentVideoBookmarks = currentBookmarks[videoId] || [];

      if (currentVideoBookmarks.length === 0) {
        // New video entirely
        newVideos++;
        newBookmarks += importedVideoBookmarks.length;
      } else {
        // Check for new bookmarks (by ID or by timestamp proximity)
        for (const importedBookmark of importedVideoBookmarks) {
          const isDuplicate = currentVideoBookmarks.some(
            (current) =>
              current.id === importedBookmark.id ||
              Math.abs(current.startTime - importedBookmark.startTime) < 1,
          );
          if (!isDuplicate) {
            newBookmarks++;
          }
        }
      }
    }

    return { newBookmarks, newVideos };
  }

  showImportConfirmationModal(options) {
    const { exportDate, importStats, currentStats, mergeStats, importData } =
      options;

    // Format export date
    const formattedDate = new Date(exportDate).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Create modal HTML
    const modalHtml = `
      <div class="modal-overlay" id="import-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Import Bookmarks</h3>
            <p>Exported on ${formattedDate}</p>
          </div>
          <div class="modal-body">
            <div class="import-stats">
              <div class="stats-group">
                <div class="stats-group-label">Import File</div>
                <div class="stats-row">
                  <span>Bookmarks</span>
                  <span class="stats-value">${importStats.totalBookmarks}</span>
                </div>
                <div class="stats-row">
                  <span>Videos</span>
                  <span class="stats-value">${importStats.videoCount}</span>
                </div>
              </div>
              <div class="stats-group">
                <div class="stats-group-label">Current Data</div>
                <div class="stats-row">
                  <span>Bookmarks</span>
                  <span class="stats-value">${currentStats.totalBookmarks}</span>
                </div>
                <div class="stats-row">
                  <span>Videos</span>
                  <span class="stats-value">${currentStats.videoCount}</span>
                </div>
              </div>
              ${
                mergeStats.newBookmarks > 0
                  ? `
              <div class="stats-group">
                <div class="stats-group-label">Merge Preview</div>
                <div class="stats-row">
                  <span>New bookmarks to add</span>
                  <span class="stats-value">${mergeStats.newBookmarks}</span>
                </div>
                ${
                  mergeStats.newVideos > 0
                    ? `
                <div class="stats-row">
                  <span>New videos</span>
                  <span class="stats-value">${mergeStats.newVideos}</span>
                </div>
                `
                    : ""
                }
              </div>
              `
                  : ""
              }
            </div>
            <div class="import-warning">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
              </svg>
              <p><strong>Replace</strong> will overwrite all existing bookmarks. <strong>Merge</strong> will add new bookmarks while keeping existing ones.</p>
            </div>
          </div>
          <div class="modal-footer">
            <button class="modal-btn modal-btn-cancel" id="import-cancel-btn">Cancel</button>
            <button class="modal-btn modal-btn-merge" id="import-merge-btn">Merge</button>
            <button class="modal-btn modal-btn-replace" id="import-replace-btn">Replace</button>
          </div>
        </div>
      </div>
    `;

    // Insert modal into DOM
    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const modal = document.getElementById("import-modal");
    const cancelBtn = document.getElementById("import-cancel-btn");
    const mergeBtn = document.getElementById("import-merge-btn");
    const replaceBtn = document.getElementById("import-replace-btn");

    // Event handlers
    const closeModal = () => modal.remove();

    cancelBtn.addEventListener("click", closeModal);

    mergeBtn.addEventListener("click", async () => {
      closeModal();
      await this.performImport(importData, "merge");
    });

    replaceBtn.addEventListener("click", async () => {
      closeModal();
      await this.performImport(importData, "replace");
    });

    // Close on overlay click
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  async performImport(importData, mode) {
    try {
      // Build the final state in memory, then write it in one call
      const payload = {};
      const hasTags = !!importData.tags;
      const hasVideoTags = !!importData.videoTags;

      if (mode === "replace") {
        payload.bookmarks = importData.bookmarks;
        if (hasTags) payload.tags = importData.tags;
        if (hasVideoTags) {
          const tagIds = hasTags ? importData.tags : await this.tagStorage.getAllTags();
          payload.videoTags = this.mergeVideoTags({}, importData.videoTags, (id) =>
            tagIds[id] ? id : null,
          );
        }
      } else if (mode === "merge") {
        const currentBookmarks = await this.bookmarkStorage.getAllBookmarks();
        payload.bookmarks = this.mergeBookmarks(
          currentBookmarks,
          importData.bookmarks,
        );

        const currentTags = await this.tagStorage.getAllTags();
        const { tags: mergedTags, idMap } = this.mergeTags(
          currentTags,
          importData.tags || {},
        );
        payload.tags = mergedTags;

        if (hasVideoTags) {
          const currentVideoTags = await this.tagStorage.getAllVideoTags();
          payload.videoTags = this.mergeVideoTags(
            currentVideoTags,
            importData.videoTags,
            (id) => idMap.get(id) || null,
          );
        }
      } else {
        return;
      }

      await chrome.storage.local.set(payload);

      const skipped = importData._skipped
        ? ` (${importData._skipped} invalid tag entries skipped)`
        : "";
      this.showSuccess(
        (mode === "replace"
          ? "Data replaced successfully!"
          : "Data merged successfully!") + skipped,
      );

      // Reset tag filter to "all" to show all imported data
      this.currentTagFilter = "all";
      this.updateTagFilterLabel();

      // Refresh the view if we're on history view
      if (!this.isOnYouTubeVideo) {
        await this.loadVideoHistory();
      } else {
        await this.loadBookmarks();
      }
    } catch (error) {
      console.error("Error importing bookmarks:", error);
      this.showError("Failed to import bookmarks");
    }
  }

  // Returns the merged tags plus a map of imported tag id -> resolved tag id
  // (same-name tags, case-insensitive, resolve to the existing tag).
  mergeTags(currentTags, importedTags) {
    const merged = { ...currentTags };
    const idMap = new Map();
    for (const id of Object.keys(currentTags)) idMap.set(id, id);

    for (const [tagId, tag] of Object.entries(importedTags)) {
      const existingTag = Object.values(merged).find(
        (t) => t.name.toLowerCase() === tag.name.toLowerCase(),
      );

      if (existingTag) {
        idMap.set(tagId, existingTag.id);
      } else {
        // Avoid clobbering a different tag that has the same id
        const id = merged[tagId] ? `${tagId}_${Date.now()}` : tagId;
        merged[id] = { ...tag, id };
        idMap.set(tagId, id);
      }
    }

    return { tags: merged, idMap };
  }

  // resolveId maps an incoming tag id to a stored tag id (or null to drop it)
  mergeVideoTags(currentVideoTags, importedVideoTags, resolveId) {
    const merged = {};
    for (const [videoId, ids] of Object.entries(currentVideoTags)) {
      merged[videoId] = [...ids];
    }

    for (const [videoId, tagIds] of Object.entries(importedVideoTags)) {
      const resolved = tagIds.map(resolveId).filter(Boolean);
      if (resolved.length === 0) continue;
      const list = merged[videoId] || (merged[videoId] = []);
      for (const tagId of resolved) {
        if (!list.includes(tagId)) list.push(tagId);
      }
    }

    return merged;
  }

  mergeBookmarks(currentBookmarks, importedBookmarks) {
    const merged = { ...currentBookmarks };

    for (const [videoId, importedVideoBookmarks] of Object.entries(
      importedBookmarks,
    )) {
      if (!merged[videoId]) {
        // New video - add all bookmarks
        merged[videoId] = [...importedVideoBookmarks];
      } else {
        // Existing video - merge bookmarks
        for (const importedBookmark of importedVideoBookmarks) {
          // Check if bookmark already exists (by ID or timestamp proximity)
          const isDuplicate = merged[videoId].some(
            (existing) =>
              existing.id === importedBookmark.id ||
              Math.abs(existing.startTime - importedBookmark.startTime) < 1,
          );

          if (!isDuplicate) {
            merged[videoId].push(importedBookmark);
          }
        }

        // Sort by start time
        merged[videoId].sort((a, b) => a.startTime - b.startTime);
      }
    }

    return merged;
  }
}

// Initialize popup when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  const popup = new YouTubeBookmarkerPopup();

  // Clean up real-time updates when popup is closed
  window.addEventListener("beforeunload", () => {
    popup.stopRealTimeUpdates();
  });
});
