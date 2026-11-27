// Pure pixel-processing engine. No DOM access, so it can run inside a Web Worker.
// All adjustments are non-destructive parameters stored on the image layer and
// re-applied to the original pixels whenever they change.
import { applyEffect } from './effects-engine.js';

export const ADJUSTMENT_GROUPS = [
  {
    id: 'light',
    items: [
      { key: 'exposure', min: -100, max: 100 },
      { key: 'brightness', min: -100, max: 100 },
      { key: 'contrast', min: -100, max: 100 },
      { key: 'highlights', min: -100, max: 100 },
      { key: 'shadows', min: -100, max: 100 },
      { key: 'whites', min: -100, max: 100 },
      { key: 'blacks', min: -100, max: 100 },
      { key: 'gamma', min: -100, max: 100 },
    ],
  },
  {
    id: 'color',
    items: [
      { key: 'temperature', min: -100, max: 100 },
      { key: 'tint', min: -100, max: 100 },
      { key: 'saturation', min: -100, max: 100 },
      { key: 'vibrance', min: -100, max: 100 },
      { key: 'hue', min: -180, max: 180 },
    ],
  },
  {
    id: 'detail',
    items: [
      { key: 'sharpen', min: 0, max: 100 },
      { key: 'clarity', min: -100, max: 100 },
      { key: 'blur', min: 0, max: 100 },
      { key: 'grain', min: 0, max: 100 },
    ],
  },
  {
    id: 'effects',
    items: [
      { key: 'vignette', min: -100, max: 100 },
      { key: 'fade', min: 0, max: 100 },
      { key: 'grayscale', min: 0, max: 100 },
      { key: 'sepia', min: 0, max: 100 },
    ],
  },
];

export const ADJUSTMENT_KEYS = ADJUSTMENT_GROUPS.flatMap((g) => g.items.map((i) => i.key));

/** Ready-made looks. Each is just a set of adjustment values, so it stays fully editable. */
export const LOOKS = [
  { id: 'none', adj: {} },
  { id: 'vivid', adj: { contrast: 18, saturation: 25, vibrance: 30, clarity: 15 } },
  { id: 'warm', adj: { temperature: 35, saturation: 8, exposure: 4 } },
  { id: 'cool', adj: { temperature: -35, tint: -5, contrast: 8 } },
  { id: 'vintage', adj: { fade: 35, sepia: 30, contrast: -10, vignette: 35, grain: 18, temperature: 15 } },
  { id: 'cinematic', adj: { contrast: 25, temperature: -12, tint: 6, saturation: -12, shadows: 15, highlights: -25, vignette: 25 } },
  { id: 'film', adj: { fade: 20, grain: 25, contrast: 10, saturation: -8, temperature: 8 } },
  { id: 'bw', adj: { grayscale: 100, contrast: 12 } },
  { id: 'noir', adj: { grayscale: 100, contrast: 45, blacks: -30, vignette: 45, grain: 12 } },
  { id: 'sepia', adj: { sepia: 85, contrast: 5, vignette: 20 } },
  { id: 'dramatic', adj: { contrast: 40, clarity: 45, saturation: -15, shadows: 25, highlights: -35, vignette: 30 } },
  { id: 'soft', adj: { contrast: -18, highlights: -10, shadows: 20, fade: 12, clarity: -25 } },
];

export function isNeutral(adj) {
  if (!adj) return true;
  for (const k of ADJUSTMENT_KEYS) if (adj[k]) return false;
  return !(adj.fx && adj.fx.id && adj.fx.amount);
}

