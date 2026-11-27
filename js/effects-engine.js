// Creative effects. Pure pixel functions (no DOM) so they run in the image worker.
// An effect is stored on the image layer as adjustments.fx = { id, amount, ...params }
// and applied after the regular adjustments, so it stays editable and reversible.
import { boxBlur } from './filter-engine.js';

export const EFFECTS = [
  { id: 'sketch', params: { amount: 100 } },
  { id: 'cartoon', params: { amount: 100, levels: 6, edges: 60 } },
  { id: 'oil', params: { amount: 100, size: 40 } },
  { id: 'watercolor', params: { amount: 100, size: 50 } },
  { id: 'pixelate', params: { amount: 100, size: 30 } },
  { id: 'posterize', params: { amount: 100, levels: 5 } },
  { id: 'duotone', params: { amount: 100, color1: '#1b1464', color2: '#ffb347' } },
  { id: 'neon', params: { amount: 100, color1: '#00f0ff', color2: '#ff2fd0' } },
  { id: 'glitch', params: { amount: 100, size: 40 } },
  { id: 'halftone', params: { amount: 100, size: 30 } },
  { id: 'emboss', params: { amount: 100 } },
  { id: 'splash', params: { amount: 100, color1: '#e53935', size: 35 } },
  { id: 'lightleak', params: { amount: 70, color1: '#ff7a2f', size: 50 } },
  { id: 'focus', params: { amount: 100, size: 45 } },
  { id: 'invert', params: { amount: 100 } },
];

// Which params each effect exposes in the UI (amount is always shown).
export const EFFECT_CONTROLS = {
  cartoon: ['levels', 'edges'], oil: ['size'], watercolor: ['size'], pixelate: ['size'], posterize: ['levels'],
  duotone: ['color1', 'color2'], neon: ['color1', 'color2'], glitch: ['size'], halftone: ['size'],
  splash: ['color1', 'size'], lightleak: ['color1', 'size'], focus: ['size'],
};

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function hex(c) {
  const n = parseInt(String(c || '#000').replace('#', '').slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// --- resampling helpers (painterly effects run at a capped working size) ---
function downscale(src, w, h, maxSide) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  if (s >= 1) return { data: src, w, h, s: 1 };
  const nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
  const out = new Uint8ClampedArray(nw * nh * 4);
  const fx = w / nw, fy = h / nh;
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * w + xx) * 4; r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; n++;
      }
      const o = (y * nw + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return { data: out, w: nw, h: nh, s };
}
function upscaleInto(dst, w, h, small, sw, sh) {
  for (let y = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / h - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / w - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = small[(y0 * sw + x0) * 4 + c], b = small[(y0 * sw + x1) * 4 + c];
        const cc = small[(y1 * sw + x0) * 4 + c], d = small[(y1 * sw + x1) * 4 + c];
        dst[i + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (cc * (1 - tx) + d * tx) * ty;
      }
    }
  }
}
function atWorkingSize(data, w, h, maxSide, fn) {
  const d = downscale(data, w, h, maxSide);
  const out = fn(new Uint8ClampedArray(d.data), d.w, d.h);
  if (d.s === 1) { data.set(out); return; }
  upscaleInto(data, w, h, out, d.w, d.h);
}

function sobel(data, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) g[p] = lum(data[i], data[i + 1], data[i + 2]);
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    const gx = -g[p - w - 1] - 2 * g[p - 1] - g[p + w - 1] + g[p - w + 1] + 2 * g[p + 1] + g[p + w + 1];
    const gy = -g[p - w - 1] - 2 * g[p - w] - g[p - w + 1] + g[p + w - 1] + 2 * g[p + w] + g[p + w + 1];
    e[p] = Math.min(255, Math.sqrt(gx * gx + gy * gy) / 4);
  }
  return e;
}

