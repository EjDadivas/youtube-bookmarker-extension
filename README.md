# YouTube Video Bookmarker Chrome Extension

A comprehensive Chrome extension that allows users to bookmark specific timestamps in YouTube videos with notes and easy navigation.

## Features

### Core Functionality
- **Bookmark Creation**: Automatically capture current video timestamp when creating bookmarks
- **Editable Timestamps**: Modify start and end times with user-friendly time input
- **Notes & Annotations**: Add detailed notes and descriptions to bookmarks
- **Video Association**: Bookmarks are automatically associated with specific YouTube video IDs

### User Interface
- **Clean Popup Interface**: Intuitive popup that opens when clicking the extension icon
- **Real-time Video Info**: Displays current video title and playback position
- **Bookmark Management**: View, edit, and delete existing bookmarks
- **Visual Indicators**: Red markers on YouTube's progress bar showing bookmarked positions

### Data Management
- **Local Storage**: All bookmarks stored locally using Chrome's storage API
- **Data Persistence**: Bookmarks persist across browser sessions
- **Export/Import**: Backup and restore bookmark data (JSON format)

### Advanced Features
- **One-Click Navigation**: Jump directly to bookmarked timestamps
- **Context Menu Integration**: Right-click on YouTube pages to create bookmarks
- **Dynamic Loading Support**: Handles YouTube's SPA navigation properly
- **Responsive Design**: Works well on different screen sizes

## Installation & Setup

### Prerequisites
- Google Chrome browser (version 88 or later for Manifest V3 support)
- Basic knowledge of Chrome extension installation

### Installation Steps

1. **Download or Clone the Extension**
   ```bash
   git clone <repository-url>
   cd youtube-bookmarker-extension
   ```

2. **Generate Extension Icons**
   ```bash
   cd icons
   # Follow the instructions in icons/README.md to generate PNG icons
   # from the provided SVG file
   ```

3. **Load the Extension in Chrome**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top-right corner)
   - Click "Load unpacked" button
   - Select the `youtube-bookmarker-extension` directory
   - The extension should now appear in your extensions list

4. **Verify Installation**
   - Look for the YouTube Bookmarker icon in your Chrome toolbar
   - Navigate to any YouTube video page
   - Click the extension icon to open the popup

### Icon Generation (Important!)

Before using the extension, you must generate the PNG icon files:

```bash
# Using ImageMagick (recommended)
brew install imagemagick  # macOS
sudo apt-get install imagemagick  # Ubuntu

cd icons
convert icon.svg -resize 16x16 icon16.png
convert icon.svg -resize 48x48 icon48.png
convert icon.svg -resize 128x128 icon128.png
```

## Usage Guide

### Creating Bookmarks

1. **Navigate to a YouTube Video**
   - Open any YouTube video in your browser

2. **Open the Extension**
   - Click the YouTube Bookmarker icon in your Chrome toolbar
   - The popup will automatically detect the current video

3. **Create a Bookmark**
   - The current timestamp is pre-filled in the "Start Time" field
   - (Optional) Modify the start time or add an end time
   - Add notes/description in the text area
   - Click "Save Bookmark"

4. **Alternative: Context Menu**
   - Right-click anywhere on a YouTube video page
   - Select "Create YouTube Bookmark" from the context menu

### Managing Bookmarks

- **View Bookmarks**: All bookmarks for the current video appear in the popup
- **Jump to Bookmark**: Click the "Jump to" button next to any bookmark
- **Edit Bookmark**: Click "Edit" to modify an existing bookmark
- **Delete Bookmark**: Click "Delete" to remove a bookmark

### Visual Indicators

- Red markers appear on YouTube's progress bar at bookmarked positions
- Hover over markers to see bookmark details
- Click markers to jump to that timestamp

## File Structure

