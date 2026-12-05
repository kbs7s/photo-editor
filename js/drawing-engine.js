// Painting: brushes on drawing layers, and the eraser/restore brush that edits
// an image layer's mask. Strokes are previewed live through rasterOverrides and
// committed as new image assets so undo/redo keeps working.
import { state, bus, selectedLayer } from './state.js';
import { stage, select, commit, live } from './editor.js';
import { assets, addAssetFromCanvas } from './asset-store.js';
import { rasterOverrides } from './canvas-engine.js';
import { createDrawingLayer, addLayer } from './layer-manager.js';
import { storageGet, storageSet, uid } from './utils.js';
import { hexToRgba } from './text-engine.js';
import { beginSelect, moveSelect, endSelect, cancelSelect, toSource } from './selection-engine.js';
import { inpaint } from './retouch.js';

export const BRUSH_TYPES = ['pencil', 'brush', 'marker', 'airbrush', 'line', 'eraser'];

export const brush = {
  type: 'brush', size: 24, opacity: 100, hardness: 70, color: '#ff6b4a', pressure: true,
  maskMode: 'erase', maskSize: 60, maskHardness: 50,
  retouchMode: 'heal', retouchSize: 40, retouchStrength: 60,
  ...storageGet('psp.brush', {}),
  cloneSrc: null, // { layerId, x, y } in source pixels; not remembered between sessions
};
export const RETOUCH_MODES = ['heal', 'clone', 'blur', 'sharpen', 'lighten', 'darken'];
export function saveBrush() { const { cloneSrc, ...rest } = brush; storageSet('psp.brush', rest); bus.emit('brush'); }

let session = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function copyCanvas(src, w = src.width, h = src.height) {
  const c = makeCanvas(w, h);
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  return c;
}


function stamp(ctx, x, y, size, hardness, color, alpha = 1) {
  const r = Math.max(0.5, size / 2);
  ctx.globalAlpha = alpha;
  if (hardness >= 0.98) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexToRgba(color, 1));
    g.addColorStop(Math.max(0, Math.min(0.99, hardness)), hexToRgba(color, 1));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function ensureDrawingLayer() {
  const l = selectedLayer();
  if (l && l.type === 'image' && l.kind === 'drawing' && !l.locked && l.visible) return l;
  const W = state.doc.width, H = state.doc.height;
  const k = Math.min(1, 4096 / Math.max(W, H));
  const c = makeCanvas(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)));
  const asset = addAssetFromCanvas(c, 'drawing');
  const layer = createDrawingLayer(asset, state.doc);
  addLayer(state.doc, layer);
  select(layer.id);
  return layer;
}

export function beginStroke(d, e) {
  if (state.tool === 'marquee') { const r = beginSelect(d, e); if (r !== true) return r; session = { kind: 'select' }; return true; }
  if (state.tool === 'retouch') return beginRetouch(d, e);
  if (state.tool === 'erase') {
    const l = selectedLayer();
    if (!l || l.type !== 'image' || l.locked) return false;
    const a = assets.get(l.assetId);
    if (!a) return false;
    const k = Math.min(1, 4096 / Math.max(a.width, a.height));
    const mw = Math.max(1, Math.round(a.width * k)), mh = Math.max(1, Math.round(a.height * k));
    const old = l.maskId && assets.get(l.maskId)?.source;
    const mask = old ? copyCanvas(old, mw, mh) : makeCanvas(mw, mh);
    if (!old) { const x = mask.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, mw, mh); }
    session = { kind: 'mask', layer: l, mask, ctx: mask.getContext('2d'), scale: mw / a.width, last: null };
    rasterOverrides.set(l.id, { mask });
  } else {
    const l = ensureDrawingLayer();
    const a = assets.get(l.assetId);
    if (!a) return false;
    const base = copyCanvas(a.source);
    const stroke = makeCanvas(base.width, base.height);
    session = {
      kind: 'draw', layer: l, base, stroke, bctx: base.getContext('2d'), sctx: stroke.getContext('2d'),
      scale: base.width / a.width, last: null, start: null,
    };
    rasterOverrides.set(l.id, { base, stroke, strokeAlpha: brush.type === 'eraser' ? 1 : brush.opacity / 100 });
  }
  moveStroke(d, e);
  return true;
}

