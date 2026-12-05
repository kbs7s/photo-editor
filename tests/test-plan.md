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

## Automated smoke test, Phase 2 (headless Chromium desktop + Pixel 7 Arabic)
- [x] Effects panel shows live thumbnails; Cartoon applies and stays editable.
- [x] Background gradient preset; eraser on the photo reveals it.
- [x] Built-in sticker, emoji and an imported PNG sticker are added as layers.
- [x] Curved text at 160° with 3D extrusion renders Arabic + English correctly.
- [x] Brush stroke creates a drawing layer; undo/redo works.
- [x] Collage "Magazine" layout with 3 photos creates a 2048×2048 project with 6 cells.
- [x] Cancel closes dialogs (fixed a Phase 1 bug where Cancel did nothing).
- [x] No console errors.

## Automated smoke test, Phase 3 (headless Chromium desktop + Pixel 7 Arabic)
- [x] All 14 template thumbnails render; opening a template creates an editable project.
- [x] Print studio: passport size on A4 gives 30 per page; generated PDF is valid (header, 1 page, %%EOF).
- [x] Rectangle selection → Cut to new layer → move the piece.
- [x] Spot heal stroke and clone stroke with a source point; undo.
- [x] Arabic phone layout for print studio and templates; no console errors.

## Automated smoke test, Phase 4 (headless Chromium desktop + Pixel 7 Arabic)
- [x] Magic wand selects the sky; Shift-tap adds the ground; Delete area; undo.
- [x] Select subject (model loads in the worker, about 2.4 s first run) makes a raster selection with an outline.
- [x] Remove background from the layer actions and from the home card sets a mask; the home card makes a transparent project.
- [x] After one online use the model is cached; offline reload still removes the background.
- [x] Phase 2 and 3 smoke tests still pass; no console errors.

## Manual checks per release
- Offline startup after install (airplane mode).
- Large photo (≥ 24 MP) import, adjust, export at 1× without resolution loss.
- Arabic shaping in every bundled Arabic font; mixed-direction lines; RTL interface mirroring.
- Pinch zoom, two-finger pan, two-finger rotate of a selected layer, long-press menu.
- Keyboard shortcuts (Ctrl+Z/Y/S/Shift+S/E/D, Delete, arrows, Space pan).
- Transparent PNG export; JPEG flattens on white.
- Backup all projects, clear site data, restore backup.
- iPhone: share sheet export, Home Screen install.
- Drawing with finger and with a stylus (pressure) on a tablet; two fingers cancel the stroke and zoom.
- Eraser on a 24 MP photo stays responsive; Restore brings parts back; undo after each stroke.
- Sticker recolour; user sticker import of SVG with transparency.
- Print a passport sheet at 100% scale and measure one photo (35×45 mm); open the PDF in Acrobat, Chrome and iOS Files.
- Print dialog on Android and iPhone (paper size follows the studio's choice).
- Heal a blemish on a real portrait at 24 MP; clone across a rotated, flipped photo layer.
- Gradient and pattern backgrounds export as opaque PNG/JPEG; transparent background exports with alpha.
- Remove background on real portraits (hair), pets and products; Follow edges on and off; 24 MP photo.
- First use on a slow mobile connection shows the download message; airplane mode before the first use shows the offline message.
- Magic wand with high and low tolerance on a JPEG photo; add and subtract with rectangle and lasso.