export function adjKey(adj) {
  if (!adj) return '';
  return ADJUSTMENT_KEYS.map((k) => adj[k] || 0).join(',') + (adj.fx ? JSON.stringify(adj.fx) : '');
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Separable box blur on RGBA data (3 passes ≈ gaussian). Returns a new array. */
export function boxBlur(src, w, h, r, passes = 3) {
  r = Math.max(1, Math.round(r));
  let a = new Uint8ClampedArray(src);
  let b = new Uint8ClampedArray(src.length);
  for (let p = 0; p < passes; p++) {
    blurH(a, b, w, h, r);
    blurV(b, a, w, h, r);
  }
  return a;
}

function blurH(src, dst, w, h, r) {
  const inv = 1 / (r + r + 1);
  const last = w - 1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let c = 0; c < 4; c++) {
      let val = 0;
      for (let k = -r; k <= r; k++) val += src[row + Math.min(last, Math.max(0, k)) * 4 + c];
      for (let x = 0; x < w; x++) {
        if (x > 0) {
          val += src[row + Math.min(last, x + r) * 4 + c] - src[row + Math.max(0, x - r - 1) * 4 + c];
        }
        dst[row + x * 4 + c] = val * inv;
      }
    }
  }
}

function blurV(src, dst, w, h, r) {
  const inv = 1 / (r + r + 1);
  const last = h - 1;
  const stride = w * 4;
  for (let x = 0; x < w; x++) {
    const col = x * 4;
    for (let c = 0; c < 4; c++) {
      let val = 0;
      for (let k = -r; k <= r; k++) val += src[Math.min(last, Math.max(0, k)) * stride + col + c];
      for (let y = 0; y < h; y++) {
        if (y > 0) {
          val += src[Math.min(last, y + r) * stride + col + c] - src[Math.max(0, y - r - 1) * stride + col + c];
        }
        dst[y * stride + col + c] = val * inv;
      }
    }
  }
}

function buildChannelLUT(adj, channelGain) {
  const lut = new Uint8ClampedArray(256);
  const exposure = Math.pow(2, ((adj.exposure || 0) / 100) * 2);
  const b = (adj.brightness || 0) / 100;
  const brightPow = b >= 0 ? 1 - b * 0.55 : 1 - b * 0.8;
  const c = (adj.contrast || 0) / 100;
  const k = c >= 0 ? 1 + c * 1.5 : 1 + c * 0.9;
  const g = (adj.gamma || 0) / 100;
  const gamma = g >= 0 ? 1 + g * 1.2 : 1 + g * 0.6; // >1 brightens midtones
  for (let i = 0; i < 256; i++) {
    let x = (i / 255) * exposure * channelGain;
    x = Math.min(1, Math.max(0, x));
    x = Math.pow(x, brightPow);
    x = (x - 0.5) * k + 0.5;
    x = Math.min(1, Math.max(0, x));
    x = Math.pow(x, 1 / gamma);
    lut[i] = x * 255;
  }
  return lut;
}

/**
 * Apply all adjustments in place on RGBA pixel data.
 * Parameters are resolution independent (radii scale with image size), so a
 * small preview and the full-resolution export look the same.
 */
