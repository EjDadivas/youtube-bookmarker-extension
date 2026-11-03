// YouTube Bookmarker Background Service Worker

class YouTubeBookmarkerBackground {
    constructor() {
        this.initialize();
    }

    initialize() {
        // Listen for extension installation
        chrome.runtime.onInstalled.addListener(this.onInstalled.bind(this));

        // Listen for extension startup
        chrome.runtime.onStartup.addListener(this.onStartup.bind(this));

        // Listen for messages from content scripts and popup
        chrome.runtime.onMessage.addListener(this.onMessage.bind(this));

        // Set up context menu (optional feature)
        this.setupContextMenu();

        console.log('YouTube Bookmarker background service worker initialized');
    }

    onInstalled(details) {
        console.log('YouTube Bookmarker extension installed/updated:', details.reason);

        if (details.reason === 'install') {
            // First time installation
            this.handleFirstInstall();
        } else if (details.reason === 'update') {
            // Extension update
            this.handleUpdate(details.previousVersion);
        }

        // Initialize default settings
        this.initializeDefaultSettings();
    }

    onStartup() {
        console.log('YouTube Bookmarker extension started');
        // Perform any startup tasks here
    }

    async onMessage(request, sender, sendResponse) {
        try {
            console.log('Background received message:', request.action, 'from:', sender);

            switch (request.action) {
                case 'getBookmarkStats':
                    const stats = await this.getBookmarkStats();
                    sendResponse({ stats });
                    break;

                case 'exportBookmarks':
                    const exportData = await this.exportBookmarks();
                    sendResponse({ data: exportData });
                    break;

                case 'importBookmarks':
                    await this.importBookmarks(request.data);
                    sendResponse({ success: true });
                    break;

                case 'clearAllBookmarks':
                    await this.clearAllBookmarks();
                    sendResponse({ success: true });
                    break;

                case 'searchBookmarks':
                    const results = await this.searchBookmarks(request.query, request.options);
                    sendResponse({ results });
                    break;

                case 'bookmarkCreated':
                    // Handle bookmark creation notification
                    this.onBookmarkCreated(request.bookmark);
                    sendResponse({ success: true });
                    break;

                default:
                    sendResponse({ error: 'Unknown action' });
            }
        } catch (error) {
            console.error('Background message handler error:', error);
            sendResponse({ error: error.message });
        }

        return true; // Keep message channel open for async responses
    }

    async handleFirstInstall() {
        console.log('First time installation - setting up welcome data');

        // Create a welcome bookmark for demonstration
        const welcomeBookmark = {
            id: 'welcome-' + Date.now(),
            videoId: 'dQw4w9WgXcQ', // Rickroll video as example
            startTime: 0,
            endTime: null,
            notes: 'Welcome to YouTube Bookmarker! This is a sample bookmark. Delete this and start creating your own bookmarks.',
            createdAt: new Date().toISOString(),
            videoTitle: 'Welcome to YouTube Bookmarker'
        };

        try {
            const bookmarkStorage = new BookmarkStorage();
            await bookmarkStorage.saveBookmark(welcomeBookmark);
            console.log('Welcome bookmark created');
        } catch (error) {
            console.error('Error creating welcome bookmark:', error);
        }
    }

    async handleUpdate(previousVersion) {
        console.log(`Extension updated from ${previousVersion} to ${chrome.runtime.getManifest().version}`);

        // Handle any data migrations here if needed
        // For example, if the bookmark data structure changed
    }

    async initializeDefaultSettings() {
        try {
            // Initialize default settings
            const defaultSettings = {
                showIndicators: true,
                autoLoadBookmarks: true,
                notificationEnabled: true,
                version: chrome.runtime.getManifest().version
            };

            const result = await chrome.storage.local.get(['settings']);
            const existingSettings = result.settings || {};

            // Merge with defaults
            const settings = { ...defaultSettings, ...existingSettings };
            await chrome.storage.local.set({ settings });

            console.log('Default settings initialized');
        } catch (error) {
            console.error('Error initializing default settings:', error);
        }
    }

    setupContextMenu() {
        // Create context menu item for quick bookmarking
        chrome.contextMenus.create({
            id: 'create-bookmark',
            title: 'Create YouTube Bookmark',
            contexts: ['page'],
            documentUrlPatterns: ['*://*.youtube.com/watch*']
        });

        // Handle context menu clicks
        chrome.contextMenus.onClicked.addListener((info, tab) => {
            if (info.menuItemId === 'create-bookmark') {
                this.handleContextMenuBookmark(tab);
            }
        });
    }

    async handleContextMenuBookmark(tab) {
        try {
            // Get current video time from content script
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getCurrentTime' });

            if (response && response.currentTime !== undefined) {
                // Open popup with pre-filled time
                await chrome.action.openPopup();

                // Send message to popup to pre-fill the time
                setTimeout(() => {
                    chrome.runtime.sendMessage({
                        action: 'prefillBookmarkTime',
                        time: response.currentTime
                    });
                }, 500);
            }
        } catch (error) {
            console.error('Error handling context menu bookmark:', error);
        }
    }

    async getBookmarkStats() {
        try {
            const bookmarkStorage = new BookmarkStorage();
            return await bookmarkStorage.getBookmarkStats();
        } catch (error) {
            console.error('Error getting bookmark stats:', error);
            throw error;
        }
    }

