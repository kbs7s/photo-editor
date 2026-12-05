// Area selection on a photo layer: rectangle, ellipse or freehand lasso.
// The selection lives in document space; actions map it into the photo's own
// pixels, so rotated, flipped and cropped layers work too.
import { state, bus, selectedLayer } from './state.js';
import { stage, commit, select } from './editor.js';
import { assets, addAssetFromCanvas } from './asset-store.js';
import { docToLocal, localToDoc, layerIndex, addLayer } from './layer-manager.js';
import { deepClone, uid, storageGet, storageSet } from './utils.js';

export const selection = {
  mode: 'rect', feather: 0, inverted: false, op: 'new', tolerance: 32, contiguous: true,
  ...storageGet('psp.selection', {}),
  pts: [], layerId: null, closed: false,
  raster: null, // canvas (white = selected) covering the whole source image, for wand / subject / combined selections
};
export const saveSelectionPrefs = () => storageSet('psp.selection', {
  mode: selection.mode, feather: selection.feather, op: selection.op, tolerance: selection.tolerance, contiguous: selection.contiguous,
});

let drag = null;

const MAX = 4096;

export function hasSelection() {
  return selection.closed && (selection.raster || selection.pts.length > 2) && state.doc?.layers.some((l) => l.id === selection.layerId);
}

/** Blue overlay of a raster selection with a contrasting outline, in source-image space. */
function tintFor(raster) {
  const W = raster.width, H = raster.height;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const c = mk(), x = c.getContext('2d');
  x.fillStyle = 'rgba(40,140,255,0.4)';
  x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = selection.inverted ? 'destination-out' : 'destination-in';
  x.drawImage(raster, 0, 0);
  // outline = area minus the area shrunk by o pixels
  const o = Math.max(1, Math.round(Math.max(W, H) / 500));
  const er = mk(), ex = er.getContext('2d');
  ex.drawImage(raster, 0, 0);
  ex.globalCompositeOperation = 'destination-in';
  for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o]]) ex.drawImage(raster, dx, dy);
  const edge = mk(), gx = edge.getContext('2d');
  gx.drawImage(raster, 0, 0);
  gx.globalCompositeOperation = 'destination-out';
  gx.drawImage(er, 0, 0);
  gx.globalCompositeOperation = 'source-in';
  gx.fillStyle = '#ffffff';
  gx.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 0.9;
  x.drawImage(edge, 0, 0);
  return c;
}

function show() {
  if (selection.raster && selection.closed) {
    const l = state.doc?.layers.find((x) => x.id === selection.layerId);
    stage.marquee = l ? { raster: tintFor(selection.raster), layer: l, asset: assets.get(l.assetId) } : null;
  } else stage.marquee = selection.pts.length ? { pts: selection.pts, closed: selection.closed } : null;
  stage.requestRender();
  bus.emit('selection');
}

export function clearSelection() {
  selection.pts = []; selection.closed = false; selection.inverted = false; selection.layerId = null; selection.raster = null;
  show();
}

/** Current selection as a raster (white = selected) at the asset's mask scale, without feather. */
function rasterize(l, a) {
  const { k, w, h } = maskSize(a);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  if (selection.raster) x.drawImage(selection.raster, 0, 0, w, h);
  else if (selection.pts.length > 2) {
    const pts = selection.pts.map((p) => toSource(l, p));
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x * k, p.y * k) : x.moveTo(p.x * k, p.y * k))); x.closePath(); x.fill();
  }
  if (selection.inverted) {
    x.globalCompositeOperation = 'xor';
    x.fillRect(0, 0, w, h);
  }
  return c;
}

/** Combines a new raster area with the existing selection according to op. */
function combine(l, a, area, op) {
  const prev = selection.closed && selection.layerId === l.id && (selection.raster || selection.pts.length > 2) ? rasterize(l, a) : null;
  let out = area;
  if (prev && op !== 'new') {
    out = prev;
    const x = out.getContext('2d');
    x.globalCompositeOperation = op === 'subtract' ? 'destination-out' : 'source-over';
    x.drawImage(area, 0, 0, out.width, out.height);
  } else if (op === 'subtract') return;
  selection.raster = out;
  selection.pts = [];
  selection.inverted = false;
  selection.layerId = l.id;
  selection.closed = true;
  show();
}

/** Sets the selection from a raster mask (any size, covering the whole source image). */
export function setRasterSelection(l, raster, op = 'new') {
  const a = assets.get(l.assetId);
  if (!a) return;
  const { w, h } = maskSize(a);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(raster, 0, 0, w, h);
  combine(l, a, c, op);
}

