# Cross-browser support

Excerpt is one codebase. The build produces a package for each store.

| Browser | Folder to load unpacked | Store zip | Store |
| --- | --- | --- | --- |
| Chrome | `dist/` | `releases/excerpt-chrome-<version>.zip` | Chrome Web Store |
| Brave, Vivaldi, Arc | `dist/` | same Chrome zip | Chrome Web Store |
| Opera | `dist/` | same Chrome zip | Chrome Web Store (via Opera's "Install Chrome Extensions"), or addons.opera.com |
| Edge | `dist-edge/` | `releases/excerpt-edge-<version>.zip` | Edge Add-ons |
| Firefox 140+ | `dist-firefox/` | `releases/excerpt-firefox-<version>.zip` | addons.mozilla.org (AMO) |
| Safari | not built yet | | App Store (see the end of this file) |

## How the build works

- `manifest.json` is the Chrome/Edge manifest and the single source of truth. Loading the repo root unpacked in Chrome still works.
- `manifest.firefox.json` holds only the Firefox-only keys (`browser_specific_settings.gecko`). The build merges it on top of `manifest.json` for the Firefox package.
- Chrome and Edge builds are minified with esbuild. The Firefox build copies the files unminified, so AMO needs no separate source-code upload (see "Firefox (AMO)" below).
- The code calls `chrome.*` everywhere. Firefox MV3 supports `chrome.*` with promises, so neither `webextension-polyfill` nor WXT is needed.

| Command | What it does |
| --- | --- |
| `npm run build` | Builds `dist/`, `dist-edge/`, `dist-firefox/` |
| `npm run build:chrome` / `build:edge` / `build:firefox` | Builds one target |
| `npm run package` | Builds all three and writes the zips to `releases/` |
| `npm run firefox` | Builds Firefox and opens it in a fresh Firefox profile (`web-ext run`) |
| `npm run lint:firefox` | Builds Firefox and runs Mozilla's linter (`web-ext lint`) |
| `npm test` | Checks that required files exist and the manifests are valid |
| `npm run clean` | Deletes all build output and zips |

## Firefox add-on ID

`manifest.firefox.json` sets the add-on ID to `excerpt@ejbuilds.dev`.

- It's permanent: once AMO accepts a version with this ID, every future update must use the same ID.
- It must be unique on AMO. If the upload says the ID is taken, choose another one.

## Testing

### Firefox

You need Firefox 140 or newer (regular Firefox or Developer Edition).

1. **Lint:** `npm run lint:firefox`. Expect 0 errors. Warnings named `UNSAFE_VAR_ASSIGNMENT` come from `innerHTML`. The values are escaped with `escapeHtml`, so those warnings are expected.
2. **Run:** `npm run firefox`. Firefox opens with a temporary profile and Excerpt loaded as a temporary add-on.
   - When you change code, run `npm run build:firefox` in a second terminal. `web-ext` reloads the extension on its own.
   - To keep your test bookmarks between runs, use a saved profile outside the repo:
     `npx web-ext run --source-dir dist-firefox --firefox-profile ~/excerpt-ff-profile --profile-create-if-missing --keep-profile-changes`
   - If Firefox isn't found, add `--firefox=/Applications/Firefox.app/Contents/MacOS/firefox` (or `--firefox=deved`).
3. **Check the permission.** Open `about:addons`, then Excerpt, then the Permissions tab. Access to youtube.com must be on. Firefox lets users turn it off, and then nothing runs on YouTube.
4. **Run the feature checklist** below.
5. **Debugging:**
   - Popup and library console: `about:debugging#/runtime/this-firefox`, then Excerpt, then **Inspect**. To keep the popup open while you inspect it, choose "Disable Popup Auto-Hide" from the toolbox's ⋯ menu.
   - Content-script logs show up in the YouTube tab's own Web Console.

### Edge, Brave, Opera, Vivaldi, Arc (load unpacked)

1. Run `npm run build`.
2. Open the browser's extensions page:

   | Browser | URL | Developer mode toggle |
   | --- | --- | --- |
   | Edge | `edge://extensions` | left sidebar |
   | Brave | `brave://extensions` | top right |
   | Opera | `opera://extensions` | top right |
   | Vivaldi | `vivaldi://extensions` | top right |
   | Arc | `arc://extensions` | top right |

3. Turn on Developer mode, click **Load unpacked**, and choose `dist-edge/` for Edge or `dist/` for the others.
4. Pin the toolbar icon from the puzzle-piece (or cube, in Opera) menu.
5. Run the feature checklist below.
6. After every rebuild, click the reload icon on the Excerpt card and refresh any open YouTube tabs.

Extra settings to try:

- **Edge:** Settings → Privacy → Tracking prevention → **Strict**.
- **Opera:** turn on the built-in ad blocker.

### Brave with Shields on

Shields are on by default. Test with them on, because they can block requests.

1. On a YouTube video, click the lion icon and confirm Shields are **up**.
2. Run the feature checklist with "Trackers & ads blocking" set to **Standard**, then again with **Aggressive**.
3. Pay extra attention to:
   - **Bookmark button and markers.** Shields block YouTube ads, so the ad-handling code rarely runs. Make sure bookmarking works right after a video loads.
   - **Library player.** Brave changes how Referer headers are sent, and the embedded player depends on the extension setting one.
   - Also check with Fingerprinting blocking on, and with cross-site cookies blocked.
4. If something fails, turn Shields off for youtube.com and retest.
   - If it now works, Shields are the cause. Open DevTools on the YouTube tab or the library tab, go to Network, and look for requests marked `(blocked:other)`. Note which URL was blocked.

### Feature checklist (every browser)

- [ ] **YouTube page:** the Excerpt pill appears next to the player controls.
- [ ] **YouTube page:** saving a moment and a clip from the in-page form works.
- [ ] **YouTube page:** markers appear on the progress bar, the hover popup shows, and in-page delete works.
- [ ] **YouTube page:** moving to another video without a page reload (click a recommended video) shows the right bookmarks.
- [ ] **YouTube page:** after reloading the extension, refreshing the YouTube tab shows exactly one pill (no duplicates).
- [ ] **Popup:** opens at full size with no cut-off edges and no extra outer scrollbar. In Firefox, 600px is the maximum popup height.
- [ ] **Popup:** in Firefox, scrollbars are thin, not the thick default.
- [ ] **Popup:** creating a bookmark, search, tags and the history list work.
- [ ] **Popup:** changing a setting updates an open YouTube tab.
- [ ] **Library:** opens in a tab from the popup, and opening it again reuses that tab instead of opening a second one.
- [ ] **Library:** **the embedded player plays the video.** This is the highest-risk item outside Chrome. If you see "Video player configuration error" or error 153, the Referer rule isn't being applied in that browser.
- [ ] **Library:** seeking to a bookmark, the copy-link button, editing and deleting work.
- [ ] **Export:** downloads a JSON file.
- [ ] **Import (Chromium):** pick a file directly from the popup.
- [ ] **Import (Firefox):** clicking Import opens Excerpt in a tab. Click Import there, pick the file, and the bookmarks appear. This is needed because Firefox closes the popup when a file picker opens.

## Publishing checklist

### Every release

- [ ] Bump `version` in **both** `manifest.json` and `package.json`.
- [ ] `npm test` and `npm run lint:firefox` pass.
- [ ] `npm run package` writes three zips to `releases/`.
- [ ] Run the feature checklist in Chrome and Firefox at least.

### Chrome Web Store (also covers Brave, Vivaldi, Arc and Opera)

See [`CHROME_STORE_PUBLISHING.md`](../CHROME_STORE_PUBLISHING.md). Upload `releases/excerpt-chrome-<version>.zip`.

### Microsoft Edge Add-ons

- [ ] Register in Microsoft Partner Center for the Edge program. Registration is free.
- [ ] Upload `releases/excerpt-edge-<version>.zip`.
- [ ] Add the **Extension Store logo** (required, square, 300×300 recommended) and the small promotional tile (440×280). You can reuse the Chrome store art.
- [ ] Add screenshots. They're optional but recommended; reuse the 1280×800 Chrome screenshots.
- [ ] Write the description and choose a category (Productivity) and markets.
- [ ] Answer the privacy question: Excerpt collects no personal data. If you answer "Yes", you must give a privacy policy URL or certification fails.
- [ ] Don't mention "Chrome" in the name, description or screenshots. It's a common reason for failed certification.
- [ ] Write testing notes for the reviewer, e.g. "Open any YouTube video and click the Excerpt pill in the player controls."
- [ ] Allow up to about 7 business days for certification.

### Firefox (addons.mozilla.org)

- [ ] **Confirm the add-on ID** in `manifest.firefox.json` before the first upload, because it can't be changed afterwards (see "Firefox add-on ID" above).
- [ ] Create a free developer account at addons.mozilla.org/developers.
- [ ] Submit a new add-on, choose **On this site** (listed), and upload `releases/excerpt-firefox-<version>.zip`.
- [ ] Platforms: tick **Firefox desktop only**. Firefox for Android is untested, and it lacks the `windows` API the popup uses.
- [ ] **Source code question: answer "No"**, because the Firefox package is the original, unminified files.
  - Mozilla's rule: if any shipped code is minified, concatenated, bundled, transpiled or otherwise machine-generated, you must upload the original source with build instructions for every version.
  - The instructions go in a README with the OS, Node/npm versions and exact commands, plus the lockfile.
  - The reviewer must be able to build an identical package from that source. Source uploads are capped at 200 MB.
  - If you ever minify the Firefox build or add a bundler, this rule applies.
- [ ] **Data collection:** the manifest declares `data_collection_permissions: none`. Keep the listing's privacy answers consistent with that.
- [ ] Listing details:
  - Name, summary (250 characters max), description, category and screenshots.
  - Support email or website, and license (MIT).
  - Privacy policy (optional when nothing is collected).
- [ ] Notes for the reviewer: say how to try the extension, and that `innerHTML` values are escaped with `escapeHtml`.
- [ ] `web-ext lint` must show 0 errors, because AMO runs the same linter on upload.

## Safari (later, not built)

Safari web extensions ship inside a native macOS or iOS app.

1. **What you need:**
   - A Mac with the full Xcode app (not just the Command Line Tools).
   - A paid Apple Developer Program membership ($99/year) to distribute through the App Store. Local testing doesn't need it.
2. **Convert:** run `xcrun safari-web-extension-packager dist/`.
   - The tool used to be called `safari-web-extension-converter`. Apple also offers a web-based packager in App Store Connect.
   - It creates an Xcode project with a container app and the extension, and lists any manifest keys Safari doesn't support.
3. **Test locally:**
   - Run the app from Xcode, then turn on Excerpt in Safari → Settings → Extensions.
   - For unsigned builds, first turn on Settings → Advanced → "Show features for web developers", then Develop → "Allow Unsigned Extensions".
4. **Check in Safari:**
   - Whether the library player plays: it depends on the `declarativeNetRequest` Referer rule.
   - The per-site permission prompt for youtube.com.
   - That opening the library still works. If `runtime.getContexts` is missing, the popup now falls back to opening a new tab.
5. **Ship:** archive the app in Xcode and submit through App Store Connect with app metadata, screenshots and a privacy "nutrition label".

When you get to this step, the cleanest route is to add a `safari` target to `scripts/build.mjs`.