export function moveStroke(d, e) {
  if (!session) return;
  if (session.kind === 'select') { moveSelect(d); return; }
  if (session.kind === 'retouch') { moveRetouch(d, e); return; }
  const l = session.layer;
  const src = toSource(l, d);
  const px = { x: src.x * session.scale, y: src.y * session.scale };
  const docToPx = (l.crop.w / l.w) * session.scale; // doc px -> canvas px
  const pressure = brush.pressure && e?.pointerType === 'pen' && e.pressure > 0 ? 0.15 + 0.85 * e.pressure : 1;

  if (session.kind === 'mask') {
    const size = brush.maskSize * docToPx * pressure;
    const ctx = session.ctx;
    ctx.globalCompositeOperation = brush.maskMode === 'restore' ? 'source-over' : 'destination-out';
    line(session.last, px, size, (x, y) => stamp(ctx, x, y, size, brush.maskHardness / 100, '#ffffff'));
    ctx.globalCompositeOperation = 'source-over';
    session.last = px;
    live();
    return;
  }

  const t = brush.type;
  const size = Math.max(0.5, brush.size * docToPx * (t === 'pencil' ? 1 : pressure));
  if (t === 'eraser') {
    const ctx = session.bctx;
    ctx.globalCompositeOperation = 'destination-out';
    line(session.last, px, size, (x, y) => stamp(ctx, x, y, size, brush.hardness / 100, '#000000'));
    ctx.globalCompositeOperation = 'source-over';
  } else if (t === 'line') {
    session.start = session.start || px;
    const ctx = session.sctx;
    ctx.clearRect(0, 0, session.stroke.width, session.stroke.height);
    ctx.strokeStyle = brush.color; ctx.lineWidth = size; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(session.start.x, session.start.y); ctx.lineTo(px.x, px.y); ctx.stroke();
  } else if (t === 'airbrush') {
    const ctx = session.sctx;
    const r = size / 2;
    line(session.last, px, size * 0.5, (x, y) => {
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r;
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = brush.color;
        ctx.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, Math.max(1, size / 40), Math.max(1, size / 40));
      }
      ctx.globalAlpha = 1;
    });
  } else {
    const hard = t === 'pencil' ? 1 : t === 'marker' ? 0.9 : brush.hardness / 100;
    const ctx = session.sctx;
    line(session.last, px, size, (x, y) => stamp(ctx, x, y, size, hard, brush.color));
  }
  session.last = px;
  live();
}

function line(a, b, size, fn) {
  if (!a) { fn(b.x, b.y); return; }
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const step = Math.max(0.5, size * 0.12);
  const n = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= n; i++) fn(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n);
}

export function endStroke() {
  if (!session) return;
  const s = session;
  session = null;
  if (s.kind === 'select') { endSelect(); return; }
  const l = state.doc.layers.find((x) => x.id === s.layer.id) || s.layer;
  if (s.kind === 'retouch') { endRetouch(s, l); return; }
  if (s.kind === 'mask') {
    const asset = addAssetFromCanvas(s.mask, 'mask');
    l.maskId = asset.id;
  } else {
    if (brush.type !== 'eraser') {
      s.bctx.globalAlpha = brush.opacity / 100;
      s.bctx.drawImage(s.stroke, 0, 0);
      s.bctx.globalAlpha = 1;
    }
    const asset = addAssetFromCanvas(s.base, 'drawing');
    l.assetId = asset.id;
  }
  rasterOverrides.delete(l.id);
  commit();
}

export function cancelStroke() {
  if (!session) return;
  if (session.kind === 'select') { session = null; cancelSelect(); return; }
  rasterOverrides.delete(session.layer.id);
  session = null;
  stage.requestRender();
}