// ---- magic wand ----
const wandCache = { key: '', data: null, w: 0, h: 0 };
const WAND_MAX = 2048;

function wandPixels(a) {
  const k = Math.min(1, WAND_MAX / Math.max(a.width, a.height));
  const w = Math.max(1, Math.round(a.width * k)), h = Math.max(1, Math.round(a.height * k));
  const key = `${a.id}|${w}`;
  if (wandCache.key !== key) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(a.source, 0, 0, w, h);
    Object.assign(wandCache, { key, data: x.getImageData(0, 0, w, h).data, w, h });
  }
  return { ...wandCache, k };
}

/** Flood fill from (sx, sy) in source pixels; returns a canvas with the matching area in white. */
export function wandArea(a, sx, sy, tolerance, contiguous) {
  const { data, w, h, k } = wandPixels(a);
  const x0 = Math.min(w - 1, Math.max(0, Math.round(sx * k))), y0 = Math.min(h - 1, Math.max(0, Math.round(sy * k)));
  const i0 = (y0 * w + x0) * 4;
  const r0 = data[i0], g0 = data[i0 + 1], b0 = data[i0 + 2], a0 = data[i0 + 3];
  // per-channel limit; the curve gives finer control at low values (32 -> ~46 levels)
  const lim = 255 * Math.pow(tolerance / 100, 1.5);
  const match = (p) => {
    const i = p * 4;
    return Math.abs(data[i] - r0) <= lim && Math.abs(data[i + 1] - g0) <= lim && Math.abs(data[i + 2] - b0) <= lim && Math.abs(data[i + 3] - a0) <= lim;
  };
  const sel = new Uint8Array(w * h);
  if (contiguous) {
    const stack = new Int32Array(w * h);
    let sp = 0;
    stack[sp++] = y0 * w + x0;
    sel[y0 * w + x0] = 1;
    while (sp) {
      const p = stack[--sp];
      const px = p % w, py = (p / w) | 0;
      if (px > 0 && !sel[p - 1] && match(p - 1)) { sel[p - 1] = 1; stack[sp++] = p - 1; }
      if (px < w - 1 && !sel[p + 1] && match(p + 1)) { sel[p + 1] = 1; stack[sp++] = p + 1; }
      if (py > 0 && !sel[p - w] && match(p - w)) { sel[p - w] = 1; stack[sp++] = p - w; }
      if (py < h - 1 && !sel[p + w] && match(p + w)) { sel[p + w] = 1; stack[sp++] = p + w; }
    }
  } else {
    for (let p = 0; p < w * h; p++) if (match(p)) sel[p] = 1;
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  for (let p = 0; p < w * h; p++) if (sel[p]) { const i = p * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}

function wandAt(l, d, op) {
  const a = assets.get(l.assetId);
  if (!a?.source) return false;
  const s = toSource(l, d);
  if (s.x < 0 || s.y < 0 || s.x >= a.width || s.y >= a.height) return false;
  setRasterSelection(l, wandArea(a, s.x, s.y, selection.tolerance, selection.contiguous), op);
  return true;
}

function shapePoints(a, b, mode) {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  if (mode === 'ellipse') {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    return Array.from({ length: 72 }, (_, i) => { const t = (i / 72) * Math.PI * 2; return { x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry }; });
  }
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

const opFrom = (e) => (e?.shiftKey ? 'add' : e?.altKey ? 'subtract' : selection.op);

export function beginSelect(d, e) {
  const l = selectedLayer();
  if (!l || l.type !== 'image' || l.locked) return false;
  const op = opFrom(e);
  if (selection.mode === 'wand') { wandAt(l, d, op); return 'handled'; }
  // keep the previous selection so the new shape can be added or subtracted
  if (op !== 'new' && hasSelection() && selection.layerId === l.id) {
    const a = assets.get(l.assetId);
    drag = { start: d, op, base: rasterize(l, a) };
    selection.raster = null; selection.inverted = false; selection.closed = false;
    selection.pts = selection.mode === 'lasso' ? [d] : shapePoints(d, d, selection.mode);
    stage.marquee = { pts: selection.pts, closed: false, under: tintFor(drag.base), layer: l, asset: a };
    show();
    return true;
  }
  selection.raster = null;
  selection.layerId = l.id;
  selection.inverted = false;
  selection.closed = false;
  drag = { start: d, op: 'new' };
  selection.pts = selection.mode === 'lasso' ? [d] : shapePoints(d, d, selection.mode);
  show();
  return true;
}

export function moveSelect(d) {
  if (!drag) return;
  if (selection.mode === 'lasso') {
    const last = selection.pts[selection.pts.length - 1];
    if (Math.hypot(d.x - last.x, d.y - last.y) * stage.view.zoom > 3) selection.pts.push(d);
  } else selection.pts = shapePoints(drag.start, d, selection.mode);
  show();
}

export function endSelect() {
  if (!drag) return;
  const dr = drag;
  drag = null;
  const xs = selection.pts.map((p) => p.x), ys = selection.pts.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * stage.view.zoom;
  const tiny = selection.pts.length < 3 || size < 6;
  if (dr.base) {
    // add to / subtract from the previous selection
    const l = state.doc.layers.find((x) => x.id === selection.layerId);
    const a = l && assets.get(l.assetId);
    const shapePts = selection.pts;
    selection.raster = dr.base; selection.pts = []; selection.closed = true;
    if (!tiny && l && a) {
      const { k } = maskSize(a);
      const x = dr.base.getContext('2d');
      x.globalCompositeOperation = dr.op === 'subtract' ? 'destination-out' : 'source-over';
      x.fillStyle = '#fff';
      const pts = shapePts.map((p) => toSource(l, p));
      x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x * k, p.y * k) : x.moveTo(p.x * k, p.y * k))); x.closePath(); x.fill();
      x.globalCompositeOperation = 'source-over';
    }
    show();
    return;
  }
  if (tiny) { clearSelection(); return; }
  selection.closed = true;
  show();
}

