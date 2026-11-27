// Export: full-resolution rendering, encoding, DPI metadata and saving.
import { renderDoc } from './canvas-engine.js';
import { assets } from './asset-store.js';
import { processForExport } from './image-processor.js';
import { isNeutral } from './filter-engine.js';
import { canvasToBlob, canvasSizeSupported, sanitizeFileName } from './utils.js';

export const FORMATS = {
  png: { mime: 'image/png', ext: 'png', lossy: false, alpha: true },
  jpeg: { mime: 'image/jpeg', ext: 'jpg', lossy: true, alpha: false },
  webp: { mime: 'image/webp', ext: 'webp', lossy: true, alpha: true },
};

export class ExportTooLargeError extends Error {}

/** Renders the document at `scale` and returns a canvas. Never downsizes silently. */
export async function renderForExport(doc, { scale = 1, transparent = false, flatten = '#ffffff' } = {}) {
  const W = Math.max(1, Math.round(doc.width * scale));
  const H = Math.max(1, Math.round(doc.height * scale));
  if (!canvasSizeSupported(W, H)) throw new ExportTooLargeError(`${W}×${H}`);

  try { await document.fonts.ready; } catch { /* ignore */ }

  const processed = new Map();
  for (const l of doc.layers) {
    if (l.type !== 'image' || !l.visible) continue;
    const a = assets.get(l.assetId);
    if (!a) continue;
    if (isNeutral(l.adjustments)) continue;
    const needed = Math.max((l.w * scale) / l.crop.w, (l.h * scale) / l.crop.h);
    processed.set(l.id, await processForExport(l, a, needed));
  }

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (flatten && (transparent || doc.background.type !== 'color')) {
    ctx.fillStyle = flatten;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.scale(W / doc.width, H / doc.height);
  renderDoc(ctx, doc, { transparent, processed });
  return c;
}

export async function exportImage(doc, { format = 'png', quality = 0.92, scale = 1, transparent = false, dpi = 0 } = {}) {
  const f = FORMATS[format] || FORMATS.png;
  const canvas = await renderForExport(doc, { scale, transparent, flatten: f.alpha ? null : '#ffffff' });
  let blob = await canvasToBlob(canvas, f.mime, f.lossy ? quality : undefined);
  canvas.width = canvas.height = 0; // free memory early
  if (format === 'webp' && blob.type !== 'image/webp') throw new Error('webp-unsupported');
  if (dpi > 0) {
    try {
      if (blob.type === 'image/png') blob = await setPngDpi(blob, dpi);
      else if (blob.type === 'image/jpeg') blob = await setJpegDpi(blob, dpi);
    } catch (e) { console.warn('DPI metadata skipped', e); }
  }
  return blob;
}

// ---- DPI metadata ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function setPngDpi(blob, dpi) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Remove an existing pHYs chunk if present, then insert after IHDR.
  const parts = [buf.subarray(0, 33)];
  let off = 33;
  while (off < buf.length) {
    const len = new DataView(buf.buffer, off, 4).getUint32(0);
    const type = String.fromCharCode(...buf.subarray(off + 4, off + 8));
    const end = off + 12 + len;
    if (type !== 'pHYs') parts.push(buf.subarray(off, end));
    off = end;
  }
  parts.splice(1, 0, chunk);
  return new Blob(parts, { type: 'image/png' });
}

export async function setJpegDpi(blob, dpi) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  // FFD8 FFE0 len 'JFIF\0' ver(2) units(1) xd(2) yd(2)
  if (buf[2] === 0xff && buf[3] === 0xe0 && String.fromCharCode(...buf.subarray(6, 10)) === 'JFIF') {
    buf[13] = 1;
    buf[14] = dpi >> 8; buf[15] = dpi & 255;
    buf[16] = dpi >> 8; buf[17] = dpi & 255;
  }
  return new Blob([buf], { type: 'image/jpeg' });
}

// ---- Saving ----

export function fileNameFor(name, format) {
  return `${sanitizeFileName(name)}.${(FORMATS[format] || FORMATS.png).ext}`;
}

/** Saves a blob. Uses the File System Access API on desktop when available. Returns false if cancelled. */
export async function saveBlob(blob, filename) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (window.showSaveFilePicker && !coarse) {
    try {
      const ext = filename.split('.').pop();
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: ext.toUpperCase(), accept: { [blob.type || 'application/octet-stream']: ['.' + ext] } }],
      });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
      // fall through to download
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}

export function canShareFiles(blob, filename) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    return !!navigator.canShare?.({ files: [file] });
  } catch { return false; }
}

export async function shareBlob(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  await navigator.share({ files: [file], title });
}
