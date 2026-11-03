# YouTube Bookmarker - Feature Guide

## Quick Overview

YouTube Bookmarker lets you save, organize, and revisit specific moments in YouTube videos. Think of it as highlighting a book, but for video content.

---

## The Two Interfaces

```mermaid
flowchart LR
    subgraph Interfaces["User Interfaces"]
        direction TB
        Popup["🧩 Popup Interface"]
        Overlay["🎬 YouTube Overlay"]
    end

    subgraph Popup
        P1[Library View]
        P2[Video View]
        P3[Settings]
        P4[Bookmark Form]
    end

    subgraph Overlay
        O1[Progress Bar Markers]
        O2[Bookmark Button]
        O3[Hover Popups]
        O4[Slide-in Panels]
    end

    Popup --> Overlay
    Overlay --> Popup
```

### 1. Popup Interface

Access by clicking the extension icon in Chrome toolbar.

**When on a YouTube video page:**
```
┌──────────────────────────────────────┐
│ 🔖 YouTube Bookmarker    ⚙️  🔍      │
├──────────────────────────────────────┤
│ ┌────┐  Video Title Here             │
│ │ 🖼️ │  📌 Tag1  📌 Tag2             │
│ └────┘                               │
│                                      │
│    [ + CREATE BOOKMARK ]             │
│                                      │
├──────────────────────────────────────┤
│ BOOKMARKS (3)          ✏️  👁️  🗑️   │
├──────────────────────────────────────┤
│ │ 2:45 │ Important explanation...    │
│ ├──────┼─────────────────────────────│
│ │ 5:30-7:15 │ Tutorial section       │
│ ├──────┼─────────────────────────────│
│ │ 10:00 │ Key takeaway               │
├──────────────────────────────────────┤
│         ← Back to Library            │
└──────────────────────────────────────┘
```

**When NOT on YouTube:**
```
┌──────────────────────────────────────┐
│ 🔖 YouTube Bookmarker    ⚙️  🔍      │
├──────────────────────────────────────┤
│ Filter: [ All Videos ▼ ]             │
├──────────────────────────────────────┤
│ ┌────┐  Learn React in 2024          │
│ │ 🖼️ │  📌 Learning  • 5 bookmarks   │
│ └────┘  [ Open ] [ Watch ] [ ⋯ ]     │
├──────────────────────────────────────┤
│ ┌────┐  Advanced TypeScript          │
│ │ 🖼️ │  📌 Work  • 3 bookmarks       │
│ └────┘  [ Open ] [ Watch ] [ ⋯ ]     │
├──────────────────────────────────────┤
│ ┌────┐  Music Playlist               │
│ │ 🖼️ │  • 2 bookmarks                │
│ └────┘  [ Open ] [ Watch ] [ ⋯ ]     │
└──────────────────────────────────────┘
```

### 2. YouTube Video Overlay

Elements injected directly into the YouTube player.

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│                    VIDEO CONTENT                        │
│                                                         │
│                                                         │
├─────────────────────────────────────────────────────────┤
│ ▶️  ────●──────█████──────●─────────── 15:30 / 25:00    │
│        ↑      ↑    ↑      ↑                [BOOKMARK]   │
│      point  segment     point                button     │
│      marker  marker    marker                           │
└─────────────────────────────────────────────────────────┘

When hovering over a marker:
        ┌──────────────────┐
        │ 📌 BOOKMARK      │
        │ 5:30             │
        │ Key explanation  │
        │ Click for details│
        └──────────────────┘
```

---

## Feature 1: Bookmark Management

### Creating Bookmarks

Three ways to create a bookmark:

```mermaid
flowchart TD
    subgraph Methods["Creation Methods"]
        M1["1️⃣ Popup: Click 'CREATE BOOKMARK'"]
        M2["2️⃣ YouTube: Click red BOOKMARK button"]
        M3["3️⃣ Right-click: Context menu option"]
    end

    M1 --> Form
    M2 --> Form
    M3 --> Form

    subgraph Form["Bookmark Form"]
        Time["⏱️ Start Time (auto-filled)"]
        End["⏱️ End Time (optional)"]
        Notes["📝 Notes"]
        Save["💾 Save"]
    end

    Form --> Created["✅ Bookmark Created"]
    Created --> Marker["📍 Marker on Progress Bar"]