export function cancelSelect() { drag = null; clearSelection(); }

/** Document point -> pixel in the layer's source image (full resolution). */
export function toSource(l, d) {
  const p = docToLocal(d, l);
  let lx = p.x, ly = p.y;
  if (l.flipX) lx = -lx;
  if (l.flipY) ly = -ly;
  return { x: l.crop.x + ((lx + l.w / 2) / l.w) * l.crop.w, y: l.crop.y + ((ly + l.h / 2) / l.h) * l.crop.h };
}

/** Pixel in the layer's source image -> document point. */
export function fromSource(l, s) {
  let lx = ((s.x - l.crop.x) / l.crop.w) * l.w - l.w / 2;
  let ly = ((s.y - l.crop.y) / l.crop.h) * l.h - l.h / 2;
  if (l.flipX) lx = -lx;
  if (l.flipY) ly = -ly;
  return localToDoc({ x: lx, y: ly }, l);
}

/** Canvas (w×h, scale k of the source) with the selection painted white, feathered. */
function selectionMask(l, a, w, h, k) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const pts = selection.raster ? rasterBounds(selection.raster, 1 / (selection.raster.width / a.width)) : selection.pts.map((p) => toSource(l, p));
  const feather = selection.feather * (l.crop.w / l.w) * k;
  if (feather > 0.3) x.filter = `blur(${feather.toFixed(1)}px)`;
  const draw = selection.raster
    ? () => x.drawImage(selection.raster, 0, 0, w, h)
    : () => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x * k, p.y * k) : x.moveTo(p.x * k, p.y * k))); x.closePath(); x.fill(); };
  x.fillStyle = '#fff';
  if (selection.inverted) {
    x.fillRect(-w, -h, w * 3, h * 3);
    x.globalCompositeOperation = 'destination-out';
    draw();
  } else draw();
  x.filter = 'none';
  x.globalCompositeOperation = 'source-over';
  return { c, pts };
}

