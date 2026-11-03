# Create Bookmark Form View

**Status:** Updated
**Last Modified:** 2026-03-30

## Overview

The Create Bookmark Form is a full-screen view that appears when the user clicks "CREATE BOOKMARK" from the Video Player view. It provides a clean, focused interface for adding timestamps and notes.

## Screenshot Reference

```
┌─────────────────────────────────────────────┐
│ YouTube Bookmarker              [🔍] [⚙️]   │  ← Header (shared)
├─────────────────────────────────────────────┤
│                                             │
│ NEW ENTRY                                   │  ← Red label
│ Capture Moment                              │  ← Large title
│ Annotate the current video sequence with    │  ← Description
│ precise timestamps and editorial notes.     │
│                                             │
├─────────────────────────────────────────────┤
│ START TIME          END TIME (OPTIONAL)     │
│ ┌────────────┐      ┌────────────┐          │
│ │ 04:22    ⏱ │      │ --:--    ⏱ │          │
│ └────────────┘      └────────────┘          │
│                                             │
│ EDITORIAL NOTES                             │
│ ┌─────────────────────────────────────────┐ │
│ │ What makes this segment important?      │ │
│ │ Reflect on the creator's argument or    │ │
│ │ technical detail...                     │ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ ┌─────────────────────────────────────────┐ │
│ │ 🖼  CURRENTLY WATCHING                  │ │  ← Context card
│ │     Video title here...                 │ │
│ └─────────────────────────────────────────┘ │
│                                             │
├─────────────────────────────────────────────┤
│ [  CANCEL  ]     [ SAVE BOOKMARK ]          │  ← Footer actions
└─────────────────────────────────────────────┘
```

## File Locations

| Component      | File               | Lines/Selectors                                                                               |
| -------------- | ------------------ | --------------------------------------------------------------------------------------------- |
| HTML Structure | `popup/popup.html` | Lines 87-155 (`#bookmark-form-section`)                                                       |
| Styles         | `popup/popup.css`  | `#bookmark-form-section`, `.form-*`, `.timestamp-*`, `.context-*`, `.btn-save`, `.btn-cancel` |
| JavaScript     | `popup/popup.js`   | `showBookmarkForm()`, `hideBookmarkForm()`, `handleBookmarkSubmit()`                          |

## HTML Structure

```html
<div id="bookmark-form-section" style="display: none">
  <!-- Form Header -->
  <section class="form-header-section">
    <span class="form-label-tag">New Entry</span>
    <h1 class="form-title">Capture Moment</h1>
    <p class="form-description">Annotate the current video sequence...</p>
  </section>

  <!-- Form Content -->
  <div class="form-content">
    <form id="bookmark-form">
      <!-- Timestamp Grid -->
      <div class="timestamp-grid">
        <div class="timestamp-field">
          <label for="start-time">Start Time</label>
          <div class="time-input-wrapper">
            <input type="text" id="start-time" placeholder="00:00" required />
            <button type="button" id="get-current-time" class="time-icon-btn">
              <!-- clock icon -->
            </button>
          </div>
        </div>
        <div class="timestamp-field">
          <label for="end-time">End Time (Optional)</label>
          <div class="time-input-wrapper">
            <input type="text" id="end-time" placeholder="--:--" />
            <button type="button" id="get-end-time" class="time-icon-btn">
              <!-- add time icon -->
            </button>
          </div>
        </div>
      </div>

      <!-- Notes Section -->
      <div class="notes-field">
        <label for="notes">Notes</label>
        <textarea id="notes" rows="4" placeholder="..."></textarea>
      </div>

      <!-- Context Hint Card -->
      <div class="context-hint-card">
        <div class="context-thumbnail">
          <img id="context-video-thumbnail" src="" alt="" />
        </div>
        <div class="context-info">
          <span class="context-label">Currently Watching</span>
          <p id="context-video-title" class="context-title">Video title</p>
        </div>
      </div>
    </form>
  </div>

  <!-- Footer Actions -->
  <footer class="form-footer">
    <button type="button" id="cancel-bookmark" class="btn-cancel">
      Cancel
    </button>
    <button
      type="submit"
      id="save-bookmark"
      form="bookmark-form"
      class="btn-save"
    >
      Save Bookmark
    </button>
  </footer>
</div>
```

## Key CSS Classes

| Class                      | Purpose                            |
| -------------------------- | ---------------------------------- |
| `#bookmark-form-section`   | Full-height flex container         |
| `.form-header-section`     | Top section with title/description |
| `.form-label-tag`          | "NEW ENTRY" red uppercase label    |
| `.form-title`              | "Capture Moment" large heading     |
| `.form-description`        | Gray helper text                   |
| `.form-content`            | Scrollable form area               |
| `.timestamp-grid`          | 2-column grid for time inputs      |
| `.timestamp-field`         | Individual time field container    |
| `.time-input-wrapper`      | Input + icon button wrapper        |
| `.time-icon-btn`           | Clock icon button (red primary)    |
| `.time-icon-btn-secondary` | Clock icon button (gray)           |
| `.notes-field`             | Textarea container                 |
| `.context-hint-card`       | "Currently Watching" info card     |
| `.context-thumbnail`       | 40x40px square thumbnail           |
| `.context-label`           | Red uppercase "CURRENTLY WATCHING" |
| `.context-title`           | Video title (truncated)            |
| `.form-footer`             | Sticky bottom action bar           |
| `.btn-cancel`              | Gray text button (flex: 1)         |
| `.btn-save`                | Red gradient button (flex: 2)      |

## JavaScript Functions

### View Management

- `showBookmarkForm()` - Shows form, hides video player view, pre-fills start time
- `hideBookmarkForm()` - Hides form, shows video player view, clears inputs

### Form Handling

- `handleBookmarkSubmit(e)` - Validates and saves bookmark
- `getCurrentVideoTime()` - Fetches current time, sets start input
- `getCurrentVideoTimeForEnd()` - Fetches current time, sets end input
- `formatTimeInput(input)` - Auto-formats time as user types
- `parseTime(timeString)` - Converts "MM:SS" to seconds
- `formatTime(seconds)` - Converts seconds to "MM:SS" or "HH:MM:SS"

## Form Validation

1. **Start Time** (required)
   - Must be valid time format (MM:SS or HH:MM:SS)
   - Validated by `parseTime()` returning non-null

2. **End Time** (optional)
   - If provided, must be greater than start time
   - Error: "End time must be after start time"

3. **Notes** (optional)
   - No validation, trimmed before save

## Interaction Flow

1. User clicks "CREATE BOOKMARK" in Video Player view
2. Form appears with current video time pre-filled
3. User can click clock icons to update times
4. User enters optional end time and notes
5. Click "Save Bookmark":
   - Validates inputs
   - Saves to storage
   - Returns to Video Player view
   - Shows success message
6. Click "Cancel":
   - Discards changes
   - Returns to Video Player view

## Design Details

### Input Fields

- Background: `var(--surface-container-low)` (#f3f3f3)
- Focus: White background + 2px red ring
- Border-radius: 8px
- Padding: 12px (inputs), 16px (textarea)

### Buttons

- **Cancel**: Transparent, gray text, full-width pill
- **Save**: Red gradient, white text, shadow, pill shape
- Both have uppercase text, 1px letter-spacing

### Context Card

- Soft gray background
- 40x40 square thumbnail (YouTube CDN)
- Two-line layout: label + title
