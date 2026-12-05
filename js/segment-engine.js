// Automatic subject / background separation, fully on the device.
// A small neural network (U^2-Net small, 4.4 MB) runs in a worker with ONNX
// Runtime Web; its coarse mask is refined with a guided filter that follows
// the photo's own edges. The model files download once and are kept for offline use.

const SIZE = 320;
const MODEL_URLS = ['models/u2netp.onnx', 'vendor/ort/ort-wasm-simd-threaded.wasm', 'vendor/ort/ort-wasm-simd-threaded.mjs', 'vendor/ort/ort.wasm.min.mjs'];
export const MODEL_DOWNLOAD_MB = 16;

let worker = null;
let seq = 0;
const pending = new Map();
const probCache = new Map(); // assetId -> 320×320 probability canvas

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/segment-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error));
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'worker-failed'));
    pending.clear();
    worker = null;
  };
  return worker;
}

function call(msg, transfer = []) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, ...msg }, transfer);
  });
}

/** True when the model is already stored on this device (so it works offline). */
export async function modelIsCached() {
  try {
    if (!('caches' in self)) return false;
    for (const u of MODEL_URLS) if (!(await caches.match(new URL(u, location.href).href, { ignoreSearch: true }))) return false;
    return true;
  } catch { return false; }
}

/** 320×320 canvas whose alpha is the subject probability. */
export async function subjectProbability(asset) {
  if (probCache.has(asset.id)) return probCache.get(asset.id);
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(asset.source, 0, 0, SIZE, SIZE);
  const pixels = x.getImageData(0, 0, SIZE, SIZE).data;
  const { mask } = await call({ type: 'run', pixels }, [pixels.buffer]);
  const img = x.createImageData(SIZE, SIZE);
  for (let i = 0; i < mask.length; i++) { const j = i * 4; img.data[j] = img.data[j + 1] = img.data[j + 2] = 255; img.data[j + 3] = mask[i]; }
  x.clearRect(0, 0, SIZE, SIZE);
  x.putImageData(img, 0, 0);
  if (probCache.size > 6) probCache.delete(probCache.keys().next().value);
  probCache.set(asset.id, c);
  return c;
}

// ---- refinement ----
function boxBlur1(src, w, h, r) {
  // separable box filter using running sums
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) s += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = s / (2 * r + 1);
      s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (2 * r + 1);
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/** Guided filter (He et al.): smooths p while keeping the edges of guide I. */
function guidedFilter(I, p, w, h, r, eps) {
  const n = w * h;
  const Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = boxBlur1(I, w, h, r), mp = boxBlur1(p, w, h, r), mIp = boxBlur1(Ip, w, h, r), mII = boxBlur1(II, w, h, r);
  const A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const cov = mIp[i] - mI[i] * mp[i], v = mII[i] - mI[i] * mI[i];
    A[i] = cov / (v + eps); B[i] = mp[i] - A[i] * mI[i];
  }
  const mA = boxBlur1(A, w, h, r), mB = boxBlur1(B, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = mA[i] * I[i] + mB[i];
  return q;
}

const WORK = 1024;

/**
 * Builds the final mask (white with alpha) covering the whole source image at
 * w×h. opts: { followEdges, shift (-50..50), softness (0..100), invert }
 */
export function refineMask(asset, prob, outW, outH, { followEdges = true, shift = 0, softness = 30, invert = false } = {}) {
  const k = Math.min(1, WORK / Math.max(asset.width, asset.height));
  const w = Math.max(1, Math.round(asset.width * k)), h = Math.max(1, Math.round(asset.height * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(prob, 0, 0, w, h);
  const pd = x.getImageData(0, 0, w, h).data;
  const n = w * h;
  let p = new Float32Array(n);
  for (let i = 0; i < n; i++) p[i] = pd[i * 4 + 3] / 255;
  if (followEdges) {
    x.clearRect(0, 0, w, h);
    x.drawImage(asset.source, 0, 0, w, h);
    const id = x.getImageData(0, 0, w, h).data;
    const I = new Float32Array(n);
    for (let i = 0; i < n; i++) I[i] = (0.299 * id[i * 4] + 0.587 * id[i * 4 + 1] + 0.114 * id[i * 4 + 2]) / 255;
    const r = Math.max(2, Math.round(Math.max(w, h) / 200));
    p = guidedFilter(I, p, w, h, r, 1e-3);
  }
  // levels: centre moves with shift, width grows with softness
  const width = 0.04 + (softness / 100) * 0.6;
  const centre = 0.5 - shift / 100 * 0.45;
  const lo = centre - width / 2, hi = centre + width / 2;
  const out = x.createImageData(w, h);
  for (let i = 0; i < n; i++) {
    let a = (p[i] - lo) / (hi - lo);
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    a = a * a * (3 - 2 * a); // smoothstep
    if (invert) a = 1 - a;
    const j = i * 4;
    out.data[j] = out.data[j + 1] = out.data[j + 2] = 255;
    out.data[j + 3] = a * 255;
  }
  x.clearRect(0, 0, w, h);
  x.putImageData(out, 0, 0);
  if (outW === w && outH === h) return c;
  const f = document.createElement('canvas');
  f.width = outW; f.height = outH;
  const fx = f.getContext('2d');
  fx.imageSmoothingQuality = 'high';
  fx.drawImage(c, 0, 0, outW, outH);
  return f;
}