    async exportBookmarks() {
        try {
            const bookmarkStorage = new BookmarkStorage();
            return await bookmarkStorage.exportBookmarks();
        } catch (error) {
            console.error('Error exporting bookmarks:', error);
            throw error;
        }
    }

    async importBookmarks(jsonData) {
        try {
            const bookmarkStorage = new BookmarkStorage();
            await bookmarkStorage.importBookmarks(jsonData);

            // Notify all YouTube tabs to refresh their bookmarks
            const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/watch*' });
            tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, { action: 'refreshBookmarks' }).catch(() => {
                    // Ignore errors for tabs that don't have content script loaded
                });
            });
        } catch (error) {
            console.error('Error importing bookmarks:', error);
            throw error;
        }
    }

    async clearAllBookmarks() {
        try {
            const bookmarkStorage = new BookmarkStorage();
            await bookmarkStorage.clearAllBookmarks();

            // Notify all YouTube tabs to refresh their bookmarks
            const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/watch*' });
            tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, { action: 'refreshBookmarks' }).catch(() => {
                    // Ignore errors for tabs that don't have content script loaded
                });
            });
        } catch (error) {
            console.error('Error clearing bookmarks:', error);
            throw error;
        }
    }

    async searchBookmarks(query, options = {}) {
        try {
            const bookmarkStorage = new BookmarkStorage();
            return await bookmarkStorage.searchBookmarks(query, options);
        } catch (error) {
            console.error('Error searching bookmarks:', error);
            throw error;
        }
    }

    onBookmarkCreated(bookmark) {
        // Handle bookmark creation notifications
        console.log('New bookmark created:', bookmark);

        // Could add browser notification here if enabled in settings
        this.showBookmarkNotification(bookmark);
    }

    async showBookmarkNotification(bookmark) {
        try {
            const settings = await chrome.storage.local.get(['settings']);
            if (settings.settings?.notificationEnabled !== false) {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
                    title: 'Bookmark Created',
                    message: `Bookmarked "${bookmark.videoTitle}" at ${this.formatTime(bookmark.startTime)}`
                });
            }
        } catch (error) {
            console.error('Error showing notification:', error);
        }
    }

    formatTime(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
}

// Simple BookmarkStorage class for background context
class BookmarkStorage {
    constructor() {
        this.storageKey = 'bookmarks';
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

        const existingBookmark = allBookmarks[bookmark.videoId].find(
            b => Math.abs(b.startTime - bookmark.startTime) < 1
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

    async getBookmarkStats() {
        const allBookmarks = await this.getAllBookmarks();
        const stats = {
            totalVideos: Object.keys(allBookmarks).length,
            totalBookmarks: 0,
            videos: {}
        };

        for (const [videoId, bookmarks] of Object.entries(allBookmarks)) {
            stats.totalBookmarks += bookmarks.length;
            stats.videos[videoId] = {
                count: bookmarks.length,
                title: bookmarks[0]?.videoTitle || 'Unknown Video'
            };
        }

        return stats;
    }

    async exportBookmarks() {
        const allBookmarks = await this.getAllBookmarks();
        const exportData = {
            version: '1.0',
            exportDate: new Date().toISOString(),
            bookmarks: allBookmarks
        };
        return JSON.stringify(exportData, null, 2);
    }

    async importBookmarks(jsonData) {
        const importData = JSON.parse(jsonData);

        if (!importData.bookmarks || typeof importData.bookmarks !== 'object') {
            throw new Error('Invalid import data format');
        }

        for (const videoBookmarks of Object.values(importData.bookmarks)) {
            if (!Array.isArray(videoBookmarks)) {
                throw new Error('Invalid bookmark data structure');
            }

            for (const bookmark of videoBookmarks) {
                if (!bookmark.id || !bookmark.videoId || typeof bookmark.startTime !== 'number') {
                    throw new Error('Invalid bookmark structure');
                }
            }
        }

        await chrome.storage.local.set({ [this.storageKey]: importData.bookmarks });
    }

    async clearAllBookmarks() {
        await chrome.storage.local.set({ [this.storageKey]: {} });
    }

    async searchBookmarks(query, options = {}) {
        const allBookmarks = await this.getAllBookmarks();
        const results = [];
        const searchTerm = query.toLowerCase();

        for (const [videoId, bookmarks] of Object.entries(allBookmarks)) {
            for (const bookmark of bookmarks) {
                let matches = false;

                if (bookmark.notes && bookmark.notes.toLowerCase().includes(searchTerm)) {
                    matches = true;
                }

                if (bookmark.videoTitle && bookmark.videoTitle.toLowerCase().includes(searchTerm)) {
                    matches = true;
                }

                if (this.isTimeQuery(searchTerm)) {
                    const querySeconds = this.parseTimeQuery(searchTerm);
                    if (querySeconds !== null && Math.abs(bookmark.startTime - querySeconds) < 10) {
                        matches = true;
                    }
                }

                if (matches) {
                    results.push({
                        ...bookmark,
                        videoId: videoId
                    });
                }
            }
        }

        results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return results;
    }

    isTimeQuery(query) {
        return /^\d{1,2}:\d{2}(:\d{2})?$/.test(query);
    }

    parseTimeQuery(timeString) {
        const parts = timeString.split(':').map(part => parseInt(part, 10));

        if (parts.length === 3) {
            return parts[0] * 3600 + parts[1] * 60 + parts[2];
        } else if (parts.length === 2) {
            return parts[0] * 60 + parts[1];
        }

        return null;
    }
}

// Initialize background service worker
new YouTubeBookmarkerBackground();
