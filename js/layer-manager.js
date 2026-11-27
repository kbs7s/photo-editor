// Document model: layers, geometry helpers and structural operations.
import { uid, deg2rad, deepClone } from './utils.js';

export const BLEND_MODES = [
  'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'lighter',
];

export function createDoc(width, height, background = '#ffffff') {
  return {
    version: 1,
    width: Math.round(width),
    height: Math.round(height),
    background: background ? { type: 'color', color: background } : { type: 'transparent', color: '#ffffff' },
    layers: [],
  };
}

function base(type, props) {
  return {
    id: uid(), type, name: '',
    x: 0, y: 0, w: 100, h: 100, rotation: 0,
    flipX: false, flipY: false,
    opacity: 1, blend: 'source-over',
    visible: true, locked: false,
    ...props,
  };
}

export function createImageLayer(asset, doc, { fit = true } = {}) {
  let w = asset.width, h = asset.height;
  if (fit) {
    const s = Math.min(1, (doc.width * 0.9) / w, (doc.height * 0.9) / h);
    w *= s; h *= s;
  }
  return base('image', {
    name: asset.name || '',
    assetId: asset.id,
    x: doc.width / 2, y: doc.height / 2, w, h,
    crop: { x: 0, y: 0, w: asset.width, h: asset.height },
    adjustments: {},
    radius: 0,
    border: { width: 0, color: '#ffffff' },
    maskId: null,
  });
}

/** Crop rectangle (in source pixels) that covers a box of aspect w/h, centred. */
export function coverCrop(asset, w, h) {
  const ar = w / h, iar = asset.width / asset.height;
  if (iar > ar) { const cw = asset.height * ar; return { x: (asset.width - cw) / 2, y: 0, w: cw, h: asset.height }; }
  const ch = asset.width / ar;
  return { x: 0, y: (asset.height - ch) / 2, w: asset.width, h: ch };
}

/** A transparent raster layer covering the whole canvas, used for painting. */
export function createDrawingLayer(asset, doc) {
  const l = createImageLayer(asset, doc, { fit: false });
  l.kind = 'drawing';
  l.w = doc.width; l.h = doc.height;
  l.x = doc.width / 2; l.y = doc.height / 2;
  return l;
}

export function createTextLayer(doc, props = {}) {
  const bgLum = docBackgroundLuminance(doc);
  const hasImage = doc.layers.some((l) => l.type === 'image' && l.visible);
  const color = hasImage ? '#ffffff' : bgLum > 0.5 ? '#1b1d24' : '#ffffff';
  const fontSize = Math.max(12, Math.round(Math.min(doc.width, doc.height) * 0.09));
  return base('text', {
    x: doc.width / 2, y: doc.height / 2,
    text: props.text ?? 'Text',
    fontFamily: 'Cairo', fontSize, fontWeight: 700,
    italic: false, underline: false, strike: false,
    align: 'center', direction: 'auto',
    letterSpacing: 0, lineHeight: 1.25,
    fillMode: 'solid', color, gradient: { from: '#ffd36b', to: '#ff6b4a', angle: 90 },
    stroke: { width: 0, color: '#000000' },
    stroke2: { width: 0, color: '#000000' },
    extrude: { depth: 0, color: '#333333', angle: 45 },
    curve: 0,
    shadow: hasImage
      ? { enabled: true, color: '#000000', opacity: 0.45, blur: Math.round(fontSize * 0.15), x: 0, y: Math.round(fontSize * 0.05) }
      : { enabled: false, color: '#000000', opacity: 0.5, blur: 10, x: 0, y: 4 },
    bg: { enabled: false, color: '#000000', opacity: 0.6, padding: Math.round(fontSize * 0.3), radius: Math.round(fontSize * 0.25) },
    ...props,
  });
}

export const SHAPES = ['rect', 'roundrect', 'ellipse', 'triangle', 'star', 'polygon', 'heart', 'arrow', 'line'];

export function createShapeLayer(doc, shape) {
  const s = Math.round(Math.min(doc.width, doc.height) * 0.35);
  const props = {
    shape,
    x: doc.width / 2, y: doc.height / 2, w: s, h: s,
    fillMode: 'solid', fill: '#ff6b4a', gradient: { from: '#ff6b4a', to: '#8b5cf6', angle: 45 },
    stroke: { width: 0, color: '#ffffff' },
    radius: shape === 'roundrect' ? Math.round(s * 0.15) : 0,
    points: 5, innerRatio: 0.45, sides: 6,
    shadow: { enabled: false, color: '#000000', opacity: 0.4, blur: 20, x: 0, y: 8 },
  };
  if (shape === 'line') {
    Object.assign(props, { h: Math.max(4, Math.round(s * 0.04)), w: s * 1.4, fillMode: 'none', stroke: { width: Math.max(4, Math.round(s * 0.04)), color: '#ffffff' } });
  }
  if (shape === 'arrow') { props.h = Math.round(s * 0.5); props.w = Math.round(s * 1.2); }
  return base('shape', props);
}