```

**Bookmark Types:**

| Type | Has End Time? | Visual | Use Case |
|------|---------------|--------|----------|
| **Point** | No | Thin vertical line | Mark a specific moment |
| **Segment** | Yes | Colored bar | Mark a range/section |

### Editing Bookmarks

```mermaid
flowchart LR
    View[View bookmark card] --> Edit[Click ✏️ Edit]
    Edit --> Form[Edit form appears]
    Form --> Modify[Change time/notes]
    Modify --> Save[Save changes]
    Save --> Updated[✅ Updated]
```

### Deleting Bookmarks

| Action | Scope | Location |
|--------|-------|----------|
| Delete single | One bookmark | Bookmark card → More → Delete |
| Delete all for video | All bookmarks for a video | Video header → 🗑️ icon |
| Delete all data | Everything | Settings → Danger Zone |

---

## Feature 2: Segment Markers

Segment markers are the visual indicators on YouTube's progress bar.

### How They Work

```mermaid
flowchart TD
    Bookmark[Bookmark saved] --> Check{Has end time?}
    Check -->|No| Point[Create POINT marker]
    Check -->|Yes| Segment[Create SEGMENT marker]

    Point --> Position1["Position: startTime / duration × 100%"]
    Segment --> Position2["Position: startTime to endTime"]

    Position1 --> Inject[Inject into progress bar]
    Position2 --> Inject

    Inject --> Visible[Visible on YouTube player]
```

### Marker Interactions

```mermaid
flowchart LR
    subgraph Hover["On Hover"]
        H1[Popup appears above marker]
        H2[Shows time + preview of notes]
    end

    subgraph Click["On Click"]
        C1[View panel slides in from right]
        C2[Full bookmark details]
        C3[Jump to time button]
        C4[Edit button]
    end

    Marker --> Hover
    Marker --> Click
```

### Active State

For segment bookmarks, the bookmark card highlights when you're watching that section:

```
Timeline:  ─────────█████████─────────────
                    ↑       ↑
                  start    end

Playing at 6:30 (within 5:30-7:15):
┌────────────────────────────────┐
│ │ 5:30-7:15 │ Tutorial section │ ← HIGHLIGHTED
└────────────────────────────────┘
```

---

## Feature 3: Personalizing Markers

### Marker Colors

Choose from 6 colors in Settings → Appearance:

| Color | Preview | Best For |
|-------|---------|----------|
| Yellow | 🟡 | Default, high visibility |
| Cyan | 🔵 | Cool, calm videos |
| Green | 🟢 | Tutorials, learning |
| Purple | 🟣 | Creative content |
| Pink | 🩷 | Personal favorites |
| Orange | 🟠 | Important/urgent |

### Visibility Controls

```mermaid
flowchart LR
    subgraph Settings["Settings Toggles"]
        S1["Show markers: ON/OFF"]
        S2["Show button: ON/OFF"]
    end

    S1 -->|OFF| Hide1[Progress bar markers hidden]
    S1 -->|ON| Show1[Progress bar markers visible]

    S2 -->|OFF| Hide2[BOOKMARK button hidden]
    S2 -->|ON| Show2[BOOKMARK button visible]
```

---

## Feature 4: Theming

### Theme Options

```mermaid
flowchart TD
    subgraph Themes["Theme Selection"]
        System["🖥️ System\nFollows OS preference"]
        Light["☀️ Light\nLight backgrounds"]
        Dark["🌙 Dark\nDark backgrounds"]
    end

    System --> OS{OS Setting?}
    OS -->|Dark Mode| DarkUI
    OS -->|Light Mode| LightUI

    Light --> LightUI[Light Interface]
    Dark --> DarkUI[Dark Interface]
