// Area selection on a photo layer: rectangle, ellipse or freehand lasso.
// The selection lives in document space; actions map it into the photo's own
// pixels, so rotated, flipped and cropped layers work too.
import { state, bus, selectedLayer } from './state.js';
import { stage, commit, select } from './editor.js';
import { assets, addAssetFromCanvas } from './asset-store.js';
import { docToLocal, localToDoc, layerIndex, addLayer } from './layer-manager.js';
import { deepClone, uid, storageGet, storageSet } from './utils.js';

export const selection = { mode: 'rect', feather: 0, inverted: false, ...storageGet('psp.selection', {}), pts: [], layerId: null, closed: false };
export const saveSelectionPrefs = () => storageSet('psp.selection', { mode: selection.mode, feather: selection.feather });

let drag = null;

const MAX = 4096;

export function hasSelection() {
  return selection.closed && selection.pts.length > 2 && state.doc?.layers.some((l) => l.id === selection.layerId);
}

function show() {
  stage.marquee = selection.pts.length ? { pts: selection.pts, closed: selection.closed } : null;
  stage.requestRender();
  bus.emit('selection');
}

export function clearSelection() {
  selection.pts = []; selection.closed = false; selection.inverted = false; selection.layerId = null;
  show();
}

function shapePoints(a, b, mode) {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  if (mode === 'ellipse') {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    return Array.from({ length: 72 }, (_, i) => { const t = (i / 72) * Math.PI * 2; return { x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry }; });
  }
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

export function beginSelect(d) {
  const l = selectedLayer();
  if (!l || l.type !== 'image' || l.locked) return false;
  selection.layerId = l.id;
  selection.inverted = false;
  selection.closed = false;
  drag = { start: d };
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
  drag = null;
  const xs = selection.pts.map((p) => p.x), ys = selection.pts.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * stage.view.zoom;
  if (selection.pts.length < 3 || size < 6) { clearSelection(); return; }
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
  const pts = selection.pts.map((p) => toSource(l, p));
  const feather = selection.feather * (l.crop.w / l.w) * k;
  if (feather > 0.3) x.filter = `blur(${feather.toFixed(1)}px)`;
  const draw = () => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x * k, p.y * k) : x.moveTo(p.x * k, p.y * k))); x.closePath(); x.fill(); };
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
  selection.inverted = !selection.inverted;
  show();
}

/** Selects the whole visible photo. */
export function selectAll() {
  const l = selectedLayer();
  if (!l || l.type !== 'image') return;
  selection.layerId = l.id;
  selection.inverted = false;
  selection.pts = [{ x: -l.w / 2, y: -l.h / 2 }, { x: l.w / 2, y: -l.h / 2 }, { x: l.w / 2, y: l.h / 2 }, { x: -l.w / 2, y: l.h / 2 }].map((p) => localToDoc(p, l));
  selection.closed = true;
  show();
}