// --- effects: each returns a new RGB result array (alpha untouched) ---
const FX = {
  sketch(d, w, h) {
    const out = new Uint8ClampedArray(d);
    const inv = new Uint8ClampedArray(d.length);
    for (let i = 0; i < d.length; i += 4) { const l = lum(d[i], d[i + 1], d[i + 2]); out[i] = out[i + 1] = out[i + 2] = l; inv[i] = inv[i + 1] = inv[i + 2] = 255 - l; inv[i + 3] = 255; }
    const bl = boxBlur(inv, w, h, Math.max(2, Math.max(w, h) * 0.006), 2);
    for (let i = 0; i < d.length; i += 4) {
      const base = out[i], blend = bl[i];
      const v = blend >= 255 ? 255 : Math.min(255, (base * 255) / (255 - blend)); // colour dodge
      out[i] = out[i + 1] = out[i + 2] = v * 0.96 + 4;
    }
    return out;
  },
  cartoon(d, w, h, p) {
    let res;
    atWorkingSize(d = new Uint8ClampedArray(d), w, h, 1400, (s, sw, sh) => {
      const bl = boxBlur(s, sw, sh, Math.max(1, Math.max(sw, sh) * 0.004), 2);
      const lv = Math.max(2, Math.round(p.levels || 6));
      const step = 255 / (lv - 1);
      const e = sobel(s, sw, sh);
      const thr = 255 - (p.edges ?? 60) * 2.2;
      for (let i = 0, q = 0; i < bl.length; i += 4, q++) {
        for (let c = 0; c < 3; c++) bl[i + c] = Math.round(bl[i + c] / step) * step;
        if (e[q] > thr) { bl[i] *= 0.15; bl[i + 1] *= 0.15; bl[i + 2] *= 0.15; }
      }
      return bl;
    });
    res = d;
    return res;
  },
  oil(d, w, h, p) {
    d = new Uint8ClampedArray(d);
    atWorkingSize(d, w, h, 1100, (s, sw, sh) => {
      const r = Math.max(1, Math.round(1 + (p.size ?? 40) / 100 * 5));
      const levels = 20;
      const out = new Uint8ClampedArray(s);
      const inten = new Uint8Array(sw * sh);
      for (let i = 0, q = 0; i < s.length; i += 4, q++) inten[q] = Math.min(levels - 1, (lum(s[i], s[i + 1], s[i + 2]) * levels / 256) | 0);
      const cnt = new Int32Array(levels), sr = new Int32Array(levels), sg = new Int32Array(levels), sb = new Int32Array(levels);
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        cnt.fill(0); sr.fill(0); sg.fill(0); sb.fill(0);
        for (let dy = -r; dy <= r; dy++) {
          const yy = Math.min(sh - 1, Math.max(0, y + dy));
          for (let dx = -r; dx <= r; dx++) {
            const xx = Math.min(sw - 1, Math.max(0, x + dx));
            const q = yy * sw + xx, k = inten[q], i = q * 4;
            cnt[k]++; sr[k] += s[i]; sg[k] += s[i + 1]; sb[k] += s[i + 2];
          }
        }
        let best = 0;
        for (let k = 1; k < levels; k++) if (cnt[k] > cnt[best]) best = k;
        const o = (y * sw + x) * 4;
        out[o] = sr[best] / cnt[best]; out[o + 1] = sg[best] / cnt[best]; out[o + 2] = sb[best] / cnt[best];
      }
      return out;
    });
    return d;
  },
  watercolor(d, w, h, p, seed) {
    d = new Uint8ClampedArray(d);
    atWorkingSize(d, w, h, 1200, (s, sw, sh) => {
      const r = Math.max(1, Math.max(sw, sh) * (0.002 + (p.size ?? 50) / 100 * 0.008));
      const bl = boxBlur(s, sw, sh, r, 2);
      const e = sobel(bl, sw, sh);
      const rand = rng(seed);
      for (let i = 0, q = 0; i < bl.length; i += 4, q++) {
        const paper = (rand() - 0.5) * 14;
        const edge = Math.min(1, e[q] / 90) * 0.35;
        for (let c = 0; c < 3; c++) {
          let v = Math.round(bl[i + c] / 32) * 32 * 0.55 + bl[i + c] * 0.45;
          v = v * (1 - edge) + 20 * edge;
          bl[i + c] = v * 0.92 + 255 * 0.08 + paper;
        }
      }
      return bl;
    });
    return d;
  },
  pixelate(d, w, h, p) {
    const out = new Uint8ClampedArray(d);
    const bs = Math.max(2, Math.round(Math.max(w, h) * (0.004 + (p.size ?? 30) / 100 * 0.05)));
    for (let by = 0; by < h; by += bs) for (let bx = 0; bx < w; bx += bs) {
      let r = 0, g = 0, b = 0, n = 0;
      const ey = Math.min(h, by + bs), ex = Math.min(w, bx + bs);
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      r /= n; g /= n; b /= n;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * w + x) * 4; out[i] = r; out[i + 1] = g; out[i + 2] = b; }
    }
    return out;
  },
  posterize(d, w, h, p) {
    const out = new Uint8ClampedArray(d);
    const lv = Math.max(2, Math.round(p.levels || 5)), step = 255 / (lv - 1);
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = Math.round(d[i + c] / step) * step;
    return out;
  },
  duotone(d, w, h, p) {
    const out = new Uint8ClampedArray(d);
    const a = hex(p.color1), b = hex(p.color2);
    for (let i = 0; i < d.length; i += 4) {
      const t = lum(d[i], d[i + 1], d[i + 2]) / 255;
      for (let c = 0; c < 3; c++) out[i + c] = a[c] + (b[c] - a[c]) * t;
    }
    return out;
  },
  neon(d, w, h, p) {
    const e = sobel(d, w, h);
    const a = hex(p.color1), b = hex(p.color2);
    const glow = new Uint8ClampedArray(d.length);
    for (let i = 0, q = 0; i < d.length; i += 4, q++) {
      const v = Math.min(1, e[q] / 70), t = (q % w) / w;
      for (let c = 0; c < 3; c++) glow[i + c] = (a[c] + (b[c] - a[c]) * t) * v;
      glow[i + 3] = 255;
    }
    const bl = boxBlur(glow, w, h, Math.max(2, Math.max(w, h) * 0.006), 2);
    const out = new Uint8ClampedArray(d);
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = d[i + c] * 0.18 + glow[i + c] + bl[i + c] * 1.6;
    return out;
  },
  glitch(d, w, h, p, seed) {
    const out = new Uint8ClampedArray(d);
    const amt = (p.size ?? 40) / 100;
    const shift = Math.max(1, Math.round(w * 0.012 * amt + 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      out[i] = d[(y * w + Math.min(w - 1, x + shift)) * 4];
      out[i + 2] = d[(y * w + Math.max(0, x - shift)) * 4 + 2];
    }
    const rand = rng(seed);
    const slices = Math.round(6 + amt * 18);
    for (let s = 0; s < slices; s++) {
      const y0 = Math.floor(rand() * h), sh = Math.max(1, Math.floor(rand() * h * 0.04));
      const off = Math.round((rand() - 0.5) * w * 0.12 * amt);
      for (let y = y0; y < Math.min(h, y0 + sh); y++) {
        const row = out.slice(y * w * 4, (y + 1) * w * 4);
        for (let x = 0; x < w; x++) {
          const sx = Math.min(w - 1, Math.max(0, x - off));
          const i = (y * w + x) * 4, j = sx * 4;
          out[i] = row[j]; out[i + 1] = row[j + 1]; out[i + 2] = row[j + 2];
        }
      }
    }
    for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; out[i] *= 0.9; out[i + 1] *= 0.9; out[i + 2] *= 0.9; }
    return out;
  },
  halftone(d, w, h, p) {
    const out = new Uint8ClampedArray(d.length);
    const cell = Math.max(3, Math.round(Math.max(w, h) * (0.004 + (p.size ?? 30) / 100 * 0.025)));
    for (let i = 0; i < out.length; i += 4) { out[i] = out[i + 1] = out[i + 2] = 255; out[i + 3] = d[i + 3]; }
    for (let by = 0; by < h; by += cell) for (let bx = 0; bx < w; bx += cell) {
      let l = 0, n = 0;
      for (let y = by; y < Math.min(h, by + cell); y++) for (let x = bx; x < Math.min(w, bx + cell); x++) { const i = (y * w + x) * 4; l += lum(d[i], d[i + 1], d[i + 2]); n++; }
      const rad = (1 - l / n / 255) * cell * 0.72;
      const cx = bx + cell / 2, cy = by + cell / 2;
      for (let y = by; y < Math.min(h, by + cell); y++) for (let x = bx; x < Math.min(w, bx + cell); x++) {
        const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const cov = Math.min(1, Math.max(0, rad - dd + 0.5));
        const i = (y * w + x) * 4; const v = 255 * (1 - cov) + 20 * cov;
        out[i] = out[i + 1] = out[i + 2] = v;
      }
    }
    return out;
  },
  emboss(d, w, h) {
    const out = new Uint8ClampedArray(d);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4, a = ((y - 1) * w + x - 1) * 4, b = ((y + 1) * w + x + 1) * 4;
      const v = 128 + (lum(d[b], d[b + 1], d[b + 2]) - lum(d[a], d[a + 1], d[a + 2])) * 1.4;
      out[i] = out[i + 1] = out[i + 2] = v;
    }
    return out;
  },
  splash(d, w, h, p) {
    const out = new Uint8ClampedArray(d);
    const [tr, tg, tb] = hex(p.color1);
    const th = hue(tr, tg, tb);
    const tol = 10 + (p.size ?? 35) / 100 * 70;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const s = mx ? (mx - mn) / mx : 0;
      let dh = Math.abs(hue(r, g, b) - th); dh = Math.min(dh, 360 - dh);
      const keep = s > 0.18 ? Math.max(0, Math.min(1, (tol - dh) / 12)) : 0;
      const l = lum(r, g, b);
      out[i] = l + (r - l) * keep; out[i + 1] = l + (g - l) * keep; out[i + 2] = l + (b - l) * keep;
    }
    return out;
  },
  lightleak(d, w, h, p) {
    const out = new Uint8ClampedArray(d);
    const [lr, lg, lb] = hex(p.color1);
    const rad = Math.max(w, h) * (0.4 + (p.size ?? 50) / 100 * 0.9);
    const cx = w * 0.95, cy = h * 0.05;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / rad) ** 1.6;
      const i = (y * w + x) * 4;
      out[i] = d[i] + (255 - d[i]) * t * (lr / 255); out[i + 1] = d[i + 1] + (255 - d[i + 1]) * t * (lg / 255); out[i + 2] = d[i + 2] + (255 - d[i + 2]) * t * (lb / 255);
    }
    return out;
  },
  focus(d, w, h, p) {
    const bl = boxBlur(d, w, h, Math.max(2, Math.max(w, h) * 0.012), 3);
    const out = new Uint8ClampedArray(d);
    const r0 = 0.15 + (p.size ?? 45) / 100 * 0.5;
    const cx = w / 2, cy = h / 2, md = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dd = Math.hypot(x - cx, y - cy) / md;
      const t = Math.min(1, Math.max(0, (dd - r0) / 0.25));
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = d[i + c] + (bl[i + c] - d[i + c]) * t;
    }
    return out;
  },
  invert(d) {
    const out = new Uint8ClampedArray(d);
    for (let i = 0; i < d.length; i += 4) { out[i] = 255 - d[i]; out[i + 1] = 255 - d[i + 1]; out[i + 2] = 255 - d[i + 2]; }
    return out;
  },
};

function hue(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
  if (!c) return 0;
  let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** Apply an effect in place. */
export function applyEffect(data, w, h, fx, seed = 1) {
  if (!fx || !fx.id || !FX[fx.id]) return;
  const amt = Math.max(0, Math.min(1, (fx.amount ?? 100) / 100));
  if (!amt) return;
  const res = FX[fx.id](data, w, h, fx, seed);
  if (amt >= 1) { for (let i = 0; i < data.length; i += 4) { data[i] = res[i]; data[i + 1] = res[i + 1]; data[i + 2] = res[i + 2]; } }
  else for (let i = 0; i < data.length; i += 4) {
    data[i] += (res[i] - data[i]) * amt; data[i + 1] += (res[i + 1] - data[i + 1]) * amt; data[i + 2] += (res[i + 2] - data[i + 2]) * amt;
  }
}