export const isPainting = () => !!session;

// ---------------- Retouch: heal, clone, blur, sharpen, lighten, darken ----------------
const RETOUCH_MAX = 8192;

function beginRetouch(d, e) {
  const l = selectedLayer();
  if (!l || l.type !== 'image' || l.locked) return false;
  const a = assets.get(l.assetId);
  if (!a?.source) return false;
  const src = toSource(l, d);
  if (brush.retouchMode === 'clone' && (state.cloneSetting || e?.altKey)) {
    brush.cloneSrc = { layerId: l.id, x: src.x, y: src.y };
    state.cloneSetting = false;
    saveBrush();
    return 'handled';
  }
  if (brush.retouchMode === 'clone' && brush.cloneSrc?.layerId !== l.id) return 'needs-source';
  const k = Math.min(1, RETOUCH_MAX / Math.max(a.width, a.height));
  const base = copyCanvas(a.source, Math.max(1, Math.round(a.width * k)), Math.max(1, Math.round(a.height * k)));
  const mode = brush.retouchMode;
  const s = {
    kind: 'retouch', mode, layer: l, base, bctx: base.getContext('2d'), scale: k, last: null, asset: a,
    bbox: [Infinity, Infinity, -Infinity, -Infinity],
  };
  if (mode === 'heal') {
    s.stroke = makeCanvas(base.width, base.height);
    s.sctx = s.stroke.getContext('2d');
  } else if (mode === 'clone') {
    s.snapshot = copyCanvas(base);
    s.offset = null;
  } else if (mode === 'blur' || mode === 'sharpen') {
    s.snapshot = filteredCopy(base, mode, brush.retouchStrength);
  }
  session = s;
  rasterOverrides.set(l.id, { base, stroke: s.stroke, strokeAlpha: 0.45 });
  moveRetouch(d, e);
  return true;
}

function filteredCopy(base, mode, strength) {
  const r = Math.max(1, Math.round(Math.max(base.width, base.height) / 1000 * (mode === 'blur' ? 2 + strength / 10 : 1.5)));
  const blurred = makeCanvas(base.width, base.height);
  const bx = blurred.getContext('2d');
  bx.filter = `blur(${r}px)`;
  bx.drawImage(base, 0, 0);
  bx.filter = 'none';
  if (mode === 'blur') return blurred;
  const W = base.width, H = base.height;
  const o = base.getContext('2d').getImageData(0, 0, W, H);
  const b = bx.getImageData(0, 0, W, H).data;
  const d = o.data;
  const amt = 0.5 + (strength / 100) * 2;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i] + (d[i] - b[i]) * amt;
    d[i + 1] = d[i + 1] + (d[i + 1] - b[i + 1]) * amt;
    d[i + 2] = d[i + 2] + (d[i + 2] - b[i + 2]) * amt;
  }
  bx.putImageData(o, 0, 0);
  return blurred;
}

let dab = null;
function softDab(size) {
  const n = Math.max(2, Math.ceil(size));
  if (!dab || dab.width !== n) { dab = makeCanvas(n, n); }
  return dab;
}

/** Copies a soft round patch from `src` (centre sx, sy) to the base at (x, y). */
function stampFrom(ctx, src, sx, sy, x, y, size, alpha) {
  const c = softDab(size);
  const n = c.width, r = n / 2;
  const t = c.getContext('2d');
  t.globalCompositeOperation = 'source-over';
  t.clearRect(0, 0, n, n);
  t.drawImage(src, sx - r, sy - r, n, n, 0, 0, n, n);
  t.globalCompositeOperation = 'destination-in';
  const g = t.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  t.fillStyle = g; t.fillRect(0, 0, n, n);
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, x - r, y - r);
  ctx.globalAlpha = 1;
}

