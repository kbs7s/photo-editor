// Text layout and rendering. Uses the browser's own text shaper, so Arabic
// letters join correctly and mixed Arabic/English runs follow the bidi algorithm.

export const BUILTIN_FONTS = [
  { family: 'Cairo', script: 'ar' },
  { family: 'Tajawal', script: 'ar' },
  { family: 'Changa', script: 'ar' },
  { family: 'Amiri', script: 'ar' },
  { family: 'Reem Kufi', script: 'ar' },
  { family: 'Lalezar', script: 'ar' },
  { family: 'Rakkas', script: 'ar' },
  { family: 'Aref Ruqaa', script: 'ar' },
  { family: 'Montserrat', script: 'en' },
  { family: 'Bebas Neue', script: 'en' },
  { family: 'Playfair Display', script: 'en' },
  { family: 'Pacifico', script: 'en' },
  { family: 'Lobster', script: 'en' },
  { family: 'system-ui', script: 'sys' },
  { family: 'serif', script: 'sys' },
];

export const customFonts = []; // { id, family }

const FALLBACK = '"Segoe UI", Tahoma, "Geeza Pro", "Noto Naskh Arabic", Arial, sans-serif';
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'system-ui']);

const mctx = document.createElement('canvas').getContext('2d');
export const supportsLetterSpacing = 'letterSpacing' in mctx;

let fontGeneration = 0;
export const bumpFontGeneration = () => { fontGeneration++; layoutCache.clear(); };

export function fontString(l, size = l.fontSize) {
  const fam = GENERIC.has(l.fontFamily) ? l.fontFamily : `"${String(l.fontFamily).replace(/"/g, '')}"`;
  return `${l.italic ? 'italic ' : ''}${l.fontWeight || 400} ${size}px ${fam}, ${FALLBACK}`;
}

