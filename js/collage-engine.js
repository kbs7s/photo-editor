// Collage maker: layouts made of cells in unit coordinates (x, y, w, h).
// A collage is an ordinary project: each cell becomes a photo layer whose crop
// covers the cell, with spacing, rounded corners and a background.
import { newProject, saveProject } from './project-manager.js';
import { addAssetFromBlob } from './asset-store.js';
import { createImageLayer, addLayer, coverCrop } from './layer-manager.js';

const g = (cols, rows) => {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return out;
};

export const LAYOUTS = [
  { id: '2h', n: 2, cells: g(2, 1) },
  { id: '2v', n: 2, cells: g(1, 2) },
  { id: '3a', n: 3, cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: '3b', n: 3, cells: [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: '3c', n: 3, cells: g(3, 1) },
  { id: '4a', n: 4, cells: g(2, 2) },
  { id: '4b', n: 4, cells: [[0, 0, 1, 0.6], [0, 0.6, 1 / 3, 0.4], [1 / 3, 0.6, 1 / 3, 0.4], [2 / 3, 0.6, 1 / 3, 0.4]] },
  { id: '4c', n: 4, cells: [[0, 0, 0.6, 1], [0.6, 0, 0.4, 1 / 3], [0.6, 1 / 3, 0.4, 1 / 3], [0.6, 2 / 3, 0.4, 1 / 3]] },
  { id: '5a', n: 5, cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]] },
  { id: '6a', n: 6, cells: g(2, 3) },
  { id: '6b', n: 6, cells: g(3, 2) },
  { id: 'mag', n: 6, cells: [[0, 0, 2 / 3, 2 / 3], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [0, 2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]] },
  { id: '9a', n: 9, cells: g(3, 3) },
  { id: 'free', n: 0, cells: [] },
];

export const COLLAGE_SIZES = [
  { id: 'square', w: 2048, h: 2048 }, { id: 'portrait', w: 1620, h: 2025 }, { id: 'story', w: 1080, h: 1920 },
  { id: 'landscape', w: 1920, h: 1080 }, { id: 'photo4x6', w: 1200, h: 1800 },
];

/** Pixel rectangles for each cell, with outer margin and inner gaps equal to `spacing`. */
export function cellRects(layout, W, H, spacing) {
  return layout.cells.map(([x, y, w, h]) => {
    const x0 = x * W, y0 = y * H, x1 = (x + w) * W, y1 = (y + h) * H;
    const l = x0 + (x < 1e-6 ? spacing : spacing / 2);
    const t = y0 + (y < 1e-6 ? spacing : spacing / 2);
    const r = x1 - (x + w > 1 - 1e-6 ? spacing : spacing / 2);
    const b = y1 - (y + h > 1 - 1e-6 ? spacing : spacing / 2);
    return { x: l, y: t, w: Math.max(4, r - l), h: Math.max(4, b - t) };
  });
}

export async function createCollage({ layout, files, size, spacing, radius, background, name }) {
  const p = newProject(name, size.w, size.h, background);
  const assets = [];
  for (const f of files) {
    try { assets.push(await addAssetFromBlob(f, f.name.replace(/\.[^.]+$/, ''))); } catch (e) { console.error(e); }
  }
  if (!assets.length) throw new Error('no-images');
  if (layout.id === 'free') {
    // Scattered polaroid-style photos.
    assets.forEach((a, i) => {
      const l = createImageLayer(a, p.doc);
      const s = Math.min((size.w * 0.45) / a.width, (size.h * 0.45) / a.height);
      l.w = a.width * s; l.h = a.height * s;
      const cols = Math.ceil(Math.sqrt(assets.length));
      const cx = ((i % cols) + 0.5) / cols, cy = (Math.floor(i / cols) + 0.5) / Math.ceil(assets.length / cols);
      l.x = size.w * cx; l.y = size.h * cy;
      l.rotation = ((i * 37) % 17) - 8;
      l.border = { width: Math.round(Math.min(l.w, l.h) * 0.04), color: '#ffffff' };
      l.radius = radius;
      addLayer(p.doc, l);
    });
  } else {
    cellRects(layout, size.w, size.h, spacing).forEach((r, i) => {
      const a = assets[i % assets.length];
      const l = createImageLayer(a, p.doc, { fit: false });
      l.w = r.w; l.h = r.h; l.x = r.x + r.w / 2; l.y = r.y + r.h / 2;
      l.crop = coverCrop(a, r.w, r.h);
      l.radius = radius;
      l.cell = true;
      addLayer(p.doc, l);
    });
  }
  await saveProject(p);
  return p;
}
