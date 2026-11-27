// Painting: brushes on drawing layers, and the eraser/restore brush that edits
// an image layer's mask. Strokes are previewed live through rasterOverrides and
// committed as new image assets so undo/redo keeps working.
import { state, bus, selectedLayer } from './state.js';
import { stage, select, commit, live } from './editor.js';
import { assets, addAssetFromCanvas } from './asset-store.js';
import { rasterOverrides } from './canvas-engine.js';
import { docToLocal, createDrawingLayer, addLayer } from './layer-manager.js';
import { storageGet, storageSet, uid } from './utils.js';
import { hexToRgba } from './text-engine.js';

export const BRUSH_TYPES = ['pencil', 'brush', 'marker', 'airbrush', 'line', 'eraser'];

export const brush = {
  type: 'brush', size: 24, opacity: 100, hardness: 70, color: '#ff6b4a', pressure: true,
  maskMode: 'erase', maskSize: 60, maskHardness: 50,
  ...storageGet('psp.brush', {}),
};
export function saveBrush() { storageSet('psp.brush', brush); bus.emit('brush'); }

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

/** Doc point -> pixel position in the layer's source image. */
function toSource(l, d) {
  const p = docToLocal(d, l);
  let lx = p.x, ly = p.y;
  if (l.flipX) lx = -lx;
  if (l.flipY) ly = -ly;
  return { x: l.crop.x + ((lx + l.w / 2) / l.w) * l.crop.w, y: l.crop.y + ((ly + l.h / 2) / l.h) * l.crop.h };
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
  const l = state.doc.layers.find((x) => x.id === s.layer.id) || s.layer;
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
  rasterOverrides.delete(session.layer.id);
  session = null;
  stage.requestRender();
}

export const isPainting = () => !!session;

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
