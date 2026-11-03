# YouTube Bookmarker - Popup Views

This document lists all views/screens in the popup extension. Use this as a reference when working on specific sections.

## Views Overview

| View                                                 | File Reference            | When Shown                         | Status  |
| ---------------------------------------------------- | ------------------------- | ---------------------------------- | ------- |
| [My Library](#1-my-library-view)                     | `popup.html` lines 30-44  | When NOT on a YouTube video page   | Updated |
| [Video Player](#2-video-player-view)                 | `popup.html` lines 47-85  | When ON a YouTube video page       | Updated |
| [Create Bookmark Form](#3-create-bookmark-form-view) | `popup.html` lines 87-155 | When user clicks "CREATE BOOKMARK" | Updated |

---

## 1. My Library View

**Location:** `popup/popup.html` → `#history-view`
**Documentation:** [/DOCS/views/my-library.md](./views/my-library.md)

**Description:** Displays all bookmarked videos with thumbnails. This is the default view when the user opens the extension popup while not on a YouTube video page.

**Key Elements:**

- White header with search/settings icons
- "My Library" title with video count badge
- Video cards with thumbnails, title, bookmark count, and "View Bookmarks" button

---

## 2. Video Player View

**Location:** `popup/popup.html` → `#video-player-view`
**Documentation:** [/DOCS/views/video-player.md](./views/video-player.md)

**Description:** Shown when the user is on a YouTube video page. Displays video info and bookmark management.

**Key Elements:**

- Video thumbnail (96x56px) + title
- "CREATE BOOKMARK" button (red gradient, full-width)
- "Editorial Archive • X Markers" section header with sort button
- Scrollable list of bookmark cards
- First bookmark has red left border (active state)

---

## 3. Create Bookmark Form View

**Location:** `popup/popup.html` → `#bookmark-form-section`
**Documentation:** [/DOCS/views/create-bookmark-form.md](./views/create-bookmark-form.md)

**Description:** Full-screen form for creating/editing bookmarks. Accessed by clicking "CREATE BOOKMARK" or editing an existing bookmark.

**Key Elements:**

- "NEW ENTRY" label + "Capture Moment" title
- Two-column timestamp grid (start/end time with clock icons)
- Notes textarea
- "Currently Watching" context card with thumbnail
- Sticky footer with Cancel/Save buttons

---

## File Structure

```
popup/
├── popup.html      # All view markup
├── popup.css       # All view styles
└── popup.js        # View logic & interactions

DOCS/
├── popup-views.md           # This file (views overview)
└── views/
    ├── my-library.md        # My Library view docs
    ├── video-player.md      # Video Player view docs
    └── create-bookmark-form.md  # Create Bookmark Form docs
```

---

## Design System

### Colors (CSS Custom Properties)

```css
--primary: #bc0100;
--primary-container: #eb0000;
--on-primary: #ffffff;
--primary-fixed: #ffdad4;
--surface: #f9f9f9;
--surface-container-low: #f3f3f3;
--surface-container: #eeeeee;
--surface-container-high: #e8e8e8;
--surface-container-lowest: #ffffff;
--on-surface: #1a1c1c;
--on-surface-variant: #603e39;
```

### Typography

| Element        | Font    | Weight  | Size    |
| -------------- | ------- | ------- | ------- |
| App title      | Manrope | 800     | 18px    |
| Section titles | Manrope | 700     | 16-24px |
| Labels         | Inter   | 600-700 | 10-11px |
| Body text      | Inter   | 400-500 | 13-14px |

### Common Components

| Component              | Description                            |
| ---------------------- | -------------------------------------- |
| `.header-icon-btn`     | Circular icon button (search/settings) |
| `.btn-create-bookmark` | Red gradient full-width button         |
| `.btn-save`            | Red gradient pill button               |
| `.btn-cancel`          | Gray text pill button                  |
| `.bookmark-item`       | White card with shadow                 |
| `.empty-state`         | Centered italic message                |

---

## View Transitions

```
┌─────────────────┐
│   My Library    │ ←── (not on YouTube)
└────────┬────────┘
         │ click "View Bookmarks"
         ↓ (opens YouTube video)
┌─────────────────┐
│  Video Player   │ ←── (on YouTube video)
└────────┬────────┘
         │ click "CREATE BOOKMARK"
         ↓
┌─────────────────┐
│ Create Bookmark │
│      Form       │
└────────┬────────┘
         │ click "Save" or "Cancel"
         ↓
┌─────────────────┐
│  Video Player   │
└─────────────────┘
```
