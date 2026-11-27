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
    l.direction, l.stroke?.width, l.bg?.enabled, l.bg?.padding, fontGeneration].join('|');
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
  const pad = (l.stroke?.width || 0) + (l.bg?.enabled ? l.bg.padding : 0) + l.fontSize * 0.08;
  const out = { lines, widths, lh, textW, textH, pad, dir, w: textW + pad * 2, h: textH + pad * 2 };
  if (layoutCache.size > 400) layoutCache.clear();
  layoutCache.set(key, out);
  return out;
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
  // Canvas shadows ignore the transform, so compensate with the current scale.
  const m = ctx.getTransform();
  const shadowScale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));

  ctx.font = fontString(l);
  ctx.direction = L.dir;
  if (supportsLetterSpacing) ctx.letterSpacing = `${l.letterSpacing || 0}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = l.align || 'center';

  const halfW = L.textW / 2;
  const xFor = (i) => (l.align === 'left' ? -halfW : l.align === 'right' ? halfW : 0);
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

  const decorations = (style) => {
    if (!l.underline && !l.strike) return;
    ctx.fillStyle = style;
    const th = Math.max(1, l.fontSize * 0.06);
    L.lines.forEach((_, i) => {
      const w = L.widths[i];
      if (!w) return;
      const x0 = l.align === 'left' ? -halfW : l.align === 'right' ? halfW - w : -w / 2;
      const y = yFor(i);
      if (l.underline) ctx.fillRect(x0, y + l.fontSize * 0.42, w, th);
      if (l.strike) ctx.fillRect(x0, y - th / 2 + l.fontSize * 0.04, w, th);
    });
  };

  if (strokeW > 0) {
    applyShadow(ctx, l.shadow, shadowScale);
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = strokeW * 2;
    ctx.strokeStyle = l.stroke.color;
    L.lines.forEach((s, i) => s && ctx.strokeText(s, xFor(i), yFor(i)));
    clearShadow(ctx);
    if (fill) {
      ctx.fillStyle = fill;
      L.lines.forEach((s, i) => s && ctx.fillText(s, xFor(i), yFor(i)));
      decorations(fill);
    } else decorations(l.stroke.color);
  } else if (fill) {
    applyShadow(ctx, l.shadow, shadowScale);
    ctx.fillStyle = fill;
    L.lines.forEach((s, i) => s && ctx.fillText(s, xFor(i), yFor(i)));
    decorations(fill);
  }
  ctx.restore();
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
    shadow: { ...l.shadow, blur: rel(l.shadow?.blur), x: rel(l.shadow?.x), y: rel(l.shadow?.y) },
    bg: { ...l.bg, padding: rel(l.bg?.padding), radius: rel(l.bg?.radius) },
  };
}
