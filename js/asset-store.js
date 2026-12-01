// In-memory registry of decoded image assets, backed by IndexedDB blobs.
import { db } from './storage-manager.js';
import { uid } from './utils.js';

/** id -> { id, blob, type, width, height, source (ImageBitmap | HTMLImageElement) } */
export const assets = new Map();

async function decode(blob) {
  const isSvg = blob.type === 'image/svg+xml';
  if (!isSvg && 'createImageBitmap' in self) {
    try {
      const bmp = await createImageBitmap(blob);
      return { source: bmp, width: bmp.width, height: bmp.height };
    } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    let w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) { w = 1024; h = 1024; }
    if (isSvg) {
      // Rasterise SVGs to a canvas so they draw consistently everywhere.
      const scale = Math.max(1, 2048 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return { source: c, width: c.width, height: c.height };
    }
    return { source: img, width: w, height: h };
  } finally {
    // Keep URL alive for <img> sources until decode finishes; images keep decoded data afterwards.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function addAssetFromBlob(blob, name = '') {
  const decoded = await decode(blob);
  const id = uid();
  const rec = { id, blob, type: blob.type, name, width: decoded.width, height: decoded.height, created: Date.now() };
  await db.put('assets', rec);
  assets.set(id, { ...rec, source: decoded.source });
  return assets.get(id);
}

export async function loadAsset(id) {
  if (assets.has(id)) return assets.get(id);
  const rec = await db.get('assets', id);
  if (!rec) return null;
  const decoded = await decode(rec.blob);
  assets.set(id, { ...rec, source: decoded.source, width: decoded.width, height: decoded.height });
  return assets.get(id);
}

export async function putAssetRecord(rec) {
  const existing = await db.get('assets', rec.id);
  if (!existing) await db.put('assets', rec);
}

export async function ensureDocAssets(doc) {
  const ids = [...new Set(doc.layers.flatMap((l) => [l.assetId, l.maskId]).filter(Boolean))];
  await Promise.all(ids.map((id) => loadAsset(id).catch(() => null)));
}

/** Release decoded images that the current document no longer needs. */
export function releaseUnused(keepIds) {
  for (const [id, a] of assets) {
    if (!keepIds.has(id)) {
      a.source?.close?.();
      assets.delete(id);
    }
  }
}

/** Register a canvas as a new asset right away; its PNG blob is stored in the background. */
export function addAssetFromCanvas(canvas, name = '', type = 'image/png', quality) {
  const id = uid();
  const rec = { id, blob: null, type, name, width: canvas.width, height: canvas.height, created: Date.now() };
  const entry = { ...rec, source: canvas };
  entry.ready = new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      try { rec.blob = blob; rec.type = blob.type; entry.blob = blob; await db.put('assets', rec); } catch (e) { console.error(e); }
      resolve();
    }, type, quality);
  });
  assets.set(id, entry);
  return entry;
}

/** Wait until background asset writes have finished (before saving a project). */
export async function flushAssetWrites() {
  await Promise.all([...assets.values()].map((a) => a.ready).filter(Boolean));
}
