# YouTube Bookmarker Extension - Technical Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Interfaces](#interfaces)
   - [Popup Interface](#popup-interface)
   - [YouTube Video Overlay](#youtube-video-overlay)
4. [Features](#features)
   - [Bookmark Management](#bookmark-management)
   - [Segment Markers](#segment-markers)
   - [Personalizing Markers](#personalizing-markers)
   - [Theming](#theming)
   - [Tagging System](#tagging-system)
   - [Import/Export](#importexport)

---

## Overview

YouTube Bookmarker is a Chrome Extension (Manifest V3) that enables users to bookmark specific timestamps in YouTube videos. Users can annotate moments, create segment ranges, organize with tags, and customize the visual appearance of markers on the video progress bar.

### Tech Stack
- **Manifest Version**: V3
- **Storage**: Chrome Storage API (local)
- **UI**: Vanilla JavaScript, HTML, CSS
- **Architecture**: Content Script + Popup + Background Service Worker

### Project Structure

```
youtube-bookmarker-extension/
├── manifest.json                 # Extension configuration
├── popup/                        # Extension popup UI
│   ├── popup.html               # Popup structure
│   ├── popup.css                # Popup styling (~1000 lines)
│   └── popup.js                 # Main popup logic (~2100 lines)
├── content/
│   ├── content-script.js        # YouTube page integration (~1300 lines)
│   └── content-script.css       # Progress bar markers & overlays (~585 lines)
├── background/
│   └── background.js            # Service worker (~435 lines)
├── utils/
│   └── storage.js               # Chrome storage wrapper (~287 lines)
├── icons/                        # Extension icons
└── DOCS/                         # Documentation
```

---

## Architecture

### High-Level Architecture

```mermaid
flowchart TB
    subgraph Browser["Chrome Browser"]
        subgraph YT["YouTube Page"]
            CS[Content Script]
            Player[YouTube Player]
            ProgressBar[Progress Bar]
        end

        subgraph Popup["Extension Popup"]
            PopupUI[Popup Interface]
            PopupJS[popup.js]
        end

        subgraph BG["Background"]
            SW[Service Worker]
        end

        Storage[(Chrome Storage)]
    end

    PopupJS <-->|chrome.tabs.sendMessage| CS
    PopupJS <-->|chrome.runtime.sendMessage| SW
    CS <-->|DOM Manipulation| Player
    CS <-->|Inject Markers| ProgressBar
    PopupJS <-->|Read/Write| Storage
    CS <-->|Read/Listen| Storage
    SW <-->|Read/Write| Storage
```

### Component Communication

```mermaid
sequenceDiagram
    participant User
    participant Popup
    participant ContentScript
    participant Storage
    participant Background

    User->>Popup: Opens extension
    Popup->>ContentScript: getVideoInfo
    ContentScript-->>Popup: {videoId, title, currentTime}
    Popup->>Storage: getAllBookmarks()
    Storage-->>Popup: bookmarks[]
    Popup->>User: Display UI

    User->>Popup: Creates bookmark
    Popup->>Storage: saveBookmark()
    Storage-->>ContentScript: onChanged event
    ContentScript->>ContentScript: Refresh markers
```

### Data Storage Schema

```mermaid
erDiagram
    BOOKMARKS ||--o{ BOOKMARK : contains
    BOOKMARK {
        string id PK
        string videoId FK
        number startTime
        number endTime
        string notes
        string createdAt
        string videoTitle
    }

    TAGS ||--o{ TAG : contains
    TAG {
        string id PK
        string name
        string color
        string createdAt
    }

    VIDEO_TAGS ||--o{ ASSOCIATION : contains
    ASSOCIATION {
        string videoId FK
        string tagId FK
    }

    SETTINGS {
        string markerColor
        boolean showMarkers
        boolean showButton
        string theme
    }
```

---

## Interfaces

### Popup Interface

The popup is the main control center accessed via the extension icon. It adapts based on context.

```mermaid
flowchart TD
    subgraph Popup["Popup Interface (400x600px)"]
        Header[Header: Logo + Settings + Search]

        subgraph Views["Conditional Views"]
            direction TB
            YTView[YouTube Video View]
            LibView[Library/History View]
            SettingsView[Settings View]
        end

        Header --> Views
    end

    subgraph YTView["Video View Components"]
        VideoHeader[Video Thumbnail + Title + Tags]
        CreateBtn[CREATE BOOKMARK Button]
        BookmarksList[Bookmarks List]
        BackBtn[Back to Library]
    end

    subgraph LibView["Library View Components"]
        FilterDropdown[Tag Filter Dropdown]
        VideoCards[Video Cards Grid]
        EmptyState[Empty State Message]
    end

    subgraph SettingsView["Settings Components"]
        Appearance[Theme + Marker Color]
        PlayerSettings[Show Markers Toggle + Show Button Toggle]
        DataMgmt[Export + Import]
        DangerZone[Delete All Data]
    end
```

#### View States

| State | Condition | Components Shown |
|-------|-----------|------------------|
| **Video View** | User is on YouTube video page | Video header, bookmark list, create button |
| **Library View** | User is NOT on YouTube | All bookmarked videos, tag filters |
| **Settings View** | User clicks settings gear | Appearance, toggles, import/export |
| **Bookmark Form** | User clicks "Create Bookmark" | Time inputs, notes, save/cancel |

#### Popup Logic Classes

```mermaid
classDiagram
    class YouTubeBookmarkerPopup {
        -BookmarkStorage bookmarkStorage
        -TagStorage tagStorage
        -boolean isOnYouTubeVideo
        -string currentVideoId
        -number currentTime
        -object settings
        +init()
        +checkCurrentPageAndLoad()
        +showYouTubeVideoView()
        +showHistoryView()
        +showSettingsView()
        +loadBookmarks()
        +handleBookmarkSubmit()
        +startRealTimeUpdates()
    }

    class BookmarkStorage {
        +getAllBookmarks()
        +getBookmarksForVideo(videoId)
        +saveBookmark(bookmark)
        +deleteBookmark(videoId, bookmarkId)
        +deleteAllBookmarksForVideo(videoId)
        +clearAllBookmarks()
    }

    class TagStorage {
        +getAllTags()
        +createTag(name, color)
        +updateTag(tagId, updates)
        +deleteTag(tagId)
        +getTagsForVideo(videoId)
        +addTagToVideo(videoId, tagId)
        +setTagsForVideo(videoId, tagIds)
    }

    YouTubeBookmarkerPopup --> BookmarkStorage
    YouTubeBookmarkerPopup --> TagStorage
```

---

### YouTube Video Overlay

The content script injects UI elements directly into the YouTube page.

```mermaid
flowchart LR
    subgraph YouTube["YouTube Page"]
        subgraph PlayerControls["Player Controls"]
            BookmarkBtn[Bookmark Button]
        end

        subgraph ProgressBar["Progress Bar"]
            PointMarker[Point Markers]
            SegmentMarker[Segment Markers]
        end

        subgraph Overlays["Slide-in Panels"]
            HoverPopup[Hover Popup]
            FormPanel[Bookmark Form]
            ViewPanel[Bookmark View]
        end
    end

    BookmarkBtn -->|Click| FormPanel
    PointMarker -->|Hover| HoverPopup
    SegmentMarker -->|Hover| HoverPopup
    PointMarker -->|Click| ViewPanel
    SegmentMarker -->|Click| ViewPanel
```

#### Injected Elements

| Element | Location | Trigger | Purpose |
|---------|----------|---------|---------|
| **Bookmark Button** | `.ytp-right-controls` | Always visible (if enabled) | Quick access to create bookmark |
| **Point Marker** | `.ytp-progress-bar` | Bookmark without end time | Visual indicator at timestamp |
| **Segment Marker** | `.ytp-progress-bar` | Bookmark with end time | Colored range on progress bar |
| **Hover Popup** | Above progress bar | Mouse hover on marker | Preview bookmark details |
| **Form Panel** | Right side (320px) | Button or marker click | Create/edit bookmark |
| **View Panel** | Right side (320px) | Marker click | Read-only bookmark details |

#### Content Script Flow

```mermaid
flowchart TD
    Start[Page Load] --> Detect{YouTube Video?}
    Detect -->|No| End[Do Nothing]
    Detect -->|Yes| WaitPlayer[Wait for Player]
    WaitPlayer --> LoadSettings[Load Settings]
    LoadSettings --> LoadBookmarks[Load Bookmarks]
    LoadBookmarks --> InjectMarkers[Inject Progress Bar Markers]
    InjectMarkers --> InjectButton[Inject Bookmark Button]
    InjectButton --> SetupListeners[Setup Event Listeners]
    SetupListeners --> Ready[Ready State]

    Ready --> URLChange{URL Changed?}
    URLChange -->|Yes| Reset[Reset State]
    Reset --> Detect

    Ready --> StorageChange{Storage Changed?}
    StorageChange -->|Yes| RefreshMarkers[Refresh Markers]
    RefreshMarkers --> Ready
```

---

## Features

### Bookmark Management

#### Adding Bookmarks

```mermaid
flowchart TD
    subgraph Methods["Creation Methods"]
        M1[Popup: Click CREATE BOOKMARK]
        M2[YouTube: Click Bookmark Button]
        M3[YouTube: Right-click Context Menu]
    end

    subgraph Form["Bookmark Form"]
        StartTime[Start Time Input]
        EndTime[End Time Input - Optional]
        Notes[Notes Textarea]
        Capture[Get Current Time Buttons]
    end

    subgraph Validation["Validation Rules"]
        V1[Start time required]
        V2[Start time < End time]
        V3[Times within video duration]
        V4[No duplicate within 1 second]
    end

    subgraph Save["Save Process"]
        Generate[Generate unique ID]
        AddMeta[Add videoId, videoTitle, createdAt]
        Sort[Sort by startTime]
        Store[Save to Chrome Storage]
        Notify[Trigger storage change event]
    end

    M1 --> Form
    M2 --> Form
    M3 --> Form
    Form --> Validation
    Validation -->|Pass| Save
    Validation -->|Fail| Error[Show Error]
```

#### Bookmark Data Structure

```javascript
{
  id: "bm_1712345678901",           // Unique ID
  videoId: "dQw4w9WgXcQ",           // YouTube video ID
  startTime: 125,                    // Start in seconds
  endTime: 180,                      // Optional end in seconds
  notes: "Important section here",   // User annotation
  createdAt: "2024-04-05T10:30:00Z", // ISO timestamp
  videoTitle: "Video Title"          // Cached title
}
```

#### Editing Bookmarks

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Storage

    User->>UI: Click Edit on bookmark card
    UI->>UI: Load bookmark into form
    UI->>UI: Pre-fill all fields
    User->>UI: Modify fields
    User->>UI: Click Save
    UI->>UI: Validate changes
    UI->>Storage: saveBookmark(updated)
    Storage-->>UI: Success
    UI->>UI: Refresh bookmark list
    UI->>UI: Refresh progress markers
```

#### Deleting Bookmarks

```mermaid
flowchart TD
    subgraph DeleteOptions["Delete Options"]
        D1[Delete Single Bookmark]
        D2[Delete All for Video]
        D3[Delete All Data]
    end

    D1 --> Confirm1[Confirmation Dialog]
    D2 --> Confirm2[Confirmation Dialog]
    D3 --> Confirm3[Danger Zone Confirmation]

    Confirm1 -->|Yes| Remove1[Remove from storage]
    Confirm2 -->|Yes| Remove2[Remove all video bookmarks]
    Confirm3 -->|Yes| Clear[Clear all storage]

    Remove1 --> Refresh[Refresh UI + Markers]
    Remove2 --> Refresh
    Clear --> Refresh
```

---

### Segment Markers

Segment markers are visual indicators on the YouTube progress bar that show bookmarked moments.

#### Marker Types

```mermaid
flowchart LR
    subgraph PointBookmark["Point Bookmark"]
        P1[No end time set]
        P2[3px wide vertical line]
        P3[Hover: scale effect]
    end

    subgraph SegmentBookmark["Segment Bookmark"]
        S1[Has start AND end time]
        S2[Colored bar spanning range]
        S3[Left/right borders]
        S4[Active state during playback]
    end
```

#### Marker Positioning

```mermaid
flowchart TD
    subgraph Calculation["Position Calculation"]
        Duration[Get video duration]
        StartTime[Bookmark start time]
        EndTime[Bookmark end time]

        LeftPos["left = (startTime / duration) * 100%"]
        Width["width = ((endTime - startTime) / duration) * 100%"]
    end

    subgraph Injection["DOM Injection"]
        Container[".ytp-progress-bar-container"]
        PointEl["div.yt-bookmarker-indicator"]
        SegmentEl["div.yt-bookmarker-segment"]
    end

    Duration --> LeftPos
    StartTime --> LeftPos
    EndTime --> Width

    LeftPos --> PointEl
    LeftPos --> SegmentEl
    Width --> SegmentEl

    PointEl --> Container
    SegmentEl --> Container
```

#### Active State Detection

For segment bookmarks, the UI highlights when the current playback time is within the segment range.

```mermaid
sequenceDiagram
    participant Popup
    participant ContentScript
    participant Video

    loop Every 500ms
        Popup->>ContentScript: getCurrentTime
        ContentScript->>Video: Query playback position
        Video-->>ContentScript: currentTime
        ContentScript-->>Popup: currentTime
        Popup->>Popup: Check each segment bookmark
        Note over Popup: if startTime <= currentTime <= endTime
        Popup->>Popup: Add 'active' class to card
    end
```

---

### Personalizing Markers

Users can customize the appearance of progress bar markers.

#### Available Customizations

```mermaid
mindmap
  root((Marker Settings))
    Color Options
      Yellow/Gold
      Cyan
      Green
      Purple
      Pink
      Orange
    Visibility
      Show/Hide Markers
      Show/Hide Button
    Theme Integration
      Light Mode
      Dark Mode
      System Auto
```

#### Color Application Flow

```mermaid
flowchart TD
    User[User selects color in Settings]
    Save[Save to chrome.storage]

    subgraph ContentScript["Content Script"]
        Listen[Listen for storage changes]
        LoadColor[Load markerColor setting]
        SetVar[Set CSS variable --marker-color]
    end

    subgraph Markers["Progress Bar Markers"]
        Point[Point Indicators use variable]
        Segment[Segment Markers use variable]
    end

    User --> Save
    Save --> Listen
    Listen --> LoadColor
    LoadColor --> SetVar
    SetVar --> Point
    SetVar --> Segment
```

#### Color Values

| Name | Hex Code | CSS Variable |
|------|----------|--------------|
| Yellow | `#d3ae60` | `--marker-yellow` |
| Cyan | `#06b6d4` | `--marker-cyan` |
| Green | `#22c55e` | `--marker-green` |
| Purple | `#a855f7` | `--marker-purple` |
| Pink | `#ec4899` | `--marker-pink` |
| Orange | `#f97316` | `--marker-orange` |

---

### Theming

The extension supports three theme modes that apply across all interfaces.

#### Theme System

```mermaid
flowchart TD
    subgraph Selection["Theme Selection"]
        System[System: Follow OS]
        Light[Light Mode]
        Dark[Dark Mode]
    end

    subgraph Detection["System Detection"]
        MediaQuery["prefers-color-scheme: dark"]
    end

    subgraph Application["Apply Theme"]
        PopupTheme[Popup Interface]
        OverlayTheme[YouTube Overlays]
        FormTheme[In-page Forms]
        PopupTheme2[Hover Popups]
    end

    System --> MediaQuery
    MediaQuery -->|dark| DarkApply[Apply Dark]
    MediaQuery -->|light| LightApply[Apply Light]
    Light --> LightApply
    Dark --> DarkApply

    DarkApply --> Application
    LightApply --> Application
```

#### Theme CSS Variables

```css
/* Light Theme */
[data-theme="light"] {
  --bg-primary: #ffffff;
  --bg-secondary: #f3f4f6;
  --text-primary: #1f2937;
  --text-secondary: #6b7280;
  --border-color: #e5e7eb;
}

/* Dark Theme */
[data-theme="dark"] {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --text-primary: #f8fafc;
  --text-secondary: #94a3b8;
  --border-color: #334155;
}
```

#### Theme Sync Across Components

```mermaid
sequenceDiagram
    participant User
    participant Popup
    participant Storage
    participant ContentScript

    User->>Popup: Select theme
    Popup->>Popup: applyTheme()
    Popup->>Storage: saveSettings({theme})
    Storage-->>ContentScript: onChanged event
    ContentScript->>ContentScript: applyOverlayTheme()
    Note over ContentScript: Updates all overlays
```

---

### Tagging System

Tags allow users to organize and filter their bookmarked videos.

#### Tag Architecture

```mermaid
erDiagram
    VIDEO ||--o{ VIDEO_TAG : has
    TAG ||--o{ VIDEO_TAG : assigned_to

    VIDEO {
        string videoId PK
        string title
    }

    TAG {
        string id PK
        string name
        string color
        string createdAt
    }

    VIDEO_TAG {
        string videoId FK
        string tagId FK
    }
```

#### Tag Operations

```mermaid
flowchart TD
    subgraph CRUD["Tag CRUD Operations"]
        Create[Create Tag]
        Read[List All Tags]
        Update[Edit Tag Name/Color]
        Delete[Delete Tag]
    end

    subgraph Assignment["Video-Tag Assignment"]
        Assign[Add Tag to Video]
        Unassign[Remove Tag from Video]
        SetTags[Replace All Tags for Video]
    end

    subgraph Filtering["Library Filtering"]
        All[All Videos]
        Untagged[Untagged Videos]
        ByTag[Filter by Specific Tag]
    end

    Create --> Read
    Update --> Read
    Delete -->|Cascade| Unassign

    Assign --> Filtering
    SetTags --> Filtering
```

#### Tag Color Options

| Color | Hex | Use Case |
|-------|-----|----------|
| Cyan | `#06b6d4` | Learning/Tutorial |
| Green | `#22c55e` | Favorites |
| Purple | `#a855f7` | Review Later |
| Pink | `#ec4899` | Music |
| Orange | `#f97316` | Important |
| Yellow | `#eab308` | Work |
| Blue | `#3b82f6` | Entertainment |
| Red | `#ef4444` | Urgent |

#### Tag Management Modal

```mermaid
flowchart TD
    subgraph Modal["Tag Management Modal"]
        Header[All Tags Header]
        CreateForm[Create New Tag Form]
        TagList[Existing Tags List]
    end

    subgraph CreateForm
        NameInput[Tag Name Input]
        ColorPicker[Color Selection Grid]
        CreateBtn[Create Button]
    end

    subgraph TagList
        TagItem[Tag Item with Color Dot]
        EditBtn[Edit Button]
        DeleteBtn[Delete Button]
    end

    CreateBtn --> Validate{Valid?}
    Validate -->|Yes| SaveTag[Save to Storage]
    Validate -->|No| ShowError[Show Error]

    EditBtn --> EditModal[Edit Tag Modal]
    DeleteBtn --> ConfirmDelete[Confirm Deletion]
```

#### Video Tag Editor

```mermaid
flowchart TD
    User[User clicks Edit Tags on Video]
    Open[Open Video Tag Editor Modal]

    subgraph Editor["Tag Editor"]
        VideoInfo[Video Title Display]
        TagCheckboxes[Checkbox for Each Tag]
        SaveBtn[Save Changes]
        CancelBtn[Cancel]
    end

    Open --> Editor

    TagCheckboxes -->|Check| AddTag[Add to Selection]
    TagCheckboxes -->|Uncheck| RemoveTag[Remove from Selection]

    SaveBtn --> SetTags[setTagsForVideo]
    SetTags --> RefreshUI[Refresh Video Card]
```

---

### Import/Export

Users can backup and restore their bookmark data.

#### Export Format

```json
{
  "version": "1.0",
  "exportDate": "2024-04-05T10:30:00Z",
  "bookmarks": {
    "videoId1": [
      {
        "id": "bm_123",
        "videoId": "videoId1",
        "startTime": 60,
        "endTime": 120,
        "notes": "Important part",
        "createdAt": "2024-04-01T...",
        "videoTitle": "Video Title"
      }
    ],
    "videoId2": [...]
  }
}
```

#### Export Flow

```mermaid
flowchart TD
    Click[User clicks Export]
    Gather[Gather all bookmarks from storage]
    Format[Format as JSON with metadata]
    Create[Create Blob object]
    Download[Trigger download]
    File[bookmarks_YYYY-MM-DD.json]

    Click --> Gather --> Format --> Create --> Download --> File
```

#### Import Flow

```mermaid
flowchart TD
    Click[User clicks Import]
    Select[File picker opens]
    Read[Read JSON file]

    Validate{Valid Format?}
    Read --> Validate

    Validate -->|No| Error[Show error message]
    Validate -->|Yes| Parse[Parse bookmarks]

    Parse --> Merge{Merge or Replace?}
    Merge -->|Merge| Dedupe[Deduplicate by time]
    Merge -->|Replace| Clear[Clear existing]

    Dedupe --> Save[Save to storage]
    Clear --> Save
    Save --> Refresh[Refresh UI]
    Refresh --> Success[Show success message]
```

#### Import Validation Rules

| Check | Requirement |
|-------|-------------|
| Structure | Must have `bookmarks` object |
| Bookmark ID | Must exist and be string |
| Video ID | Must exist and be string |
| Start Time | Must be number >= 0 |
| End Time | If present, must be > startTime |
| Notes | Must be string |

---

## Message Passing Reference

### Popup → Content Script

| Action | Request | Response |
|--------|---------|----------|
| `getVideoInfo` | `{action: "getVideoInfo"}` | `{videoId, title, currentTime, duration, ready}` |
| `getCurrentTime` | `{action: "getCurrentTime"}` | `{currentTime, ready}` |
| `jumpToTime` | `{action: "jumpToTime", time: number}` | `{success: boolean}` |
| `refreshBookmarks` | `{action: "refreshBookmarks"}` | `{success: boolean}` |
| `settingsChanged` | `{action: "settingsChanged"}` | `{success: boolean}` |

### Popup → Background

| Action | Request | Response |
|--------|---------|----------|
| `getBookmarkStats` | `{action: "getBookmarkStats"}` | `{totalVideos, totalBookmarks}` |
| `exportBookmarks` | `{action: "exportBookmarks"}` | JSON string |
| `importBookmarks` | `{action: "importBookmarks", data: string}` | `{success, count}` |
| `searchBookmarks` | `{action: "searchBookmarks", query: string}` | Array of bookmarks |

---

## Settings Reference

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `theme` | string | `"system"` | `"system"`, `"light"`, or `"dark"` |
| `markerColor` | string | `"yellow"` | Color name for markers |
| `showMarkers` | boolean | `true` | Show markers on progress bar |
| `showButton` | boolean | `true` | Show bookmark button in player |

---

## File-by-File Summary

| File | Lines | Key Responsibilities |
|------|-------|---------------------|
| `manifest.json` | ~45 | Extension config, permissions, content scripts |
| `popup/popup.html` | ~585 | UI structure, all views and modals |
| `popup/popup.css` | ~1000 | Theming, responsive design, animations |
| `popup/popup.js` | ~2100 | Main logic, storage classes, UI handlers |
| `content/content-script.js` | ~1300 | YouTube integration, markers, forms |
| `content/content-script.css` | ~585 | Marker styling, overlays, animations |
| `background/background.js` | ~435 | Service worker, messaging hub |
| `utils/storage.js` | ~287 | Storage utilities, search, validation |

**Total: ~6000+ lines of code**