const RTL_RE = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const STRONG_RE = /[֐-ࣿיִ-﷿ﹰ-﻿A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/;

/** Direction of the first strong character (Unicode "first strong" rule). */
export function detectDirection(text) {
  const m = String(text || '').match(STRONG_RE);
  return m && RTL_RE.test(m[0]) ? 'rtl' : 'ltr';
}

export function resolvedDirection(l) {
  return l.direction === 'rtl' || l.direction === 'ltr' ? l.direction : detectDirection(l.text);
}

const layoutCache = new Map();

export function layoutText(l) {
  const key = [l.text, l.fontFamily, l.fontSize, l.fontWeight, l.italic, l.letterSpacing, l.lineHeight,
    l.direction, l.stroke?.width, l.stroke2?.width, l.extrude?.depth, l.bg?.enabled, l.bg?.padding, l.curve || 0, fontGeneration].join('|');
  const hit = layoutCache.get(key);
  if (hit) return hit;
  const dir = resolvedDirection(l);
  mctx.font = fontString(l);
  mctx.direction = dir;
  if (supportsLetterSpacing) mctx.letterSpacing = `${l.letterSpacing || 0}px`;
  const lines = String(l.text ?? '').split('\n');
  const widths = lines.map((s) => (s ? mctx.measureText(s).width : 0));
  const lh = l.fontSize * (l.lineHeight || 1.2);
  const textW = Math.max(l.fontSize * 0.3, ...widths);
  const textH = lines.length * lh;
  const pad = (l.stroke?.width || 0) + (l.stroke2?.width || 0) + (l.extrude?.depth || 0) + (l.bg?.enabled ? l.bg.padding : 0) + l.fontSize * 0.08;
  const flatW = textW + pad * 2, flatH = textH + pad * 2;
  const out = { lines, widths, lh, textW, textH, pad, dir, flatW, flatH, w: flatW, h: flatH, cx: 0, cy: 0 };
  const curve = Math.max(-360, Math.min(360, l.curve || 0));
  if (Math.abs(curve) >= 1) {
    // Bend the flat text box along a circular arc (curve = degrees of arc covered).
    const theta = (Math.abs(curve) * Math.PI) / 180;
    const R = flatW / theta;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const x = -flatW / 2 + (flatW * i) / 24;
      for (const yl of [-flatH / 2, flatH / 2]) pts.push(curvePoint(x, yl, flatW, R, theta, curve > 0));
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    Object.assign(out, { curved: true, R, theta, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 });
  }
  if (layoutCache.size > 400) layoutCache.clear();
  layoutCache.set(key, out);
  return out;
}

/** Position of flat-text point (x, yl) after bending. Returns {x, y, a} with strip angle a. */
function curvePoint(x, yl, W, R, theta, arch) {
  const phi = (x / W) * theta;
  if (arch) {
    const r = R - yl; // yl negative = top of text = outward
    return { x: r * Math.sin(phi), y: R - r * Math.cos(phi), a: phi };
  }
  const r = R + yl;
  return { x: r * Math.sin(phi), y: -R + r * Math.cos(phi), a: -phi };
}

/** Keep the layer box in sync with its text metrics. Returns true if it changed. */
export function syncTextBox(l) {
  const L = layoutText(l);
  if (Math.abs(L.w - l.w) > 0.01 || Math.abs(L.h - l.h) > 0.01) { l.w = L.w; l.h = L.h; return true; }
  return false;
}

function hexToRgba(hex, a = 1) {
  const c = String(hex || '#000').replace('#', '');
  const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c.slice(0, 6), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export { hexToRgba };

export function linearGradient(ctx, w, h, g) {
  const a = ((g.angle ?? 90) * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const len = Math.abs(w / 2 * dx) + Math.abs(h / 2 * dy);
  const grad = ctx.createLinearGradient(-dx * len, -dy * len, dx * len, dy * len);
  grad.addColorStop(0, g.from); grad.addColorStop(1, g.to);
  return grad;
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundRectPath };

function applyShadow(ctx, s, scale) {
  if (s?.enabled) {
    ctx.shadowColor = hexToRgba(s.color, s.opacity ?? 0.5);
    ctx.shadowBlur = Math.max(0, s.blur) * scale;
    ctx.shadowOffsetX = s.x * scale;
    ctx.shadowOffsetY = s.y * scale;
  }
}
function clearShadow(ctx) {
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
}

/** Draws the text layer centred on the origin (caller has applied the layer transform). */
export function drawText(ctx, l) {
  const L = layoutText(l);
  ctx.save();
  // Layer box may differ from metrics mid-gesture; stretch to fit.
  ctx.scale(l.w / L.w || 1, l.h / L.h || 1);
  if (L.curved) drawCurved(ctx, l, L);
  else drawFlat(ctx, l, L);
  ctx.restore();
}

const curveCache = new Map();
function drawCurved(ctx, l, L) {
  const m = ctx.getTransform();
  const devScale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
  const sh = l.shadow?.enabled ? (l.shadow.blur || 0) + Math.max(Math.abs(l.shadow.x || 0), Math.abs(l.shadow.y || 0)) : 0;
  const ow = L.flatW + sh * 2, oh = L.flatH + sh * 2;
  const k = Math.min(devScale * 1.25, 4096 / ow, 4096 / oh);
  const style = JSON.stringify({ ...l, x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, blend: '', flipX: 0, flipY: 0, name: '', id: '' });
  const key = style + '|' + fontGeneration + '|' + k.toFixed(3);
  let off = curveCache.get(l.id);
  if (!off || off.key !== key) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(ow * k)); c.height = Math.max(1, Math.ceil(oh * k));
    const x = c.getContext('2d');
    x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
    drawFlat(x, l, L);
    off = { key, canvas: c, k };
    curveCache.set(l.id, off);
    if (curveCache.size > 60) curveCache.delete(curveCache.keys().next().value);
  }
  const c = off.canvas;
  const W = L.flatW, H = oh;
  const strips = Math.min(1600, Math.max(24, Math.ceil(W * devScale / 2)));
  const sw = W / strips;
  const srcScale = c.width / ow;
  const srcY = 0, srcH = c.height;
  const xOffset = sh * srcScale; // horizontal margin added for the shadow
  ctx.translate(-L.cx, -L.cy);
  for (let i = 0; i < strips; i++) {
    const x = -W / 2 + sw * (i + 0.5);
    const p = curvePoint(x, 0, W, L.R, L.theta, (l.curve || 0) > 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    const sx = xOffset + (x - sw / 2 + W / 2) * srcScale;
    ctx.drawImage(c, sx, srcY, sw * srcScale + 0.5, srcH, -sw / 2 - 0.05, -H / 2, sw + 0.1, H);
    ctx.restore();
  }
}

function drawFlat(ctx, l, L) {
  // Canvas shadows ignore the transform, so compensate with the current scale.
  const m = ctx.getTransform();
  const shadowScale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));

  ctx.font = fontString(l);
  ctx.direction = L.dir;
  if (supportsLetterSpacing) ctx.letterSpacing = `${l.letterSpacing || 0}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = l.align || 'center';

  const halfW = L.textW / 2;
  const xFor = () => (l.align === 'left' ? -halfW : l.align === 'right' ? halfW : 0);
  const yFor = (i) => -L.textH / 2 + L.lh * (i + 0.5);

  if (l.bg?.enabled) {
    const p = l.bg.padding;
    ctx.fillStyle = hexToRgba(l.bg.color, l.bg.opacity ?? 1);
    roundRectPath(ctx, -halfW - p, -L.textH / 2 - p, L.textW + p * 2, L.textH + p * 2, l.bg.radius || 0);
    ctx.fill();
  }

  const fill = l.fillMode === 'gradient' ? linearGradient(ctx, L.textW, L.textH, l.gradient)
    : l.fillMode === 'none' ? null : l.color;
  const strokeW = l.stroke?.width || 0;
  const stroke2W = l.stroke2?.width || 0;
  const depth = l.extrude?.depth || 0;
  let shadowPending = !!l.shadow?.enabled;
  const shadowOnce = () => { if (shadowPending) { applyShadow(ctx, l.shadow, shadowScale); shadowPending = false; } else clearShadow(ctx); };
  const each = (fn) => L.lines.forEach((s, i) => s && fn(s, xFor(i), yFor(i)));

  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // 3D extrusion: stacked copies behind the face.
  if (depth > 0) {
    const a = ((l.extrude.angle ?? 45) * Math.PI) / 180;
    const steps = Math.min(120, Math.max(1, Math.ceil(depth)));
    const col = l.extrude.color || '#333333';
    shadowOnce();
    const outerW = (strokeW + stroke2W) * 2;
    for (let s = steps; s >= 1; s--) {
      const d = (depth * s) / steps;
      const ox = Math.cos(a) * d, oy = Math.sin(a) * d;
      ctx.fillStyle = col; ctx.strokeStyle = col;
      if (outerW) { ctx.lineWidth = outerW; each((t, x, y) => ctx.strokeText(t, x + ox, y + oy)); }
      each((t, x, y) => ctx.fillText(t, x + ox, y + oy));
      if (s === steps) clearShadow(ctx);
    }
  }
  if (stroke2W > 0) {
    shadowOnce();
    ctx.lineWidth = (strokeW + stroke2W) * 2;
    ctx.strokeStyle = l.stroke2.color;
    each((t, x, y) => ctx.strokeText(t, x, y));
  }
  if (strokeW > 0) {
    shadowOnce();
    ctx.lineWidth = strokeW * 2;
    ctx.strokeStyle = l.stroke.color;
    each((t, x, y) => ctx.strokeText(t, x, y));
  }
  if (fill) {
    shadowOnce();
    ctx.fillStyle = fill;
    each((t, x, y) => ctx.fillText(t, x, y));
  }
  clearShadow(ctx);
  if (l.underline || l.strike) {
    ctx.fillStyle = fill || l.stroke?.color || '#000';
    const th = Math.max(1, l.fontSize * 0.06);
    L.lines.forEach((_, i) => {
      const w = L.widths[i];
      if (!w) return;
      const x0 = l.align === 'left' ? -halfW : l.align === 'right' ? halfW - w : -w / 2;
      const y = yFor(i);
      if (l.underline) ctx.fillRect(x0, y + l.fontSize * 0.42, w, th);
      if (l.strike) ctx.fillRect(x0, y - th / 2 + l.fontSize * 0.04, w, th);
    });
  }
}

/** Text style presets. Sizes are relative to the font size so they work at any scale. */
export const TEXT_PRESETS = [
  { id: 'title', style: { fontWeight: 700, fillMode: 'solid', color: '#ffffff', stroke: { width: 0, color: '#000000' }, shadow: { enabled: true, color: '#000000', opacity: 0.5, blur: 0.15, x: 0, y: 0.05 }, bg: { enabled: false } } },
  { id: 'gold', style: { fontWeight: 700, fillMode: 'gradient', gradient: { from: '#fff1b8', to: '#c08a1e', angle: 180 }, stroke: { width: 0.035, color: '#5c3b00' }, shadow: { enabled: true, color: '#000000', opacity: 0.45, blur: 0.12, x: 0, y: 0.05 }, bg: { enabled: false } } },
  { id: 'silver', style: { fontWeight: 700, fillMode: 'gradient', gradient: { from: '#ffffff', to: '#8f99a5', angle: 180 }, stroke: { width: 0.03, color: '#2f343b' }, shadow: { enabled: true, color: '#000000', opacity: 0.4, blur: 0.1, x: 0, y: 0.04 }, bg: { enabled: false } } },
  { id: 'neon', style: { fontWeight: 400, fillMode: 'solid', color: '#ffffff', stroke: { width: 0.025, color: '#ff2fd0' }, shadow: { enabled: true, color: '#ff2fd0', opacity: 1, blur: 0.45, x: 0, y: 0 }, bg: { enabled: false } } },
  { id: 'fire', style: { fontWeight: 700, fillMode: 'gradient', gradient: { from: '#ffe45c', to: '#ff3d00', angle: 180 }, stroke: { width: 0.02, color: '#7a1200' }, shadow: { enabled: true, color: '#ff6a00', opacity: 0.9, blur: 0.35, x: 0, y: 0 }, bg: { enabled: false } } },
  { id: 'outline', style: { fontWeight: 700, fillMode: 'none', stroke: { width: 0.04, color: '#ffffff' }, shadow: { enabled: false }, bg: { enabled: false } } },
  { id: 'label', style: { fontWeight: 700, fillMode: 'solid', color: '#ffffff', stroke: { width: 0, color: '#000000' }, shadow: { enabled: false }, bg: { enabled: true, color: '#111111', opacity: 0.75, padding: 0.35, radius: 0.3 } } },
  { id: 'retro3d', style: { fontWeight: 700, fillMode: 'solid', color: '#ffd23f', stroke: { width: 0.02, color: '#1d1d1d' }, extrude: { depth: 0.12, color: '#e4572e', angle: 45 }, shadow: { enabled: false }, bg: { enabled: false } } },
  { id: 'double', style: { fontWeight: 700, fillMode: 'solid', color: '#ffffff', stroke: { width: 0.035, color: '#ff3d77' }, stroke2: { width: 0.035, color: '#2b1055' }, shadow: { enabled: true, color: '#000000', opacity: 0.35, blur: 0.1, x: 0, y: 0.04 }, bg: { enabled: false } } },
  { id: 'luxury', style: { fontWeight: 400, fillMode: 'gradient', gradient: { from: '#f6e7b0', to: '#b28a3c', angle: 135 }, letterSpacing: 0.08, stroke: { width: 0, color: '#000000' }, shadow: { enabled: true, color: '#000000', opacity: 0.35, blur: 0.08, x: 0, y: 0.03 }, bg: { enabled: false } } },
];

/** Applies a preset (relative units) onto a text layer, keeping text, font and size. */
export function applyTextStyle(l, style) {
  const fs = l.fontSize;
  const rel = (v) => (typeof v === 'number' ? v * fs : v);
  const s = JSON.parse(JSON.stringify(style));
  if (s.stroke) l.stroke = { ...l.stroke, ...s.stroke, width: rel(s.stroke.width ?? 0) };
  if (s.shadow) l.shadow = { ...l.shadow, ...s.shadow, ...(s.shadow.enabled ? { blur: rel(s.shadow.blur), x: rel(s.shadow.x), y: rel(s.shadow.y) } : {}) };
  if (s.bg) l.bg = { ...l.bg, ...s.bg, ...(s.bg.enabled ? { padding: rel(s.bg.padding), radius: rel(s.bg.radius) } : {}) };
  if (s.gradient) l.gradient = { ...s.gradient };
  l.stroke2 = s.stroke2 ? { ...s.stroke2, width: rel(s.stroke2.width) } : { width: 0, color: l.stroke2?.color || '#000000' };
  l.extrude = s.extrude ? { ...s.extrude, depth: rel(s.extrude.depth) } : { depth: 0, color: l.extrude?.color || '#333333', angle: l.extrude?.angle ?? 45 };
  if ('letterSpacing' in s) l.letterSpacing = rel(s.letterSpacing);
  for (const k of ['fontWeight', 'fillMode', 'color', 'fontFamily']) if (k in s) l[k] = s[k];
}

/** Converts a layer's current look into a relative style (for "save style"). */
export function extractTextStyle(l) {
  const fs = l.fontSize || 1;
  const rel = (v) => (v || 0) / fs;
  return {
    fontFamily: l.fontFamily, fontWeight: l.fontWeight, fillMode: l.fillMode, color: l.color,
    gradient: { ...l.gradient }, letterSpacing: rel(l.letterSpacing),
    stroke: { width: rel(l.stroke?.width), color: l.stroke?.color },
    stroke2: { width: rel(l.stroke2?.width), color: l.stroke2?.color || '#000000' },
    extrude: { depth: rel(l.extrude?.depth), color: l.extrude?.color || '#333333', angle: l.extrude?.angle ?? 45 },
    shadow: { ...l.shadow, blur: rel(l.shadow?.blur), x: rel(l.shadow?.x), y: rel(l.shadow?.y) },
    bg: { ...l.bg, padding: rel(l.bg?.padding), radius: rel(l.bg?.radius) },
  };
}