export function processImageData(data, w, h, adj, seed = 1) {
  if (isNeutral(adj)) return data;
  const size = Math.max(w, h);
  const toneNeutral = ADJUSTMENT_KEYS.every((k) => !adj[k]);
  if (toneNeutral) { applyEffect(data, w, h, adj.fx, seed); return data; }

  // 1. Spatial operations.
  if (adj.blur > 0) {
    const r = Math.max(1, (adj.blur / 100) * 0.025 * size);
    data.set(boxBlur(data, w, h, r));
  }
  if (adj.clarity) {
    const r = Math.max(2, 0.02 * size);
    const bl = boxBlur(data, w, h, r, 2);
    const amt = (adj.clarity / 100) * 0.9;
    for (let i = 0; i < data.length; i += 4) {
      const L = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      const m = 1 - (2 * L - 1) ** 2; // midtone weight
      const f = amt * m;
      data[i] = clamp255(data[i] + f * (data[i] - bl[i]));
      data[i + 1] = clamp255(data[i + 1] + f * (data[i + 1] - bl[i + 1]));
      data[i + 2] = clamp255(data[i + 2] + f * (data[i + 2] - bl[i + 2]));
    }
  }
  if (adj.sharpen > 0) {
    const r = Math.max(1, 0.0012 * size);
    const bl = boxBlur(data, w, h, r, 1);
    const amt = (adj.sharpen / 100) * 1.6;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clamp255(data[i] + amt * (data[i] - bl[i]));
      data[i + 1] = clamp255(data[i + 1] + amt * (data[i + 1] - bl[i + 1]));
      data[i + 2] = clamp255(data[i + 2] + amt * (data[i + 2] - bl[i + 2]));
    }
  }

  // 2. Per-channel tone curves (exposure, white balance, brightness, contrast, gamma).
  const t = (adj.temperature || 0) / 100;
  const tn = (adj.tint || 0) / 100;
  const lutR = buildChannelLUT(adj, (1 + t * 0.18) * (1 + tn * 0.06));
  const lutG = buildChannelLUT(adj, (1 + t * 0.03) * (1 - tn * 0.15));
  const lutB = buildChannelLUT(adj, (1 - t * 0.18) * (1 + tn * 0.06));

  const sh = (adj.shadows || 0) / 100;
  const hi = (adj.highlights || 0) / 100;
  const wh = (adj.whites || 0) / 100;
  const bk = (adj.blacks || 0) / 100;
  const toneOn = sh || hi || wh || bk;

  const sat = 1 + (adj.saturation || 0) / 100;
  const vib = (adj.vibrance || 0) / 100;
  const satOn = sat !== 1 || vib;

  const hueDeg = adj.hue || 0;
  let hm = null;
  if (hueDeg) {
    const a = (hueDeg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    hm = [
      0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
      0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283,
      0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
    ];
  }
  const gray = (adj.grayscale || 0) / 100;
  const sep = (adj.sepia || 0) / 100;
  const fade = (adj.fade || 0) / 100;
  const vig = (adj.vignette || 0) / 100;
  const grain = (adj.grain || 0) / 100;
  const rand = grain ? mulberry32(seed) : null;
  const cx = w / 2, cy = h / 2, maxD = Math.sqrt(cx * cx + cy * cy);

  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let r = lutR[data[i]], g = lutG[data[i + 1]], b = lutB[data[i + 2]];

      if (toneOn) {
        const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        let Ln = L;
        Ln += sh * 0.55 * 4 * L * (1 - L) * (1 - L);
        Ln += hi * 0.45 * L * L * (hi < 0 ? 1 : 1 - L);
        Ln += wh * 0.25 * L * L * L * L;
        Ln += bk * 0.25 * (1 - L) ** 4;
        if (L > 0.004) {
          const ratio = Ln / L;
          r *= ratio; g *= ratio; b *= ratio;
        } else {
          const add = (Ln - L) * 255;
          r += add; g += add; b += add;
        }
      }

      if (satOn) {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        let k = sat;
        if (vib) {
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const cs = mx > 0 ? (mx - mn) / mx : 0;
          k *= 1 + vib * (1 - cs) * 1.1;
        }
        r = lum + (r - lum) * k; g = lum + (g - lum) * k; b = lum + (b - lum) * k;
      }

      if (hm) {
        const r0 = r, g0 = g, b0 = b;
        r = hm[0] * r0 + hm[1] * g0 + hm[2] * b0;
        g = hm[3] * r0 + hm[4] * g0 + hm[5] * b0;
        b = hm[6] * r0 + hm[7] * g0 + hm[8] * b0;
      }

      if (gray) {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r += (lum - r) * gray; g += (lum - g) * gray; b += (lum - b) * gray;
      }
      if (sep) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r += (sr - r) * sep; g += (sg - g) * sep; b += (sb - b) * sep;
      }
      if (fade) {
        r += (r * 0.8 + 40 - r) * fade; g += (g * 0.8 + 40 - g) * fade; b += (b * 0.8 + 42 - b) * fade;
      }
      if (vig) {
        const dx = x - cx, dy = y - cy;
        const d = Math.sqrt(dx * dx + dy * dy) / maxD;
        const f = smoothstep(0.3, 1.05, d) * Math.abs(vig) * 0.9;
        if (vig > 0) { r *= 1 - f; g *= 1 - f; b *= 1 - f; }
        else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
      }
      if (grain) {
        const n = (rand() - 0.5) * 2 * grain * 45;
        r += n; g += n; b += n;
      }

      data[i] = r; data[i + 1] = g; data[i + 2] = b; // Uint8ClampedArray clamps
    }
  }
  if (adj.fx) applyEffect(data, w, h, adj.fx, seed);
  return data;
}
