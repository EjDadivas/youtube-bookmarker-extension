# Publishing to Chrome Web Store

## Prerequisites

1. **Google Developer Account** - One-time $5 registration fee
   - Sign up at: https://chrome.google.com/webstore/devconsole/register

2. **Build the extension package**
   ```bash
   npm run package
   ```
   This creates `releases/excerpt-chrome-<version>.zip` ready for upload (plus Edge and Firefox zips in `releases/`).

## Step-by-Step Publishing

### 1. Access the Developer Dashboard

Go to: https://chrome.google.com/webstore/devconsole

### 2. Create a New Item

1. Click **"New Item"** button
2. Upload `releases/excerpt-chrome-<version>.zip`
3. Click **"Upload"**

### 3. Fill in Store Listing

#### Product Details
- **Name**: Excerpt – Clips & Notes for YouTube
- **Summary** (132 chars max): Save timestamps on YouTube videos with notes. Organize bookmarks by category and jump to any moment instantly.
- **Description**:
  ```
  Excerpt lets you save timestamps while watching YouTube videos.

  Features:
  • Save bookmarks at any timestamp with custom notes
  • Organize bookmarks into categories
  • Click any bookmark to jump directly to that moment
  • Search and filter your saved bookmarks
  • Export and import your bookmark collection
  • Works on any YouTube video

  Perfect for:
  • Students taking notes on educational videos
  • Researchers marking important segments
  • Music lovers saving favorite moments in long mixes
  • Anyone who wants to remember key points in videos
  ```

#### Category
- Select: **Productivity**

#### Language
- Select your primary language (English)

### 4. Upload Graphics

Required assets (prepare these beforehand):

| Asset | Size | Format |
|-------|------|--------|
| Icon | 128x128 px | PNG |
| Screenshot 1 | 1280x800 or 640x400 px | PNG/JPG |
| Screenshot 2 | 1280x800 or 640x400 px | PNG/JPG |
| Promotional tile (small) | 440x280 px | PNG/JPG |

**Tips for screenshots:**
- Show the popup with bookmarks
- Show the extension working on a YouTube video
- Show the bookmark markers on the video timeline

### 5. Privacy Tab

#### Single Purpose Description
```
This extension allows users to bookmark specific timestamps in YouTube videos, add notes to those bookmarks, and quickly navigate back to saved moments.
```

#### Permissions Justification

| Permission | Justification |
|------------|---------------|
| `activeTab` | Required to interact with the currently active YouTube tab when the user clicks the extension icon, allowing the extension to read the current video timestamp and display bookmarks for the video being watched. |
| `host_permissions` | Required to access YouTube video pages to detect video playback, read the current timestamp, and enable the bookmark overlay UI. The extension only runs on YouTube and does not access any other websites. |
| `scripting` | Required to inject the content script that creates the bookmark UI overlay on YouTube video pages, enabling users to add, view, and navigate to saved timestamps. |
| `storage` | Required to save bookmarks locally on the user's device. All bookmark data (timestamps, notes, video IDs) is stored locally using Chrome's storage API and is never transmitted to external servers. |
| `tabs` | Required to detect when the user navigates to a YouTube video page and to get the current tab's URL for associating bookmarks with specific videos. |

#### Remote Code Justification
```
This extension does not use any remote code. All JavaScript is bundled within the extension package.
```

#### Data Usage
- Select: **"I do not collect or use user data"**
- Check the certification checkbox to confirm compliance with Developer Program Policies

### 6. Distribution Tab

- **Visibility**: Public (or Unlisted for testing)
- **Distribution**: All regions (or select specific countries)

### 7. Submit for Review

1. Click **"Submit for Review"**
2. Review typically takes 1-3 business days
3. You'll receive an email when approved or if changes are needed

## After Publishing

### Updating the Extension

1. Make your code changes
2. **Bump the version** in `manifest.json`:
   ```json
   "version": "1.0.1"
   ```
3. Rebuild:
   ```bash
   npm run package
   ```
4. Go to Developer Dashboard → Your extension → **"Package"** tab
5. Click **"Upload new package"**
6. Upload the new zip file
7. Submit for review

### Monitoring

- Check the **"Statistics"** tab for install counts
- Monitor **"User Feedback"** for reviews and issues
- Respond to user reviews when appropriate

## Common Rejection Reasons

1. **Missing or unclear privacy policy** - Add one if you handle any user data
2. **Misleading description** - Ensure description matches actual functionality
3. **Broken functionality** - Test thoroughly before submitting
4. **Permission overreach** - Only request permissions you actually use
5. **Trademark issues** - Don't use "YouTube" in the extension name prominently

## Testing Before Submission

Always test the production build locally first:

1. Run `npm run build:chrome`
2. Go to `chrome://extensions/`
3. Enable **Developer mode**
4. Click **"Load unpacked"**
5. Select the `dist/` folder
6. Test all features on YouTube

## Useful Links

- [Developer Dashboard](https://chrome.google.com/webstore/devconsole)
- [Publishing Documentation](https://developer.chrome.com/docs/webstore/publish)
- [Review Guidelines](https://developer.chrome.com/docs/webstore/program-policies)
- [Manifest V3 Guide](https://developer.chrome.com/docs/extensions/mv3/intro)
