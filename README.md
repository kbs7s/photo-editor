# Photo Studio Pro

An offline-first photo editor and graphic design studio that runs in the browser on Android, iPhone, iPad, Windows, macOS and Linux from one codebase. Built with plain HTML, CSS and JavaScript (ES modules), with no build step, no server and no external services.

**Live app:** https://kbs7s.github.io/photo-editor/

After the first visit the whole app (code, fonts, icons) is cached by a service worker, so it opens and works without internet. Install it from the browser menu ("Install app" / "Add to Home Screen").

## What works now (Phases 1–3)

- **Home dashboard**: open photos (or camera on phones), blank designs in common sizes, custom size, recent projects with thumbnails, rename / duplicate / delete / export project file, import project or backup.
- **Canvas engine**: layers (photo, text, shape), select, move, resize with corner and edge handles, rotate handle, snapping guides, pinch zoom, two-finger pan, two-finger rotate/scale of a layer, scroll-wheel zoom, space-drag pan, long-press and right-click menus.
- **Photo tools**: crop with aspect presets (free, original, 1:1, 4:5, 3:4, 2:3, 9:16, 16:9, 3:2, 4:3, 5:4), rotate 90°, flip, straighten, fit/fill canvas, canvas size with anchor, resize the whole design, rotate/flip the whole design.
- **Adjustments** (non-destructive, processed in a Web Worker): exposure, brightness, contrast, highlights, shadows, whites, blacks, gamma, temperature, tint, saturation, vibrance, hue, sharpen, clarity, blur, grain, vignette, fade, black & white, sepia. Hold-to-compare and reset per group.
- **Looks**: 12 adjustable looks with live thumbnails and an intensity slider.
- **Text studio**: Arabic, English and mixed RTL/LTR text with correct letter joining, 13 bundled fonts (Cairo, Tajawal, Changa, Amiri, Reem Kufi, Lalezar, Rakkas, Aref Ruqaa, Montserrat, Bebas Neue, Playfair Display, Pacifico, Lobster), custom font import (TTF/OTF/WOFF), size, bold, italic, underline, strikethrough, alignment, direction, letter and line spacing, solid / gradient / no fill, outline, shadow and glow, background box with rounded corners, 8 style presets (gold, silver, neon, fire…) and saved custom styles.
- **Shapes**: rectangle, rounded rectangle, ellipse, triangle, star, polygon, heart, arrow, line, with solid or gradient fill, outline, corner radius, points/sides and shadow.
- **Layers panel**: thumbnails, drag to reorder, show/hide, lock, rename, duplicate, delete, opacity, 17 blend modes, arrange and align.
- **Undo / redo** (80 steps), autosave to IndexedDB, session recovery after closing.
- **Export**: PNG, JPEG, WebP at 0.25×–4×, quality, transparent background, DPI metadata written into PNG/JPEG, share sheet on phones. The app never lowers resolution silently: if the device cannot create the requested size it tells you.
- **Interface**: Arabic (RTL) and English (LTR), dark and light theme, phone / tablet / desktop layouts, keyboard shortcuts, help screen.
- **Offline / PWA**: service worker with versioned cache, update notification, check for updates, clear cache, storage usage, full backup and restore.

### Added in Phase 2
- **Effects library** (non-destructive, stays editable): sketch, cartoon, oil paint, watercolour, pixelate, posterize, duotone, neon edges, glitch, halftone, emboss, colour splash, light leak, focus blur, invert. Each has an intensity slider and its own size / levels / colour controls.
- **Advanced text**: curved and circular text (Arabic letters stay joined), 3D extrusion with depth, colour and angle, a second outline, and two new presets (Retro 3D, Double outline).
- **Stickers**: 7 original vector sets (decor, badges, frames, arrows, bubbles, icons, occasions) recolourable with two colours, 48 emoji, recent stickers, and your own PNG / SVG / WebP stickers stored on the device.
- **Background studio**: solid, linear or radial gradient (with presets), 6 patterns (dots, stripes, grid, checker, diagonal, waves) or transparent. Photos get rounded corners, a border, "Replace photo" and "Set as background".
- **Eraser / restore**: paint over a photo to hide parts of it (for example its background) and bring them back; the original photo is never changed.
- **Drawing studio**: pencil, brush, marker, airbrush, straight line and eraser on drawing layers, with size, opacity, hardness, colour, eyedropper and pen pressure.
- **Collage maker**: 13 layouts for 2–9 photos plus a freestyle layout, 5 sizes, spacing, rounded corners and background colour. Each cell is a normal photo layer; cropping a cell keeps its frame.

