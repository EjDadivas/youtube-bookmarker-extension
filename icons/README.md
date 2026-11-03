# Extension Icons

This directory contains the icons for the YouTube Bookmarker Chrome extension.

## Required Icon Sizes

The extension requires the following icon sizes:
- `icon16.png` - 16x16 pixels (extension icon in toolbar)
- `icon48.png` - 48x48 pixels (extension management page)
- `icon128.png` - 128x128 pixels (Chrome Web Store)

## Icon Design

The icon features:
- Red circular background (YouTube brand color)
- White play button triangle
- Gold bookmark ribbon with red dot
- Clean, recognizable design

## Generating Icons

To generate the PNG icons from the SVG:

### Option 1: Using ImageMagick (Command Line)
```bash
# Install ImageMagick if not already installed
# macOS: brew install imagemagick
# Ubuntu: sudo apt-get install imagemagick

# Generate icons from SVG
convert icon.svg -resize 16x16 icon16.png
convert icon.svg -resize 48x48 icon48.png
convert icon.svg -resize 128x128 icon128.png
```

### Option 2: Using Online Tools
1. Go to an SVG to PNG converter online (e.g., cloudconvert.com, convertio.co)
2. Upload `icon.svg`
3. Convert to PNG with the required sizes
4. Save as `icon16.png`, `icon48.png`, and `icon128.png`

### Option 3: Using Graphics Software
1. Open `icon.svg` in software like Adobe Illustrator, Inkscape, or Sketch
2. Export as PNG at the required sizes
3. Save with the appropriate filenames

## Alternative: Simple Colored Squares

If you can't generate the icons immediately, you can create simple placeholder icons:

```bash
# Create simple red squares (temporary placeholders)
convert -size 16x16 xc:#FF0000 icon16.png
convert -size 48x48 xc:#FF0000 icon48.png
convert -size 128x128 xc:#FF0000 icon128.png
```

**Important:** Replace these placeholders with the proper icons before submitting to the Chrome Web Store.