/** Corners of the bounding box of the white area of a raster, in source pixels (scale f). */
function rasterBounds(r, f) {
  const x = r.getContext('2d', { willReadFrequently: true });
  const d = x.getImageData(0, 0, r.width, r.height).data;
  let x0 = r.width, y0 = r.height, x1 = -1, y1 = -1;
  for (let y = 0; y < r.height; y++) for (let xx = 0; xx < r.width; xx++) {
    if (d[(y * r.width + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  return [{ x: x0 * f, y: y0 * f }, { x: (x1 + 1) * f, y: y0 * f }, { x: (x1 + 1) * f, y: (y1 + 1) * f }, { x: x0 * f, y: (y1 + 1) * f }];
}

function maskSize(a) {
  const k = Math.min(1, MAX / Math.max(a.width, a.height));
  return { k, w: Math.max(1, Math.round(a.width * k)), h: Math.max(1, Math.round(a.height * k)) };
}

function currentMask(l, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const old = l.maskId && assets.get(l.maskId)?.source;
  if (old) x.drawImage(old, 0, 0, w, h);
  else { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
  return c;
}

function layerAndAsset() {
  const l = state.doc?.layers.find((x) => x.id === selection.layerId);
  const a = l && assets.get(l.assetId);
  return l && a ? { l, a } : null;
}

/** Hide (erase) or keep only the selected area, through the layer's mask. */
export function maskSelection(keepOnly = false) {
  const la = layerAndAsset(); if (!la || !hasSelection()) return false;
  const { l, a } = la;
  const { k, w, h } = maskSize(a);
  const m = currentMask(l, w, h);
  const x = m.getContext('2d');
  x.globalCompositeOperation = keepOnly ? 'destination-in' : 'destination-out';
  x.drawImage(selectionMask(l, a, w, h, k).c, 0, 0);
  l.maskId = addAssetFromCanvas(m, 'mask').id;
  commit();
  return true;
}

/** Copies (or cuts) the selected pixels into a new layer placed exactly on top. */
export function selectionToLayer(cut = false) {
  const la = layerAndAsset(); if (!la || !hasSelection()) return null;
  const { l, a } = la;
  const { k, w, h } = maskSize(a);
  const { c: sm, pts } = selectionMask(l, a, w, h, k);
  // bounding box in source pixels, limited to what the layer shows
  let bx0 = l.crop.x, by0 = l.crop.y, bx1 = l.crop.x + l.crop.w, by1 = l.crop.y + l.crop.h;
  if (!selection.inverted) {
    const pad = selection.feather * (l.crop.w / l.w) * 2;
    bx0 = Math.max(bx0, Math.min(...pts.map((p) => p.x)) - pad); bx1 = Math.min(bx1, Math.max(...pts.map((p) => p.x)) + pad);
    by0 = Math.max(by0, Math.min(...pts.map((p) => p.y)) - pad); by1 = Math.min(by1, Math.max(...pts.map((p) => p.y)) + pad);
  }
  if (bx1 - bx0 < 1 || by1 - by0 < 1) return null;
  const cw = Math.max(1, Math.round((bx1 - bx0) * k)), ch = Math.max(1, Math.round((by1 - by0) * k));
  const out = document.createElement('canvas');
  out.width = cw; out.height = ch;
  const o = out.getContext('2d');
  o.imageSmoothingQuality = 'high';
  o.drawImage(a.source, bx0, by0, bx1 - bx0, by1 - by0, 0, 0, cw, ch);
  o.globalCompositeOperation = 'destination-in';
  const old = l.maskId && assets.get(l.maskId)?.source;
  if (old) { const mk = old.width / a.width; o.drawImage(old, bx0 * mk, by0 * mk, (bx1 - bx0) * mk, (by1 - by0) * mk, 0, 0, cw, ch); }
  o.drawImage(sm, bx0 * k, by0 * k, (bx1 - bx0) * k, (by1 - by0) * k, 0, 0, cw, ch);

  const asset = addAssetFromCanvas(out, 'selection');
  const n = deepClone(l);
  n.id = uid();
  n.name = '';
  n.assetId = asset.id;
  n.maskId = null;
  n.radius = 0;
  n.border = { width: 0, color: '#ffffff' };
  delete n.cell; delete n.placeholder;
  n.crop = { x: 0, y: 0, w: cw, h: ch };
  n.w = (bx1 - bx0) * (l.w / l.crop.w);
  n.h = (by1 - by0) * (l.h / l.crop.h);
  const c = fromSource(l, { x: (bx0 + bx1) / 2, y: (by0 + by1) / 2 });
  n.x = c.x; n.y = c.y;
  if (cut) {
    const m = currentMask(l, w, h);
    const x = m.getContext('2d');
    x.globalCompositeOperation = 'destination-out';
    x.drawImage(sm, 0, 0);
    l.maskId = addAssetFromCanvas(m, 'mask').id;
  }
  addLayer(state.doc, n, layerIndex(state.doc, l.id) + 1);
  clearSelection();
  select(n.id);
  commit();
  return n;
}

export function invertSelection() {
  if (!hasSelection()) return;
  if (selection.raster) {
    const x = selection.raster.getContext('2d');
    x.globalCompositeOperation = 'xor';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, selection.raster.width, selection.raster.height);
    x.globalCompositeOperation = 'source-over';
    show();
    return;
  }
  selection.inverted = !selection.inverted;
  show();
}

/** Selects the whole visible photo. */
export function selectAll() {
  const l = selectedLayer();
  if (!l || l.type !== 'image') return;
  selection.layerId = l.id;
  selection.inverted = false;
  selection.raster = null;
  selection.pts = [{ x: -l.w / 2, y: -l.h / 2 }, { x: l.w / 2, y: -l.h / 2 }, { x: l.w / 2, y: l.h / 2 }, { x: -l.w / 2, y: l.h / 2 }].map((p) => localToDoc(p, l));
  selection.closed = true;
  show();
}
