# Test plan

Run on Android Chrome, iPhone Safari, Windows Chrome, Windows Edge and desktop Firefox.

## Automated smoke test (done for Phase 1 in headless Chromium, desktop 1400×860 and Pixel 7 emulation)
- [x] Home loads with no console errors, English and Arabic.
- [x] Open a JPEG as a project; canvas size equals the photo size.
- [x] Add Arabic + English mixed text, apply a preset.
- [x] Add a shape, change adjustments, apply a look.
- [x] Export PNG; output size 1080×1080 with 300 DPI metadata.
- [x] Drag a layer, undo restores position.
- [x] Crop 1:1 with "resize canvas" gives a 1200×1200 design.
- [x] Project appears in recent projects; reload while offline opens the app and the project.

## Manual checks per release
- Offline startup after install (airplane mode).
- Large photo (≥ 24 MP) import, adjust, export at 1× without resolution loss.
- Arabic shaping in every bundled Arabic font; mixed-direction lines; RTL interface mirroring.
- Pinch zoom, two-finger pan, two-finger rotate of a selected layer, long-press menu.
- Keyboard shortcuts (Ctrl+Z/Y/S/Shift+S/E/D, Delete, arrows, Space pan).
- Transparent PNG export; JPEG flattens on white.
- Backup all projects, clear site data, restore backup.
- iPhone: share sheet export, Home Screen install.