### Added in Phase 3
- **Print studio**: passport, ID, visa, wallet and photo sizes laid out on A4, Letter, A5, A3 or photo paper, fit-to-page and photo grids, margins, gaps, cut lines, 150–600 DPI. Download a PDF (built in the browser, no libraries), print directly, or save the sheets as JPEG. Open it from the home screen with photos, or with Ctrl+P / "Print / PDF…" for the current design.
- **Templates**: 14 original templates (sale, quote, new product, Eid, Ramadan, birthday, wedding invitation, video thumbnail, grand opening, hiring, business card, A4 flyer, certificate, thank you) with Arabic or English text matching the interface language. Grey photo boxes are replaced with one tap.
- **Select area**: rectangle, ellipse and freehand lasso with soft edges, invert and select all; copy or cut to a new layer, delete the area, or keep only the area (through the photo's mask, so it stays reversible).
- **Retouch**: spot heal (fills from the surroundings), clone with a source point, and blur, sharpen, lighten and darken brushes. Each stroke can be undone.

## Project structure

```
index.html            app shell
manifest.json         PWA manifest
service-worker.js     offline cache (list generated by tools/build-sw.mjs)
css/                  main, canvas, desktop, mobile, print, fonts
js/
  app.js              bootstrap, toolbar, export / settings / help dialogs, shortcuts, PWA
  editor.js           open project, selection, history, editing commands, autosave
  canvas-engine.js    document renderer + interactive stage (zoom, pan, handles)
  touch-manager.js    pointer / touch / pen / wheel / gesture handling
  layer-manager.js    document model, layer factories, geometry
  text-engine.js      text layout and rendering, presets
  shape-engine.js     vector shapes
  filter-engine.js    adjustment pipeline (pure, worker-safe), looks
  effects-engine.js   artistic effects (pure, worker-safe)
  drawing-engine.js   brushes, eraser / restore mask
  stickers.js         sticker library and user stickers
  collage-engine.js   collage layouts
  selection-engine.js area selection and selection actions
  retouch.js          inpainting for spot heal
  print-studio.js     paper layouts, printing, sheets
  pdf-engine.js       minimal PDF writer
  templates.js        template recipes
  image-processor.js  worker scheduling and preview cache
  image-editor.js     crop, canvas size, resize, rotate/flip design
  export-engine.js    full-resolution render, encoding, DPI metadata, save/share
  project-manager.js  projects in IndexedDB, project files, backups
  storage-manager.js  IndexedDB wrapper
  asset-store.js      image blobs and decoded bitmaps
  fonts.js            bundled font loading, custom font import
  panels.js           property panels and layers list
  home.js             home dashboard
  ui-manager.js       modals, toasts, menus, bound controls
  i18n.js, i18n-studio.js, i18n-phase3.js, icons.js, state.js, history.js, utils.js
workers/image-worker.js
assets/fonts, assets/icons
tests/test-plan.md
```

## Development

No build step. Serve the folder with any static server, for example `python3 -m http.server`, and open http://localhost:8000.

After changing any file, regenerate the service-worker cache list so installed apps pick up the update:

```
node tools/build-sw.mjs
```

## Credits

Fonts are from Google Fonts via Fontsource, licensed under the SIL Open Font License.
