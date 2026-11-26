// YouTube Bookmarker Content Script

// HTML escape helper to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// False once the extension was updated/reloaded and this script is orphaned
function isContextValid() {
    try {
        return !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (e) {
        return false;
    }
}

function isContextInvalidatedError(error) {
    return !isContextValid() || !!(error && /Extension context invalidated/i.test(error.message || ''));
}

// Remove UI left behind by a previous, orphaned instance of this script
function removeStaleUi() {
    document.querySelectorAll('.yt-bookmarker-btn, [class*="yt-bookmarker-"]').forEach(el => el.remove());
}

// Color definitions (must match settings.js)
const COLOR_MAP = {
    yellow: {
        primary: '#d3ae60',
        hover: '#c49d50',
        bg: 'rgba(211, 174, 96, 0.5)',
        bgHover: 'rgba(211, 174, 96, 0.7)',
        textOnColor: '#1c3447'
    },
    cyan: {
        primary: '#06b6d4',
        hover: '#0891b2',
        bg: 'rgba(6, 182, 212, 0.5)',
        bgHover: 'rgba(6, 182, 212, 0.7)',
        textOnColor: '#000000'
    },
    green: {
        primary: '#22c55e',
        hover: '#16a34a',
        bg: 'rgba(34, 197, 94, 0.5)',
        bgHover: 'rgba(34, 197, 94, 0.7)',
        textOnColor: '#000000'
    },
    white: {
        primary: '#ffffff',
        hover: '#e5e5e5',
        bg: 'rgba(255, 255, 255, 0.5)',
        bgHover: 'rgba(255, 255, 255, 0.7)',
        textOnColor: '#1c3447'
    },
};

const DEFAULT_SETTINGS = {
    markerColor: 'yellow',
    showMarkers: true,
    showButton: true,
    theme: 'system'
};

class YouTubeContentScript {
    constructor() {
        this.videoId = null;
        this.videoTitle = '';
        this.player = null;
        this.bookmarks = [];
        this.bookmarkIndicators = [];
        this.isInitialized = false;

        // UI elements
        this.bookmarkButton = null;
        this.formPanel = null;
        this.viewPanel = null;
        this.hoverPopup = null;
        this.controlsObserver = null;
        this.hidePopupTimeout = null;
        this.currentPopupBookmark = null;

        // Settings
        this.settings = { ...DEFAULT_SETTINGS };

        this.initialize();
    }

    async initialize() {
        // Load settings first
        await this.loadSettings();

        // Wait for page to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.onPageLoad());
        } else {
            this.onPageLoad();
        }

        // Listen for YouTube's navigation (SPA)
        this.observeUrlChanges();

        // Listen for messages from popup/background
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            this.handleMessage(request, sender, sendResponse);
            return true; // Keep message channel open for async responses
        });

        // Listen for storage changes (from popup)
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'local') {
                if (changes.bookmarks && this.isInitialized) {
                    this.loadBookmarks().then(() => {
                        this.injectBookmarkIndicators();
                    });
                }
                if (changes.settings) {
                    this.settings = { ...DEFAULT_SETTINGS, ...changes.settings.newValue };
                    this.applySettings();
                }
            }
        });

        // Listen for escape key to close any open panel
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.formPanel && this.formPanel.classList.contains('visible')) {
                    this.hideInPageForm();
                }
                if (this.viewPanel && this.viewPanel.classList.contains('visible')) {
                    this.hideBookmarkView();
                }
            }
        });
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.local.get(['settings']);
            if (result.settings) {
                this.settings = { ...DEFAULT_SETTINGS, ...result.settings };
            }
            this.applyColorVariables();
        } catch (error) {
            console.error('YouTube Bookmarker: Error loading settings:', error);
        }
    }

    applyColorVariables() {
        const colorKey = this.settings.markerColor || 'yellow';
        const colors = COLOR_MAP[colorKey] || COLOR_MAP.yellow;

        // Apply CSS variables to document root
        document.documentElement.style.setProperty('--yt-bookmarker-marker-color', colors.primary);
        document.documentElement.style.setProperty('--yt-bookmarker-marker-bg', colors.bg);
        document.documentElement.style.setProperty('--yt-bookmarker-marker-bg-hover', colors.bgHover);
        document.documentElement.style.setProperty('--yt-bookmarker-primary', colors.primary);
        document.documentElement.style.setProperty('--yt-bookmarker-primary-hover', colors.hover);
        document.documentElement.style.setProperty('--yt-bookmarker-text-on-marker', colors.textOnColor);

        // Update popup badge color
        if (this.hoverPopup) {
            const badge = this.hoverPopup.querySelector('.yt-bookmarker-popup-badge');
            if (badge) badge.style.color = colors.textOnColor;
        }
    }

    applyOverlayTheme(element) {
        if (!element) return;
        element.setAttribute('data-theme', this.settings.theme || 'system');
    }

    applySettings() {
        // Apply color variables (this also updates button and popup colors)
        this.applyColorVariables();

        // Apply theme to any open overlays and popup
        this.applyOverlayTheme(this.formPanel);
        this.applyOverlayTheme(this.viewPanel);
        this.applyOverlayTheme(this.hoverPopup);

        // Apply marker visibility
        if (this.isInitialized) {
            if (this.settings.showMarkers) {
                this.injectBookmarkIndicators();
            } else {
                // Hide markers
                document.querySelectorAll('.yt-bookmarker-indicator').forEach(el => el.remove());
                document.querySelectorAll('.yt-bookmarker-segment').forEach(el => el.remove());
                this.bookmarkIndicators = [];
            }

            // Apply button visibility
            if (this.settings.showButton) {
                if (!this.bookmarkButton || !document.contains(this.bookmarkButton)) {
                    this.injectBookmarkButton();
                }
                if (this.bookmarkButton) {
                    this.bookmarkButton.style.display = '';
                }
            } else {
                if (this.bookmarkButton) {
                    this.bookmarkButton.style.display = 'none';
                }
            }
        }
    }

    onPageLoad() {
        // Extract video ID from URL
        const urlParams = new URLSearchParams(window.location.search);
        this.videoId = urlParams.get('v');

        if (this.videoId) {
            this.waitForPlayerAndInitialize();
        }
    }

    observeUrlChanges() {
        // YouTube uses History API for navigation
        let currentUrl = window.location.href;

        const checkUrlChange = () => {
            if (currentUrl !== window.location.href) {
                currentUrl = window.location.href;

                // Reset state
                this.reset();

                // Check if we're on a new video page
                const urlParams = new URLSearchParams(window.location.search);
                const newVideoId = urlParams.get('v');

                if (newVideoId && newVideoId !== this.videoId) {
                    this.videoId = newVideoId;
                    this.waitForPlayerAndInitialize();
                }
            }
        };

        // Check for URL changes
        window.addEventListener('popstate', checkUrlChange);
        window.addEventListener('pushstate', checkUrlChange);

        // Override history methods to detect programmatic navigation
        const originalPushState = history.pushState;
        const originalReplaceState = history.replaceState;

        history.pushState = function(state, title, url) {
            originalPushState.apply(this, arguments);
            checkUrlChange();
        };

        history.replaceState = function(state, title, url) {
            originalReplaceState.apply(this, arguments);
            checkUrlChange();
        };

        // Also watch for YouTube's custom navigation events
        document.addEventListener('yt-navigate-finish', checkUrlChange);
        document.addEventListener('yt-page-data-updated', checkUrlChange);
    }

    reset() {
        // Invalidate any pending player poll / in-flight init from the previous page
        this.navGeneration = (this.navGeneration || 0) + 1;
        this.videoId = null;
        this.player = null;
        this.bookmarks = [];
        this.bookmarkIndicators = [];
        this.isInitialized = false;
        if (this.videoTitle) this.lastVideoTitle = this.videoTitle;
        this.videoTitle = '';

        // Remove any existing bookmark indicators and segments
        document.querySelectorAll('.yt-bookmarker-indicator').forEach(el => el.remove());
        document.querySelectorAll('.yt-bookmarker-segment').forEach(el => el.remove());

        // Remove button and form (they'll be re-injected for new video)
        if (this.bookmarkButton) {
            this.bookmarkButton.remove();
            this.bookmarkButton = null;
        }
        if (this.formPanel) {
            this.formPanel.remove();
            this.formPanel = null;
        }
        if (this.viewPanel) {
            this.viewPanel.remove();
            this.viewPanel = null;
        }
        this.currentViewingBookmark = null;
        this.editingBookmarkId = null;
        if (this.hoverPopup) {
            this.hoverPopup.remove();
            this.hoverPopup = null;
        }
        this.cancelHidePopup();
        this.currentPopupBookmark = null;

        if (this.adObserver) {
            this.adObserver.disconnect();
            this.adObserver = null;
        }

        // Disconnect observer
        if (this.controlsObserver) {
            this.controlsObserver.disconnect();
            this.controlsObserver = null;
        }
    }

    async waitForPlayerAndInitialize() {
        console.log('YouTube Bookmarker: Waiting for player...');

        // YouTube loads content dynamically, so we need to wait for the player
        const maxAttempts = 50; // ~25 seconds of player polling
        const maxAdAttempts = 600; // ~5 minutes of waiting out ads
        let attempts = 0;
        let adAttempts = 0;
        const generation = this.navGeneration = (this.navGeneration || 0) + 1;

        const checkForPlayer = () => {
            // Page changed since this poll started; a newer poll (if any) owns init
            if (generation !== this.navGeneration) return;

            // Don't initialize against an ad video; keep waiting (bounded, separate budget)
            if (this.isAdShowing() && adAttempts < maxAdAttempts) {
                adAttempts++;
                attempts = 0; // player-poll budget restarts once the ad finishes
                setTimeout(checkForPlayer, 500);
                return;
            }
            attempts++;

            // Try multiple ways to find the video player
            const possiblePlayers = [
                document.querySelector('video'),
                document.querySelector('#movie_player video'),
                document.querySelector('.html5-main-video'),
                ...document.querySelectorAll('video')
            ].filter(el => el && el.duration > 0);

            if (possiblePlayers.length > 0) {
                this.player = possiblePlayers[0];
                console.log('YouTube Bookmarker: Player found!');
                this.onPlayerReady();
                return;
            }

            // Check for YouTube's API player
            if (window.yt && window.yt.player && window.yt.player.getPlayerByElement) {
                try {
                    const playerElement = document.querySelector('#movie_player');
                    if (playerElement) {
                        this.player = window.yt.player.getPlayerByElement(playerElement);
                        if (this.player && this.player.getCurrentTime) {
                            console.log('YouTube Bookmarker: YouTube API player found!');
                            this.onPlayerReady();
                            return;
                        }
                    }
                } catch (e) {
                    // API not ready yet
                }
            }

            if (attempts < maxAttempts) {
                setTimeout(checkForPlayer, 500);
            } else {
                console.warn('YouTube Bookmarker: Could not find video player after maximum attempts');
            }
        };

        checkForPlayer();
    }

    async onPlayerReady() {
        if (this.isInitialized) return;
        const generation = this.navGeneration;

        try {
            // Get video title
            this.videoTitle = this.getVideoTitle() || '';

            // Load existing bookmarks
            await this.loadBookmarks();
            if (generation !== this.navGeneration) return; // navigated away during load

            // Apply color variables
            this.applyColorVariables();

            // Create hover popup element (reused)
            this.createHoverPopup();

            // Inject bookmark indicators if enabled in settings
            if (this.settings.showMarkers) {
                this.injectBookmarkIndicators();
            }

            // Inject bookmark button in player controls if enabled in settings
            if (this.settings.showButton) {
                this.injectBookmarkButton();
            }

            // Create form panel (hidden by default)
            this.createBookmarkFormElement();

            this.setupAdAndDurationListeners();

            this.isInitialized = true;
            console.log('YouTube Bookmarker: Initialized for video', this.videoId);

        } catch (error) {
            console.error('YouTube Bookmarker: Error during initialization:', error);
        }
    }

    isAdShowing() {
        const moviePlayer = document.querySelector('#movie_player');
        return !!(moviePlayer && moviePlayer.classList.contains('ad-showing'));
    }

    // Always return the live <video> element (YouTube may swap it)
    getVideoElement() {
        if (this.player instanceof HTMLVideoElement && this.player.isConnected) {
            return this.player;
        }
        const video = document.querySelector('#movie_player video.html5-main-video') ||
                      document.querySelector('#movie_player video') ||
                      document.querySelector('video');
        if (video) this.player = video;
        return video;
    }

    showAdNotice() {
        const host = document.querySelector('#movie_player') || document.body;
        if (this.adNotice) this.adNotice.remove();
        const notice = document.createElement('div');
        notice.textContent = 'Wait for the ad to finish';
        notice.style.cssText = 'position:absolute;left:50%;top:12%;transform:translateX(-50%);' +
            'z-index:2147483647;background:rgba(0,0,0,0.85);color:#fff;padding:8px 14px;' +
            'border-radius:6px;font:14px sans-serif;pointer-events:none;';
        host.appendChild(notice);
        this.adNotice = notice;
        setTimeout(() => {
            notice.remove();
            if (this.adNotice === notice) this.adNotice = null;
        }, 2500);
    }

    setupAdAndDurationListeners() {
        // Media events don't bubble, but can be captured on document (covers swapped <video> elements)
        if (!this.mediaListenersAttached) {
            this.mediaListenersAttached = true;
            const onMedia = (e) => {
                if (e.target instanceof HTMLVideoElement && this.isInitialized && !this.isAdShowing()) {
                    this.injectBookmarkIndicators();
                }
            };
            document.addEventListener('durationchange', onMedia, true);
            document.addEventListener('loadedmetadata', onMedia, true);
        }

        if (this.adObserver) this.adObserver.disconnect();
        const moviePlayer = document.querySelector('#movie_player');
        if (!moviePlayer) return;
        let wasAd = this.isAdShowing();
        this.adObserver = new MutationObserver(() => {
            const isAd = this.isAdShowing();
            if (wasAd && !isAd) {
                this.getVideoElement();
                this.injectBookmarkIndicators();
            }
            wasAd = isAd;
        });
        this.adObserver.observe(moviePlayer, { attributes: true, attributeFilter: ['class'] });
    }

    getVideoTitle() {
        // Only return a title verified to belong to the current videoId; else null (never stale)
        if (!this.videoId) return null;

        // Source 1: player title link (href carries the video id)
        const link = document.querySelector('#movie_player .ytp-title-link, .ytp-title-link');
        if (link) {
            try {
                const href = link.getAttribute('href') || '';
                const m = href.match(/[?&]v=([\w-]{11})/);
                const text = link.textContent.trim();
                if (m && m[1] === this.videoId && text) return text;
            } catch (e) { /* ignore */ }
        }

        // Source 2: watch metadata, trusted only when ytd-watch-flexy's video-id matches
        const flexy = document.querySelector('ytd-watch-flexy');
        if (flexy && flexy.getAttribute('video-id') === this.videoId) {
            const selectors = [
                'ytd-watch-metadata h1 yt-formatted-string',
                'h1.ytd-watch-metadata yt-formatted-string',
                'ytd-watch-metadata h1',
                'h1.ytd-video-primary-info-renderer'
            ];
            for (const selector of selectors) {
                const el = document.querySelector(selector);
                if (el && el.textContent.trim()) return el.textContent.trim();
            }
        }

        return null;
    }

    // Title to store: verified DOM title, else existing bookmark's title, else non-stale document.title
    async resolveVideoTitle() {
        const live = this.getVideoTitle();
        if (live) {
            this.videoTitle = live;
            return live;
        }
        try {
            const result = await chrome.storage.local.get(['bookmarks']);
            const list = (result.bookmarks || {})[this.videoId] || [];
            const existing = list.find(b => b.videoTitle && b.videoTitle !== 'Unknown Video');
            if (existing) return existing.videoTitle;
        } catch (e) { /* ignore */ }

        const docTitle = document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, '').trim();
        if (docTitle && document.title.includes(' - YouTube') && docTitle !== this.lastVideoTitle) {
            return docTitle;
        }
        return 'Unknown Video';
    }

    async loadBookmarks() {
        try {
            const result = await chrome.storage.local.get(['bookmarks']);
            const allBookmarks = result.bookmarks || {};
            this.bookmarks = allBookmarks[this.videoId] || [];

            console.log(`YouTube Bookmarker: Loaded ${this.bookmarks.length} bookmarks for video ${this.videoId}`);
        } catch (error) {
            console.error('YouTube Bookmarker: Error loading bookmarks:', error);
            this.bookmarks = [];
        }
    }

    injectBookmarkIndicators() {
        // Never compute marker positions against an ad's duration
        if (this.isAdShowing()) return;

        // Check if markers should be shown
        if (!this.settings.showMarkers) {
            // Remove any existing markers
            document.querySelectorAll('.yt-bookmarker-indicator').forEach(el => el.remove());
            document.querySelectorAll('.yt-bookmarker-segment').forEach(el => el.remove());
            this.bookmarkIndicators = [];
            return;
        }

        // Find progress bar container
        const progressBarContainer = document.querySelector('.ytp-progress-bar-container') ||
                                   document.querySelector('.ytp-progress-bar');

        if (!progressBarContainer) {
            console.log('YouTube Bookmarker: Progress bar not found, skipping indicators');
            return;
        }

        // Remove existing indicators and segments
        document.querySelectorAll('.yt-bookmarker-indicator').forEach(el => el.remove());
        document.querySelectorAll('.yt-bookmarker-segment').forEach(el => el.remove());
        this.bookmarkIndicators = [];

        if (this.bookmarks.length === 0) return;

        // Get video duration
        const duration = this.getVideoDuration();
        // Live streams report Infinity; no meaningful positions
        if (!duration || !Number.isFinite(duration) || duration <= 0) return;

        const clamp = (n) => Math.min(100, Math.max(0, n));

        this.bookmarks.forEach(bookmark => {
            const startPercent = clamp((bookmark.startTime / duration) * 100);

            // Check if bookmark has an endTime
            if (bookmark.endTime && bookmark.endTime > bookmark.startTime) {
                // Create segment marker
                const endPercent = clamp((bookmark.endTime / duration) * 100);
                const segment = document.createElement('div');
                segment.className = 'yt-bookmarker-segment';
                segment.style.left = `${startPercent}%`;
                segment.style.width = `${endPercent - startPercent}%`;

                // Attach segment listeners (hover popup and click)
                this.attachSegmentListeners(segment, bookmark);

                progressBarContainer.appendChild(segment);
                this.bookmarkIndicators.push(segment);
            } else {
                // Create point indicator (no endTime)
                const indicator = document.createElement('div');
                indicator.className = 'yt-bookmarker-indicator';
                indicator.style.left = `${startPercent}%`;

                // Attach segment listeners (hover popup and click)
                this.attachSegmentListeners(indicator, bookmark);

                progressBarContainer.appendChild(indicator);
                this.bookmarkIndicators.push(indicator);
            }
        });

        console.log(`YouTube Bookmarker: Injected ${this.bookmarks.length} bookmark markers`);
    }

    attachSegmentListeners(element, bookmark) {
        // Add hover popup behavior
        element.addEventListener('mouseenter', (e) => {
            const rect = element.getBoundingClientRect();
            this.showHoverPopup(bookmark, {
                x: rect.left + rect.width / 2,
                y: rect.top
            });
        });

        element.addEventListener('mouseleave', () => {
            // Use delayed hide so user can move to popup
            this.scheduleHidePopup();
        });

        // Add click handler to open bookmark view panel
        element.addEventListener('click', (e) => {
            e.stopPropagation();
            this.hideHoverPopup(true); // Immediate hide
            this.showBookmarkView(bookmark);
        });
    }

    getVideoDuration() {
        try {
            if (this.isAdShowing()) return null;

            // Try HTML5 video element
            const videoElement = this.getVideoElement();
            if (videoElement && videoElement.duration) {
                return videoElement.duration;
            }

            // Try YouTube API
            if (window.yt && window.yt.player && window.yt.player.getDuration) {
                return window.yt.player.getDuration();
            }
        } catch (error) {
            console.error('YouTube Bookmarker: Error getting video duration:', error);
        }

        return null;
    }

    getCurrentTime() {
        try {
            // Try HTML5 video element
            const videoElement = this.getVideoElement();
            if (videoElement && videoElement.currentTime !== undefined) {
                return videoElement.currentTime;
            }

            // Try YouTube API
            if (window.yt && window.yt.player && window.yt.player.getCurrentTime) {
                return window.yt.player.getCurrentTime();
            }
        } catch (error) {
            console.error('YouTube Bookmarker: Error getting current time:', error);
        }

        return 0;
    }

    jumpToTime(time) {
        try {
            if (this.isAdShowing()) {
                this.showAdNotice();
                return false;
            }

            // Try HTML5 video element
            const videoElement = this.getVideoElement();
            if (videoElement) {
                videoElement.currentTime = time;
                return;
            }

            // Try YouTube API
            if (window.yt && window.yt.player && window.yt.player.seekTo) {
                window.yt.player.seekTo(time);
                return;
            }

            console.warn('YouTube Bookmarker: Could not find method to seek to time');
        } catch (error) {
            console.error('YouTube Bookmarker: Error jumping to time:', error);
        }
    }

    formatTime(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    parseTimeInput(timeStr) {
        // Parse time string like "01:23" or "1:02:33" to seconds
        if (!timeStr || !timeStr.trim()) return null;

        const parts = timeStr.trim().split(':').map(p => parseInt(p, 10));

        if (parts.some(isNaN)) return null;

        if (parts.length === 2) {
            // MM:SS
            return parts[0] * 60 + parts[1];
        } else if (parts.length === 3) {
            // HH:MM:SS
            return parts[0] * 3600 + parts[1] * 60 + parts[2];
        }

        return null;
    }

    // ========================================
    // HOVER POPUP
    // ========================================

    createHoverPopup() {
        // Remove existing popup if any
        if (this.hoverPopup) {
            this.hoverPopup.remove();
        }

        this.hoverPopup = document.createElement('div');
        this.hoverPopup.className = 'yt-bookmarker-popup';
        this.applyOverlayTheme(this.hoverPopup);
        this.hoverPopup.innerHTML = `
            <div class="yt-bookmarker-popup-badge">BOOKMARK</div>
            <div class="yt-bookmarker-popup-time"></div>
            <div class="yt-bookmarker-popup-title"></div>
            <div class="yt-bookmarker-popup-hint">Click for details</div>
        `;

        // Keep popup visible when hovering over it
        this.hoverPopup.addEventListener('mouseenter', () => {
            this.cancelHidePopup();
        });

        // Hide popup with delay when leaving it
        this.hoverPopup.addEventListener('mouseleave', () => {
            this.scheduleHidePopup();
        });

        // Click on popup to open bookmark view panel
        this.hoverPopup.addEventListener('click', () => {
            if (this.currentPopupBookmark) {
                const bookmark = this.currentPopupBookmark; // Save reference before hiding
                this.hideHoverPopup(true); // Immediate hide (sets currentPopupBookmark to null)
                this.showBookmarkView(bookmark); // Use saved reference
            }
        });

        document.body.appendChild(this.hoverPopup);
    }

    showHoverPopup(bookmark, position) {
        if (!this.hoverPopup) return;

        // Ensure visibility in fullscreen (only the fullscreen element's subtree renders)
        const popupHost = document.fullscreenElement || document.body;
        if (this.hoverPopup.parentElement !== popupHost) {
            popupHost.appendChild(this.hoverPopup);
        }

        // Cancel any pending hide
        this.cancelHidePopup();

        // Store current bookmark for click handling
        this.currentPopupBookmark = bookmark;

        // Update content
        const badge = this.hoverPopup.querySelector('.yt-bookmarker-popup-badge');
        const timeEl = this.hoverPopup.querySelector('.yt-bookmarker-popup-time');
        const titleEl = this.hoverPopup.querySelector('.yt-bookmarker-popup-title');

        // Set badge text based on whether it's a segment or point
        if (bookmark.endTime && bookmark.endTime > bookmark.startTime) {
            badge.textContent = 'BOOKMARK SEGMENT';
            timeEl.textContent = `${this.formatTime(bookmark.startTime)} - ${this.formatTime(bookmark.endTime)}`;
        } else {
            badge.textContent = 'BOOKMARK';
            timeEl.textContent = this.formatTime(bookmark.startTime);
        }

        titleEl.textContent = bookmark.notes || 'No notes';

        // Position the popup just above the progress bar
        const popupWidth = 220; // Approximate width
        const popupHeight = 120; // Approximate height
        const verticalOffset = 20; // Small gap above the progress bar

        let left = position.x - popupWidth / 2;
        let top = position.y - popupHeight - verticalOffset;

        // Keep within viewport
        if (left < 10) left = 10;
        if (left + popupWidth > window.innerWidth - 10) {
            left = window.innerWidth - popupWidth - 10;
        }
        if (top < 10) top = 10; // Keep at top if no room

        this.hoverPopup.style.left = `${left}px`;
        this.hoverPopup.style.top = `${top}px`;

        // Show with animation
        requestAnimationFrame(() => {
            this.hoverPopup.classList.add('visible');
        });
    }

    hideHoverPopup(immediate = false) {
        if (!this.hoverPopup) return;

        if (immediate) {
            this.cancelHidePopup();
            this.hoverPopup.classList.remove('visible');
            this.currentPopupBookmark = null;
        } else {
            this.scheduleHidePopup();
        }
    }

    scheduleHidePopup() {
        // Cancel any existing timeout
        this.cancelHidePopup();

        // Schedule hide with 300ms delay
        this.hidePopupTimeout = setTimeout(() => {
            if (this.hoverPopup) {
                this.hoverPopup.classList.remove('visible');
                this.currentPopupBookmark = null;
            }
        }, 300);
    }

    cancelHidePopup() {
        if (this.hidePopupTimeout) {
            clearTimeout(this.hidePopupTimeout);
            this.hidePopupTimeout = null;
        }
    }

    // ========================================
    // BOOKMARK BUTTON IN PLAYER CONTROLS
    // ========================================

    injectBookmarkButton() {
        // Find the right controls container
        const rightControls = document.querySelector('.ytp-right-controls');
        if (!rightControls) {
            console.log('YouTube Bookmarker: Right controls not found, skipping button injection');
            return;
        }

        // Check if button already exists
        const controlsParent = rightControls.parentElement;
        if (controlsParent.querySelector(':scope > .yt-bookmarker-btn')) {
            return;
        }

        // Create the button
        this.bookmarkButton = document.createElement('button');
        this.bookmarkButton.className = 'yt-bookmarker-btn';
        this.bookmarkButton.setAttribute('aria-label', 'Add bookmark');
        this.bookmarkButton.innerHTML = `
            <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z"/>
            </svg>
            <span class="yt-bookmarker-btn-text">Bookmark</span>
        `;
        this.bookmarkButton.title = 'Add bookmark at current time';

        // Add click handler
        this.bookmarkButton.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.showInPageForm();
        });

        // Insert as its own pill, immediately left of YouTube's right controls pill
        controlsParent.insertBefore(this.bookmarkButton, rightControls);

        // Set up MutationObserver to re-inject if YouTube re-renders controls
        this.setupControlsObserver(controlsParent);

        console.log('YouTube Bookmarker: Bookmark button injected');
    }

    setupControlsObserver(controlsParent) {
        if (this.controlsObserver) {
            this.controlsObserver.disconnect();
        }

        this.controlsObserver = new MutationObserver((mutations) => {
            // Orphaned instance (extension updated/reloaded): stop, don't fight the new one
            if (!isContextValid()) {
                this.controlsObserver.disconnect();
                this.controlsObserver = null;
                return;
            }
            // Check if our button was removed
            if (!controlsParent.querySelector(':scope > .yt-bookmarker-btn')) {
                console.log('YouTube Bookmarker: Button was removed, re-injecting...');
                this.injectBookmarkButton();
            }
        });

        this.controlsObserver.observe(controlsParent, {
            childList: true
        });
    }

    // ========================================
    // RIGHT-SIDE SLIDE-IN FORM PANEL
    // ========================================

    createBookmarkFormElement() {
        // Remove existing form if any
        if (this.formPanel) {
            this.formPanel.remove();
        }

        this.formPanel = document.createElement('div');
        this.formPanel.className = 'yt-bookmarker-form-overlay';
        this.applyOverlayTheme(this.formPanel);
        this.formPanel.innerHTML = `
            <div class="yt-bookmarker-form-header">
                <h3 class="yt-bookmarker-form-title">New Bookmark</h3>
                <button class="yt-bookmarker-form-close" type="button">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                </button>
            </div>
            <div class="yt-bookmarker-form-body">
                <div class="yt-bookmarker-form-group">
                    <label class="yt-bookmarker-form-label">Start Time</label>
                    <div class="yt-bookmarker-form-time-row">
                        <input type="text" class="yt-bookmarker-form-input" id="yt-bookmarker-start-time" placeholder="00:00" />
                        <button class="yt-bookmarker-form-capture-btn" type="button" data-target="start" title="Get current time">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>
                            </svg>
                        </button>
                    </div>
                </div>
                <div class="yt-bookmarker-form-group">
                    <label class="yt-bookmarker-form-label">End Time (Optional)</label>
                    <div class="yt-bookmarker-form-time-row">
                        <input type="text" class="yt-bookmarker-form-input" id="yt-bookmarker-end-time" placeholder="--:--" />
                        <button class="yt-bookmarker-form-capture-btn" type="button" data-target="end" title="Get current time">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M10 8v6l4.7 2.9.8-1.2-4-2.4V8z"/>
                                <path d="M17.92 12c.05.33.08.66.08 1 0 3.9-3.1 7-7 7s-7-3.1-7-7 3.1-7 7-7c.7 0 1.37.1 2 .29V4.23c-.64-.15-1.31-.23-2-.23-5 0-9 4-9 9s4 9 9 9 9-4 9-9c0-.34-.02-.67-.06-1h-2.02z"/>
                                <path d="M20 5V2h-2v3h-3v2h3v3h2V7h3V5z"/>
                            </svg>
                        </button>
                    </div>
                    <div class="yt-bookmarker-form-hint">Leave empty for a point bookmark</div>
                </div>
                <div class="yt-bookmarker-form-group">
                    <label class="yt-bookmarker-form-label">Notes</label>
                    <textarea class="yt-bookmarker-form-textarea" id="yt-bookmarker-notes" placeholder="Add notes about this bookmark..."></textarea>
                </div>
            </div>
            <div class="yt-bookmarker-form-footer">
                <button class="yt-bookmarker-form-btn yt-bookmarker-form-btn-delete" type="button" hidden>Delete</button>
                <button class="yt-bookmarker-form-btn yt-bookmarker-form-btn-cancel" type="button">Cancel</button>
                <button class="yt-bookmarker-form-btn yt-bookmarker-form-btn-save" type="button">Save</button>
            </div>
        `;

        // Add event listeners
        const deleteBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-delete');
        deleteBtn.addEventListener('click', () => this.handleDeleteClick());
        const closeBtn = this.formPanel.querySelector('.yt-bookmarker-form-close');
        const cancelBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-cancel');
        const saveBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-save');
        const captureBtns = this.formPanel.querySelectorAll('.yt-bookmarker-form-capture-btn');

        closeBtn.addEventListener('click', () => this.hideInPageForm());
        cancelBtn.addEventListener('click', () => this.hideInPageForm());
        saveBtn.addEventListener('click', () => this.saveBookmarkFromPage());

        captureBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.isAdShowing()) {
                    this.showAdNotice();
                    return;
                }
                const target = btn.dataset.target;
                const currentTime = this.getCurrentTime();
                const formattedTime = this.formatTime(currentTime);

                if (target === 'start') {
                    this.formPanel.querySelector('#yt-bookmarker-start-time').value = formattedTime;
                } else if (target === 'end') {
                    this.formPanel.querySelector('#yt-bookmarker-end-time').value = formattedTime;
                }
            });
        });

        // Prevent clicks inside form from propagating to video
        this.formPanel.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        // Prevent keyboard events from propagating to YouTube (e.g., space to pause)
        const stopKeyboardPropagation = (e) => {
            if (e.type === 'keydown' && e.key === 'Escape') {
                this.hideInPageForm();
            }
            e.stopPropagation();
        };
        this.formPanel.addEventListener('keydown', stopKeyboardPropagation);
        this.formPanel.addEventListener('keyup', stopKeyboardPropagation);
        this.formPanel.addEventListener('keypress', stopKeyboardPropagation);

        // Append to movie player container for proper positioning
        const playerContainer = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
        if (playerContainer) {
            playerContainer.appendChild(this.formPanel);
        } else {
            document.body.appendChild(this.formPanel);
        }
    }

    showInPageForm() {
        if (this.isAdShowing()) {
            this.showAdNotice();
            return;
        }

        // Hide any existing view panel first
        this.hideBookmarkView();

        if (!this.formPanel) {
            this.createBookmarkFormElement();
        }

        // Reset editing state
        this.editingBookmarkId = null;
        this.setDeleteButtonVisible(false);

        // Reset form title
        const titleEl = this.formPanel.querySelector('.yt-bookmarker-form-title');
        if (titleEl) {
            titleEl.textContent = 'New Bookmark';
        }

        // Reset save button to create new bookmark
        const saveBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-save');
        if (saveBtn) {
            saveBtn.textContent = 'Save';
            const newSaveBtn = saveBtn.cloneNode(true);
            saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
            newSaveBtn.addEventListener('click', () => this.saveBookmarkFromPage());
        }

        // Pre-fill current time
        const currentTime = this.getCurrentTime();
        const startTimeInput = this.formPanel.querySelector('#yt-bookmarker-start-time');
        const endTimeInput = this.formPanel.querySelector('#yt-bookmarker-end-time');
        const notesInput = this.formPanel.querySelector('#yt-bookmarker-notes');

        startTimeInput.value = this.formatTime(currentTime);
        endTimeInput.value = '';
        notesInput.value = '';

        // Show the form
        requestAnimationFrame(() => {
            this.formPanel.classList.add('visible');
            // Focus on notes field since time is pre-filled
            notesInput.focus();
        });
    }

    hideInPageForm() {
        this.resetDeleteConfirm();
        if (this.formPanel) {
            this.formPanel.classList.remove('visible');
        }
    }

    // Show/hide the Delete button (edit mode only) and revert its confirm state
    setDeleteButtonVisible(visible) {
        this.resetDeleteConfirm();
        const btn = this.formPanel && this.formPanel.querySelector('.yt-bookmarker-form-btn-delete');
        if (btn) btn.hidden = !visible;
    }

    resetDeleteConfirm() {
        if (this.deleteConfirmTimer) {
            clearTimeout(this.deleteConfirmTimer);
            this.deleteConfirmTimer = null;
        }
        const btn = this.formPanel && this.formPanel.querySelector('.yt-bookmarker-form-btn-delete');
        if (btn) {
            btn.classList.remove('confirming');
            btn.textContent = 'Delete';
        }
    }

    handleDeleteClick() {
        const btn = this.formPanel.querySelector('.yt-bookmarker-form-btn-delete');
        if (!btn.classList.contains('confirming')) {
            btn.classList.add('confirming');
            btn.textContent = 'Confirm delete?';
            this.deleteConfirmTimer = setTimeout(() => this.resetDeleteConfirm(), 4000);
            return;
        }
        this.resetDeleteConfirm();
        this.deleteBookmarkFromPage();
    }

    resetFormToCreateState() {
        this.editingBookmarkId = null;
        this.setDeleteButtonVisible(false);
        const titleEl = this.formPanel.querySelector('.yt-bookmarker-form-title');
        if (titleEl) {
            titleEl.textContent = 'New Bookmark';
        }
        const saveBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-save');
        saveBtn.textContent = 'Save';
        const newSaveBtn = saveBtn.cloneNode(true);
        saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
        newSaveBtn.addEventListener('click', () => this.saveBookmarkFromPage());
    }

    async deleteBookmarkFromPage() {
        if (!isContextValid()) {
            this.showContextInvalidMessage();
            return;
        }

        try {
            const targetId = String(this.editingBookmarkId);
            const result = await chrome.storage.local.get(['bookmarks']);
            const allBookmarks = result.bookmarks || {};
            const list = allBookmarks[this.videoId] || [];
            const remaining = list.filter(b => String(b.id) !== targetId);

            if (remaining.length !== list.length) {
                if (remaining.length === 0) {
                    delete allBookmarks[this.videoId];
                    const tagResult = await chrome.storage.local.get(['videoTags']);
                    const videoTags = tagResult.videoTags || {};
                    if (this.videoId in videoTags) {
                        delete videoTags[this.videoId];
                        await chrome.storage.local.set({ bookmarks: allBookmarks, videoTags });
                    } else {
                        await chrome.storage.local.set({ bookmarks: allBookmarks });
                    }
                } else {
                    allBookmarks[this.videoId] = remaining;
                    await chrome.storage.local.set({ bookmarks: allBookmarks });
                }

                this.bookmarks = remaining;
                this.injectBookmarkIndicators();

                if (this.currentViewingBookmark && String(this.currentViewingBookmark.id) === targetId) {
                    this.hideBookmarkView();
                }
                console.log('YouTube Bookmarker: Bookmark deleted', targetId);
            }

            this.hideInPageForm();
            this.resetFormToCreateState();
        } catch (error) {
            console.error('YouTube Bookmarker: Error deleting bookmark:', error);
            if (isContextInvalidatedError(error)) this.showContextInvalidMessage();
        }
    }

    // ========================================
    // BOOKMARK VIEW PANEL (READ-ONLY VIEW)
    // ========================================

    createBookmarkViewElement(bookmark) {
        // Remove existing view panel if any
        if (this.viewPanel) {
            this.viewPanel.remove();
        }

        this.currentViewingBookmark = bookmark;

        this.viewPanel = document.createElement('div');
        this.viewPanel.className = 'yt-bookmarker-form-overlay yt-bookmarker-view-mode';
        this.applyOverlayTheme(this.viewPanel);

        const hasEndTime = bookmark.endTime && bookmark.endTime > bookmark.startTime;
        const timeDisplay = hasEndTime
            ? `${this.formatTime(bookmark.startTime)} - ${this.formatTime(bookmark.endTime)}`
            : this.formatTime(bookmark.startTime);

        const bookmarkType = hasEndTime ? 'SEGMENT' : 'BOOKMARK';
        const createdDate = bookmark.createdAt ? new Date(bookmark.createdAt).toLocaleDateString() : '';

        this.viewPanel.innerHTML = `
            <div class="yt-bookmarker-form-header">
                <h3 class="yt-bookmarker-form-title">Bookmark Details</h3>
                <button class="yt-bookmarker-form-close" type="button">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                </button>
            </div>
            <div class="yt-bookmarker-form-body">
                <div class="yt-bookmarker-view-badge-row">
                    <span class="yt-bookmarker-view-badge">${escapeHtml(bookmarkType)}</span>
                    ${createdDate ? `<span class="yt-bookmarker-view-date">${escapeHtml(createdDate)}</span>` : ''}
                </div>
                <div class="yt-bookmarker-form-group">
                    <label class="yt-bookmarker-form-label">Timestamp</label>
                    <div class="yt-bookmarker-view-value yt-bookmarker-view-time">${escapeHtml(timeDisplay)}</div>
                </div>
                <div class="yt-bookmarker-form-group">
                    <label class="yt-bookmarker-form-label">Notes</label>
                    <div class="yt-bookmarker-view-value yt-bookmarker-view-notes">${bookmark.notes ? escapeHtml(bookmark.notes) : '<span class="yt-bookmarker-view-empty">No notes added</span>'}</div>
                </div>
            </div>
            <div class="yt-bookmarker-form-footer">
                <button class="yt-bookmarker-form-btn yt-bookmarker-form-btn-cancel yt-bookmarker-view-jump-btn" type="button">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                        <path d="M8 5v14l11-7z"/>
                    </svg>
                    Jump
                </button>
                <button class="yt-bookmarker-form-btn yt-bookmarker-form-btn-save yt-bookmarker-view-edit-btn" type="button">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                    </svg>
                    Edit
                </button>
            </div>
        `;

        // Add event listeners
        const closeBtn = this.viewPanel.querySelector('.yt-bookmarker-form-close');
        const jumpBtn = this.viewPanel.querySelector('.yt-bookmarker-view-jump-btn');
        const editBtn = this.viewPanel.querySelector('.yt-bookmarker-view-edit-btn');

        closeBtn.addEventListener('click', () => this.hideBookmarkView());
        jumpBtn.addEventListener('click', () => {
            this.jumpToTime(bookmark.startTime);
        });
        editBtn.addEventListener('click', () => this.switchToEditMode(bookmark));

        // Prevent clicks inside panel from propagating to video
        this.viewPanel.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        // Prevent keyboard events from propagating to YouTube
        const stopKeyboardPropagation = (e) => {
            if (e.type === 'keydown' && e.key === 'Escape') {
                this.hideBookmarkView();
            }
            e.stopPropagation();
        };
        this.viewPanel.addEventListener('keydown', stopKeyboardPropagation);
        this.viewPanel.addEventListener('keyup', stopKeyboardPropagation);
        this.viewPanel.addEventListener('keypress', stopKeyboardPropagation);

        // Append to movie player container for proper positioning
        const playerContainer = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
        if (playerContainer) {
            playerContainer.appendChild(this.viewPanel);
        } else {
            document.body.appendChild(this.viewPanel);
        }
    }

    showBookmarkView(bookmark) {
        // Hide any existing form panel first (ensure it's truly hidden)
        if (this.formPanel) {
            this.formPanel.classList.remove('visible');
        }

        // Reset editing state
        this.editingBookmarkId = null;

        this.createBookmarkViewElement(bookmark);

        // Show the view panel with animation
        requestAnimationFrame(() => {
            this.viewPanel.classList.add('visible');
        });
    }

    hideBookmarkView() {
        if (this.viewPanel) {
            this.viewPanel.classList.remove('visible');
            // Remove from DOM after transition to ensure clean state
            setTimeout(() => {
                if (this.viewPanel && !this.viewPanel.classList.contains('visible')) {
                    this.viewPanel.remove();
                    this.viewPanel = null;
                }
            }, 300); // Match the CSS transition duration
        }
        this.currentViewingBookmark = null;
    }

    switchToEditMode(bookmark) {
        // Remove the view panel completely (not just hide)
        if (this.viewPanel) {
            this.viewPanel.remove();
            this.viewPanel = null;
        }
        this.currentViewingBookmark = null;

        // Create the form element
        if (!this.formPanel) {
            this.createBookmarkFormElement();
        }

        // Store the bookmark being edited
        this.editingBookmarkId = bookmark.id;
        this.setDeleteButtonVisible(true);

        // Update the form title
        const titleEl = this.formPanel.querySelector('.yt-bookmarker-form-title');
        if (titleEl) {
            titleEl.textContent = 'Edit Bookmark';
        }

        // Pre-fill the form with bookmark data
        const startTimeInput = this.formPanel.querySelector('#yt-bookmarker-start-time');
        const endTimeInput = this.formPanel.querySelector('#yt-bookmarker-end-time');
        const notesInput = this.formPanel.querySelector('#yt-bookmarker-notes');

        startTimeInput.value = this.formatTime(bookmark.startTime);
        endTimeInput.value = bookmark.endTime ? this.formatTime(bookmark.endTime) : '';
        notesInput.value = bookmark.notes || '';

        // Update the save button to handle edit
        const saveBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-save');
        saveBtn.textContent = 'Update';

        // Remove old listener and add new one for updating
        const newSaveBtn = saveBtn.cloneNode(true);
        saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
        newSaveBtn.addEventListener('click', () => this.updateBookmarkFromPage());

        // Show the form
        requestAnimationFrame(() => {
            this.formPanel.classList.add('visible');
            notesInput.focus();
        });
    }

    async updateBookmarkFromPage() {
        const startTimeInput = this.formPanel.querySelector('#yt-bookmarker-start-time');
        const endTimeInput = this.formPanel.querySelector('#yt-bookmarker-end-time');
        const notesInput = this.formPanel.querySelector('#yt-bookmarker-notes');

        const startTime = this.parseTimeInput(startTimeInput.value);
        const endTime = this.parseTimeInput(endTimeInput.value);
        const notes = notesInput.value.trim();

        // Validate start time
        if (startTime === null) {
            startTimeInput.focus();
            startTimeInput.style.borderColor = '#ff4444';
            setTimeout(() => {
                startTimeInput.style.borderColor = '';
            }, 2000);
            return;
        }

        if (!isContextValid()) {
            this.showContextInvalidMessage();
            return;
        }

        try {
            // Load current bookmarks from storage
            const result = await chrome.storage.local.get(['bookmarks']);
            const allBookmarks = result.bookmarks || {};

            if (allBookmarks[this.videoId]) {
                // Find and update the bookmark
                const index = allBookmarks[this.videoId].findIndex(b => b.id === this.editingBookmarkId);
                if (index !== -1) {
                    allBookmarks[this.videoId][index].startTime = startTime;
                    allBookmarks[this.videoId][index].notes = notes;

                    // Handle endTime
                    if (endTime !== null && endTime > startTime) {
                        allBookmarks[this.videoId][index].endTime = endTime;
                    } else {
                        delete allBookmarks[this.videoId][index].endTime;
                    }

                    // Save back to storage
                    await chrome.storage.local.set({ bookmarks: allBookmarks });

                    // Update local state and refresh indicators
                    this.bookmarks = allBookmarks[this.videoId];
                    this.injectBookmarkIndicators();

                    console.log('YouTube Bookmarker: Bookmark updated', allBookmarks[this.videoId][index]);
                }
            }

            // Reset form state and close
            this.editingBookmarkId = null;
            this.setDeleteButtonVisible(false);
            this.hideInPageForm();

            // Reset form title for next use
            const titleEl = this.formPanel.querySelector('.yt-bookmarker-form-title');
            if (titleEl) {
                titleEl.textContent = 'New Bookmark';
            }

            // Reset save button
            const saveBtn = this.formPanel.querySelector('.yt-bookmarker-form-btn-save');
            saveBtn.textContent = 'Save';
            const newSaveBtn = saveBtn.cloneNode(true);
            saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
            newSaveBtn.addEventListener('click', () => this.saveBookmarkFromPage());

        } catch (error) {
            console.error('YouTube Bookmarker: Error updating bookmark:', error);
            if (isContextInvalidatedError(error)) this.showContextInvalidMessage();
        }
    }

    showContextInvalidMessage() {
        if (!this.formPanel) return;
        // Make sure the form (with the user's text) is visible
        this.formPanel.classList.add('visible');
        let msg = this.formPanel.querySelector('.yt-bookmarker-form-error');
        if (!msg) {
            msg = document.createElement('div');
            msg.className = 'yt-bookmarker-form-error';
            msg.setAttribute('role', 'alert');
            const footer = this.formPanel.querySelector('.yt-bookmarker-form-footer');
            this.formPanel.insertBefore(msg, footer);
        }
        msg.textContent = 'The extension was updated. Copy your note, then reload this page to keep saving.';
    }

    async saveBookmarkFromPage() {
        if (this.isAdShowing()) {
            this.showAdNotice();
            return;
        }

        const startTimeInput = this.formPanel.querySelector('#yt-bookmarker-start-time');
        const endTimeInput = this.formPanel.querySelector('#yt-bookmarker-end-time');
        const notesInput = this.formPanel.querySelector('#yt-bookmarker-notes');

        const startTime = this.parseTimeInput(startTimeInput.value);
        const endTime = this.parseTimeInput(endTimeInput.value);
        const notes = notesInput.value.trim();

        // Validate start time
        if (startTime === null) {
            startTimeInput.focus();
            startTimeInput.style.borderColor = '#ff4444';
            setTimeout(() => {
                startTimeInput.style.borderColor = '';
            }, 2000);
            return;
        }

        if (!isContextValid()) {
            this.showContextInvalidMessage();
            return;
        }

        // Create bookmark object
        const bookmark = {
            id: `bookmark_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            videoId: this.videoId,
            videoTitle: await this.resolveVideoTitle(),
            startTime: startTime,
            notes: notes,
            createdAt: new Date().toISOString()
        };

        // Add endTime only if valid and greater than startTime
        if (endTime !== null && endTime > startTime) {
            bookmark.endTime = endTime;
        }

        try {
            // Load current bookmarks from storage
            const result = await chrome.storage.local.get(['bookmarks']);
            const allBookmarks = result.bookmarks || {};

            // Add new bookmark to this video's list
            if (!allBookmarks[this.videoId]) {
                allBookmarks[this.videoId] = [];
            }
            allBookmarks[this.videoId].push(bookmark);

            // Save back to storage
            await chrome.storage.local.set({ bookmarks: allBookmarks });

            // Update local state and refresh indicators
            this.bookmarks = allBookmarks[this.videoId];
            this.injectBookmarkIndicators();

            // Close the form
            this.hideInPageForm();

            console.log('YouTube Bookmarker: Bookmark saved from in-page form', bookmark);
        } catch (error) {
            console.error('YouTube Bookmarker: Error saving bookmark:', error);
            if (isContextInvalidatedError(error)) this.showContextInvalidMessage();
        }
    }

    async handleMessage(request, sender, sendResponse) {
        try {
            switch (request.action) {
                case 'getVideoInfo':
                    if (this.isAdShowing()) {
                        sendResponse({ error: 'Wait for the ad to finish', adShowing: true, videoId: this.videoId });
                    } else if (!this.isInitialized) {
                        sendResponse({
                            error: 'Content script not ready',
                            ready: false,
                            videoId: this.videoId
                        });
                    } else {
                        const verifiedTitle = this.getVideoTitle();
                        if (verifiedTitle) this.videoTitle = verifiedTitle;
                        sendResponse({
                            videoId: this.videoId,
                            title: verifiedTitle || this.videoTitle || '',
                            currentTime: this.getCurrentTime(),
                            duration: this.getVideoDuration(),
                            ready: true
                        });
                    }
                    break;

                case 'getCurrentTime':
                    if (this.isAdShowing()) {
                        sendResponse({ error: 'Wait for the ad to finish', adShowing: true });
                    } else if (!this.isInitialized) {
                        sendResponse({
                            error: 'Content script not ready',
                            ready: false
                        });
                    } else {
                        sendResponse({
                            currentTime: this.getCurrentTime(),
                            ready: true
                        });
                    }
                    break;

                case 'jumpToTime':
                    if (this.isAdShowing()) {
                        this.showAdNotice();
                        sendResponse({ error: 'Wait for the ad to finish', adShowing: true });
                    } else if (!this.isInitialized) {
                        sendResponse({ error: 'Content script not ready' });
                    } else {
                        this.jumpToTime(request.time);
                        sendResponse({ success: true });
                    }
                    break;

                case 'refreshBookmarks':
                    if (!this.isInitialized) {
                        sendResponse({ error: 'Content script not ready' });
                    } else {
                        await this.loadBookmarks();
                        this.injectBookmarkIndicators();
                        sendResponse({ success: true });
                    }
                    break;

                case 'settingsChanged':
                    this.settings = { ...DEFAULT_SETTINGS, ...request.settings };
                    this.applySettings();
                    sendResponse({ success: true });
                    break;

                default:
                    sendResponse({ error: 'Unknown action' });
            }
        } catch (error) {
            console.error('YouTube Bookmarker: Error handling message:', error);
            sendResponse({ error: error.message });
        }
    }
}

// Initialize content script
removeStaleUi();
new YouTubeContentScript();