export function docBackgroundLuminance(doc) {
  if (doc.background.type !== 'color') return 1;
  const c = doc.background.color.replace('#', '');
  const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export const findLayer = (doc, id) => doc.layers.find((l) => l.id === id) || null;
export const layerIndex = (doc, id) => doc.layers.findIndex((l) => l.id === id);

export function addLayer(doc, layer, index = doc.layers.length) {
  doc.layers.splice(index, 0, layer);
  return layer;
}

export function removeLayer(doc, id) {
  const i = layerIndex(doc, id);
  if (i >= 0) doc.layers.splice(i, 1);
  return i;
}

export function moveLayerTo(doc, id, newIndex) {
  const i = layerIndex(doc, id);
  if (i < 0) return;
  const [l] = doc.layers.splice(i, 1);
  newIndex = Math.max(0, Math.min(doc.layers.length, newIndex));
  doc.layers.splice(newIndex, 0, l);
}

export function duplicateLayer(doc, id) {
  const i = layerIndex(doc, id);
  if (i < 0) return null;
  const copy = deepClone(doc.layers[i]);
  copy.id = uid();
  copy.x += Math.max(10, doc.width * 0.02);
  copy.y += Math.max(10, doc.height * 0.02);
  if (copy.name) copy.name = copy.name + ' ©';
  doc.layers.splice(i + 1, 0, copy);
  return copy;
}

// ---------- Geometry ----------

export function docToLocal(pt, l) {
  const a = -deg2rad(l.rotation || 0);
  const dx = pt.x - l.x, dy = pt.y - l.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

export function localToDoc(pt, l) {
  const a = deg2rad(l.rotation || 0);
  return { x: l.x + pt.x * Math.cos(a) - pt.y * Math.sin(a), y: l.y + pt.x * Math.sin(a) + pt.y * Math.cos(a) };
}

export function layerCorners(l) {
  const w = l.w / 2, h = l.h / 2;
  return [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }].map((p) => localToDoc(p, l));
}

export function layerAABB(l) {
  const c = layerCorners(l);
  const xs = c.map((p) => p.x), ys = c.map((p) => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

export function hitTest(doc, pt, tolerance = 0) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const l = doc.layers[i];
    if (!l.visible || l.locked) continue;
    const p = docToLocal(pt, l);
    if (Math.abs(p.x) <= l.w / 2 + tolerance && Math.abs(p.y) <= l.h / 2 + tolerance) return l;
  }
  return null;
}

// ---------- Whole-document transforms ----------

export function rotateDoc90(doc, clockwise = true) {
  const W = doc.width, H = doc.height;
  for (const l of doc.layers) {
    const { x, y } = l;
    if (clockwise) { l.x = H - y; l.y = x; l.rotation = normAngle((l.rotation || 0) + 90); }
    else { l.x = y; l.y = W - x; l.rotation = normAngle((l.rotation || 0) - 90); }
  }
  doc.width = H; doc.height = W;
}

export function flipDoc(doc, horizontal = true) {
  for (const l of doc.layers) {
    if (horizontal) { l.x = doc.width - l.x; l.flipX = !l.flipX; }
    else { l.y = doc.height - l.y; l.flipY = !l.flipY; }
    l.rotation = normAngle(-(l.rotation || 0));
  }
}

export function scaleDoc(doc, newW, newH) {
  const sx = newW / doc.width, sy = newH / doc.height;
  const s = Math.sqrt(sx * sy);
  for (const l of doc.layers) {
    l.x *= sx; l.y *= sy;
    if (l.type === 'text') scaleTextProps(l, s);
    else { l.w *= sx; l.h *= sy; if (l.type === 'shape' && l.stroke) l.stroke.width *= s; }
  }
  doc.width = Math.round(newW); doc.height = Math.round(newH);
}

/** Change canvas size; anchor is [ax, ay] in 0..1 (0.5,0.5 = centre). */
export function resizeCanvas(doc, newW, newH, anchor = [0.5, 0.5]) {
  const dx = (newW - doc.width) * anchor[0];
  const dy = (newH - doc.height) * anchor[1];
  for (const l of doc.layers) { l.x += dx; l.y += dy; }
  doc.width = Math.round(newW); doc.height = Math.round(newH);
}

export function scaleTextProps(l, s) {
  l.fontSize = Math.max(1, l.fontSize * s);
  l.letterSpacing = (l.letterSpacing || 0) * s;
  if (l.stroke) l.stroke.width *= s;
  if (l.stroke2) l.stroke2.width *= s;
  if (l.extrude) l.extrude.depth *= s;
  if (l.shadow) { l.shadow.blur *= s; l.shadow.x *= s; l.shadow.y *= s; }
  if (l.bg) { l.bg.padding *= s; l.bg.radius *= s; }
}

export function normAngle(a) {
  a = ((a % 360) + 360) % 360;
  return a > 180 ? a - 360 : a;
}