function moveRetouch(d, e) {
  const s = session;
  const l = s.layer;
  const src = toSource(l, d);
  const px = { x: src.x * s.scale, y: src.y * s.scale };
  const docToPx = (l.crop.w / l.w) * s.scale;
  const pressure = brush.pressure && e?.pointerType === 'pen' && e.pressure > 0 ? 0.3 + 0.7 * e.pressure : 1;
  const size = Math.max(2, brush.retouchSize * docToPx * pressure);
  const strength = brush.retouchStrength / 100;
  const b = s.bbox;
  b[0] = Math.min(b[0], px.x - size); b[1] = Math.min(b[1], px.y - size); b[2] = Math.max(b[2], px.x + size); b[3] = Math.max(b[3], px.y + size);
  const ctx = s.bctx;
  if (s.mode === 'heal') {
    line(s.last, px, size, (x, y) => stamp(s.sctx, x, y, size, 0.9, '#ff3355'));
  } else if (s.mode === 'clone') {
    if (!s.offset) {
      const cs = brush.cloneSrc;
      s.offset = { x: cs.x * s.scale - px.x, y: cs.y * s.scale - px.y };
    }
    line(s.last, px, size * 0.5, (x, y) => stampFrom(ctx, s.snapshot, x + s.offset.x, y + s.offset.y, x, y, size, Math.min(1, 0.35 + strength)));
  } else if (s.mode === 'blur' || s.mode === 'sharpen') {
    line(s.last, px, size * 0.5, (x, y) => stampFrom(ctx, s.snapshot, x, y, x, y, size, 0.15 + strength * 0.5));
  } else {
    ctx.globalCompositeOperation = 'soft-light';
    line(s.last, px, size * 0.5, (x, y) => stamp(ctx, x, y, size, 0.2, s.mode === 'lighten' ? '#ffffff' : '#000000', 0.04 + strength * 0.12));
    ctx.globalCompositeOperation = 'source-over';
  }
  s.last = px;
  live();
}

function endRetouch(s, l) {
  if (s.mode === 'heal') {
    const W = s.base.width, H = s.base.height;
    const x0 = Math.max(0, Math.floor(s.bbox[0])), y0 = Math.max(0, Math.floor(s.bbox[1]));
    const x1 = Math.min(W, Math.ceil(s.bbox[2])), y1 = Math.min(H, Math.ceil(s.bbox[3]));
    if (x1 > x0 && y1 > y0) {
      const w = x1 - x0, h = y1 - y0;
      const img = s.bctx.getImageData(x0, y0, w, h);
      const m = s.sctx.getImageData(x0, y0, w, h).data;
      const hole = new Float32Array(w * h);
      for (let i = 0; i < hole.length; i++) hole[i] = m[i * 4 + 3] / 255;
      inpaint(img.data, hole, w, h);
      s.bctx.putImageData(img, x0, y0);
    }
  }
  const a = s.asset;
  const opaque = !/png|webp|gif|svg/.test(a.type || '');
  const asset = addAssetFromCanvas(s.base, a.name || 'photo', opaque ? 'image/jpeg' : 'image/png', 0.95);
  const k = s.base.width / a.width;
  l.assetId = asset.id;
  if (Math.abs(k - 1) > 1e-6) l.crop = { x: l.crop.x * k, y: l.crop.y * k, w: l.crop.w * k, h: l.crop.h * k };
  rasterOverrides.delete(l.id);
  commit();
}

/** Read the colour under a screen point from the stage canvas. */
export function pickColor(p) {
  const c = stage.canvas;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const dpr = stage.dpr;
  const d = ctx.getImageData(Math.round(p.x * dpr), Math.round(p.y * dpr), 1, 1).data;
  const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  brush.color = hex;
  saveBrush();
  return hex;
}

export function clearMask(l = selectedLayer()) {
  if (!l || !l.maskId) return;
  l.maskId = null;
  commit();
}

export async function newDrawingLayer() {
  select(null);
  const l = ensureDrawingLayer();
  commit();
  return l;
}

export { uid };