```
youtube-bookmarker-extension/
├── manifest.json                 # Extension manifest (Manifest V3)
├── popup/                        # Popup interface
│   ├── popup.html               # Popup HTML structure
│   ├── popup.css                # Popup styling
│   └── popup.js                 # Popup functionality
├── content/                      # Content scripts for YouTube pages
│   ├── content-script.js        # Main content script
│   └── content-script.css       # Content script styling
├── background/                   # Background service worker
│   └── background.js            # Extension background logic
├── utils/                        # Shared utilities
│   └── storage.js               # Storage management utilities
├── icons/                        # Extension icons
│   ├── icon.svg                 # Source SVG icon
│   ├── icon16.png              # 16x16 toolbar icon
│   ├── icon48.png              # 48x48 management icon
│   ├── icon128.png             # 128x128 store icon
│   └── README.md               # Icon generation instructions
└── README.md                    # This file
```

## Technical Details

### Manifest V3 Compliance
- Uses Chrome Extension Manifest V3
- Service worker architecture
- Modern permissions model

### Permissions Used
- `storage`: Local data persistence
- `activeTab`: Interact with current tab
- `scripting`: Dynamic content script injection
- `tabs`: Tab management
- Host permissions for `*.youtube.com`

### Browser Compatibility
- Chrome 88+
- Edge 88+
- Other Chromium-based browsers with Manifest V3 support

### Data Storage
- Bookmarks stored locally using `chrome.storage.local`
- No external servers or data collection
- Data persists across browser sessions

## Development

### Project Setup
```bash
# Clone the repository
git clone <repository-url>
cd youtube-bookmarker-extension

# Generate icons (see icons/README.md)
# Load as unpacked extension in Chrome
```

### Key Components

#### Content Script (`content/content-script.js`)
- Detects YouTube video pages
- Interacts with YouTube player API
- Injects bookmark indicators
- Handles video navigation

#### Popup Interface (`popup/`)
- User interface for bookmark creation
- Displays existing bookmarks
- Communicates with content scripts

#### Background Worker (`background/background.js`)
- Handles extension lifecycle
- Manages cross-script communication
- Provides context menu functionality

#### Storage Utilities (`utils/storage.js`)
- Abstraction layer for Chrome storage API
- Bookmark CRUD operations
- Data validation and error handling

### Testing

1. **Load Extension**: Load as unpacked extension in Chrome
2. **Test Basic Functionality**:
   - Navigate to YouTube video
   - Create bookmark
   - Verify bookmark appears in list
   - Test jumping to bookmark
3. **Test Edge Cases**:
   - Video page navigation
   - Multiple bookmarks per video
   - Invalid time inputs
   - Network connectivity issues

### Building for Production

1. **Generate Icons**: Ensure all PNG icons are generated
2. **Code Review**: Check for console errors and edge cases
3. **Testing**: Test on different YouTube videos and scenarios
4. **Packaging**: Zip the extension directory (exclude development files)

## Chrome Web Store Submission

### Preparation Checklist
- [ ] All PNG icons generated and present
- [ ] Extension tested thoroughly
- [ ] No console errors in production
- [ ] Privacy policy prepared (if required)
- [ ] Screenshots and promotional images ready

### Submission Process
1. Go to [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/developer/dashboard)
2. Click "Add new item"
3. Upload the extension ZIP file
4. Fill in extension details, description, and screenshots
5. Set pricing and availability
6. Submit for review

### Store Listing Suggestions
- **Title**: YouTube Video Bookmarker
- **Summary**: Bookmark timestamps in YouTube videos with notes
- **Description**: Highlight important moments in YouTube videos with timestamp bookmarks and personal notes. Navigate instantly to saved positions.

## Troubleshooting

### Common Issues

**Extension not loading:**
- Ensure icons are generated (PNG files exist)
- Check manifest.json for syntax errors
- Verify Chrome version supports Manifest V3

**Bookmarks not saving:**
- Check browser storage permissions
- Verify extension has storage access
- Check browser console for errors

**YouTube player not detected:**
- YouTube may have updated their interface
- Try refreshing the page
- Check content script console logs

**Visual indicators not showing:**
- Ensure video has loaded completely
- Check if content script injected properly
- Verify CSS selectors still match YouTube's layout

### Debug Mode
- Open Chrome DevTools on extension popup/background pages
- Check Console tab for error messages
- Use Application tab to inspect storage data

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with proper testing
4. Submit a pull request

## License

[Add your chosen license here]

## Support

For issues and feature requests, please [create an issue](link-to-issues) in the repository.

---

**Note**: This extension is not affiliated with YouTube or Google. It is an independent project created for educational and productivity purposes.
