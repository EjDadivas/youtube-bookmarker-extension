// YouTube Bookmarker Storage Utilities

class BookmarkStorage {
    constructor() {
        this.storageKey = 'bookmarks';
    }

    // Get all bookmarks
    async getAllBookmarks() {
        try {
            const result = await chrome.storage.local.get([this.storageKey]);
            return result[this.storageKey] || {};
        } catch (error) {
            console.error('Error getting all bookmarks:', error);
            throw error;
        }
    }

    // Get bookmarks for a specific video
    async getBookmarksForVideo(videoId) {
        try {
            const allBookmarks = await this.getAllBookmarks();
            return allBookmarks[videoId] || [];
        } catch (error) {
            console.error(`Error getting bookmarks for video ${videoId}:`, error);
            throw error;
        }
    }

    // Save a new bookmark
    async saveBookmark(bookmark) {
        try {
            const allBookmarks = await this.getAllBookmarks();

            if (!allBookmarks[bookmark.videoId]) {
                allBookmarks[bookmark.videoId] = [];
            }

            // Check for duplicate bookmarks (same start time within 1 second)
            const existingBookmark = allBookmarks[bookmark.videoId].find(
                b => Math.abs(b.startTime - bookmark.startTime) < 1
            );

            if (existingBookmark) {
                // Update existing bookmark
                Object.assign(existingBookmark, bookmark);
            } else {
                // Add new bookmark
                allBookmarks[bookmark.videoId].push(bookmark);
            }

            // Sort bookmarks by start time
            allBookmarks[bookmark.videoId].sort((a, b) => a.startTime - b.startTime);

            await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
            return bookmark;
        } catch (error) {
            console.error('Error saving bookmark:', error);
            throw error;
        }
    }

    // Update an existing bookmark
    async updateBookmark(videoId, bookmarkId, updates) {
        try {
            const allBookmarks = await this.getAllBookmarks();

            if (!allBookmarks[videoId]) {
                throw new Error('Video not found');
            }

            const bookmarkIndex = allBookmarks[videoId].findIndex(b => b.id === bookmarkId);

            if (bookmarkIndex === -1) {
                throw new Error('Bookmark not found');
            }

            // Update bookmark
            Object.assign(allBookmarks[videoId][bookmarkIndex], updates);

            // Re-sort if start time changed
            if (updates.startTime !== undefined) {
                allBookmarks[videoId].sort((a, b) => a.startTime - b.startTime);
            }

            await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
            return allBookmarks[videoId][bookmarkIndex];
        } catch (error) {
            console.error('Error updating bookmark:', error);
            throw error;
        }
    }

    // Delete a bookmark
    async deleteBookmark(videoId, bookmarkId) {
        try {
            const allBookmarks = await this.getAllBookmarks();

            if (!allBookmarks[videoId]) {
                throw new Error('Video not found');
            }

            const initialLength = allBookmarks[videoId].length;
            allBookmarks[videoId] = allBookmarks[videoId].filter(b => b.id !== bookmarkId);

            if (allBookmarks[videoId].length === initialLength) {
                throw new Error('Bookmark not found');
            }

            // Remove video entry if no bookmarks left
            if (allBookmarks[videoId].length === 0) {
                delete allBookmarks[videoId];
            }

            await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
            return true;
        } catch (error) {
            console.error('Error deleting bookmark:', error);
            throw error;
        }
    }

    // Delete all bookmarks for a video
    async deleteAllBookmarksForVideo(videoId) {
        try {
            const allBookmarks = await this.getAllBookmarks();
            delete allBookmarks[videoId];
            await chrome.storage.local.set({ [this.storageKey]: allBookmarks });
            return true;
        } catch (error) {
            console.error('Error deleting all bookmarks for video:', error);
            throw error;
        }
    }

    // Get bookmark statistics
    async getBookmarkStats() {
        try {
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
        } catch (error) {
            console.error('Error getting bookmark stats:', error);
            throw error;
        }
    }

    // Export bookmarks as JSON
    async exportBookmarks() {
        try {
            const allBookmarks = await this.getAllBookmarks();
            const exportData = {
                version: '1.0',
                exportDate: new Date().toISOString(),
                bookmarks: allBookmarks
            };
            return JSON.stringify(exportData, null, 2);
        } catch (error) {
            console.error('Error exporting bookmarks:', error);
            throw error;
        }
    }

    // Import bookmarks from JSON
    async importBookmarks(jsonData) {
        try {
            const importData = JSON.parse(jsonData);

            if (!importData.bookmarks || typeof importData.bookmarks !== 'object') {
                throw new Error('Invalid import data format');
            }

            // Validate bookmark structure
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
            return true;
        } catch (error) {
            console.error('Error importing bookmarks:', error);
            throw error;
        }
    }

    // Clear all bookmarks
    async clearAllBookmarks() {
        try {
            await chrome.storage.local.set({ [this.storageKey]: {} });
            return true;
        } catch (error) {
            console.error('Error clearing all bookmarks:', error);
            throw error;
        }
    }

    // Search bookmarks by content
    async searchBookmarks(query, options = {}) {
        try {
            const allBookmarks = await this.getAllBookmarks();
            const results = [];
            const searchTerm = query.toLowerCase();

            for (const [videoId, bookmarks] of Object.entries(allBookmarks)) {
                for (const bookmark of bookmarks) {
                    let matches = false;

                    // Search in notes
                    if (bookmark.notes && bookmark.notes.toLowerCase().includes(searchTerm)) {
                        matches = true;
                    }

                    // Search in video title
                    if (bookmark.videoTitle && bookmark.videoTitle.toLowerCase().includes(searchTerm)) {
                        matches = true;
                    }

                    // Search by time (if query looks like a time)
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

            // Sort by relevance (creation date, newest first)
            results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            return results;
        } catch (error) {
            console.error('Error searching bookmarks:', error);
            throw error;
        }
    }

    // Helper methods
    isTimeQuery(query) {
        // Check if query looks like a time format (MM:SS or HH:MM:SS)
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

// Export for use in other scripts
const bookmarkStorage = new BookmarkStorage();