```

### Where Theme Applies

- ✅ Popup interface
- ✅ In-page bookmark form
- ✅ In-page view panel
- ✅ Hover popups
- ⚪ Progress bar (only marker colors change)

---

## Feature 5: Tagging System

Tags help you organize and filter your bookmarked videos.

### Tag Structure

```mermaid
erDiagram
    VIDEO ||--o{ ASSIGNMENT : has
    TAG ||--o{ ASSIGNMENT : belongs_to

    VIDEO {
        string id
        string title
    }
    TAG {
        string id
        string name
        string color
    }
    ASSIGNMENT {
        string videoId
        string tagId
    }
```

### Creating Tags

1. Open popup
2. Click on tag area or "Edit Tags" button
3. Open "Manage Tags" modal
4. Enter tag name
5. Select color from 8 options
6. Click "Create"

**Available Tag Colors:**
| Cyan | Green | Purple | Pink |
|------|-------|--------|------|
| 🔵 | 🟢 | 🟣 | 🩷 |

| Orange | Yellow | Blue | Red |
|--------|--------|------|-----|
| 🟠 | 🟡 | 💙 | 🔴 |

### Assigning Tags to Videos

```mermaid
flowchart TD
    Video[Select a video] --> Edit[Click 'Edit Tags']
    Edit --> Modal[Tag assignment modal opens]
    Modal --> Select[Check/uncheck tags]
    Select --> Save[Save]
    Save --> Display[Tags shown as pills on video card]
```

### Filtering by Tags

In the Library view, use the filter dropdown:

```
┌──────────────────────────────┐
│ Filter: [ All Videos ▼ ]     │
│          ├─ All Videos       │
│          ├─ Untagged         │
│          ├─ 📌 Learning      │
│          ├─ 📌 Work          │
│          └─ 📌 Music         │
└──────────────────────────────┘
```

| Filter | Shows |
|--------|-------|
| All Videos | Every bookmarked video |
| Untagged | Videos with no tags |
| [Tag Name] | Only videos with that tag |

---

## Feature 6: Import/Export

### Exporting Your Data

```mermaid
flowchart LR
    Settings[Open Settings] --> Export[Click 'Export Bookmarks']
    Export --> JSON[JSON file generated]
    JSON --> Download[Auto-download]
    Download --> File["bookmarks_2024-04-05.json"]
```

**Export includes:**
- All videos and their bookmarks
- Bookmark timestamps
- Notes
- Video titles
- Creation dates

### Importing Data

```mermaid
flowchart LR
    Settings[Open Settings] --> Import[Click 'Import Bookmarks']
    Import --> Select[Select JSON file]
    Select --> Validate{Valid format?}
    Validate -->|Yes| Merge[Merge with existing]
    Validate -->|No| Error[Show error]
    Merge --> Success[✅ Import complete]
```

**Use cases:**
- Backup your bookmarks
- Transfer between computers
- Share with others
- Restore after reinstall

---

## Keyboard Shortcuts

| Context | Key | Action |
|---------|-----|--------|
| Form open | `Escape` | Close form/cancel |
| Time input | `Tab` | Move to next field |

---

## Quick Reference

### Bookmark Card Actions

```
┌─────────────────────────────────────────┐
│ │ 2:45 │ Important explanation here... │
│         ├───────────────────────────────│
│         │ [✏️ Edit] [⋯ More]           │
│         │           ├─ Jump to time    │
│         │           ├─ Delete bookmark │
│         │           └─ Copy time       │
└─────────────────────────────────────────┘
```

### Video Card Actions (Library)

```
┌─────────────────────────────────────────┐
│ ┌────┐  Video Title                     │
│ │ 🖼️ │  📌 Tag1  📌 Tag2                │
│ └────┘  5 bookmarks                     │
│         [Open] [Watch] [⋯ More]         │
│                        ├─ Edit Tags     │
│                        ├─ Delete Video  │
│                        └─ Copy Link     │
└─────────────────────────────────────────┘
```

---

## Settings Summary

| Setting | Options | Default |
|---------|---------|---------|
| Theme | System, Light, Dark | System |
| Marker Color | Yellow, Cyan, Green, Purple, Pink, Orange | Yellow |
| Show Markers | On/Off | On |
| Show Button | On/Off | On |

---

## Tips & Tricks

1. **Quick timestamp capture**: Use the "Get current time" button to snap the exact moment

2. **Segment bookmarks**: Great for marking tutorial sections, music drops, or important discussions

3. **Tag strategy**: Create tags like "Watch Later", "Important", "Reference" for better organization

4. **Hover preview**: Hover over any marker to quickly see what it's about without clicking

5. **Jump from library**: Click "Watch" on a video card to open the video at your first bookmark

6. **Export regularly**: Keep backups of your bookmarks, especially before browser updates
