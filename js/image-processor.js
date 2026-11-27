// Runs adjustments for image layers, off the main thread when possible.
// Keeps one preview per layer at a resolution that matches the current zoom,
// and renders the full-resolution result on demand for export.
import { processImageData, isNeutral, adjKey } from './filter-engine.js';
import { bus } from './state.js';

let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (worker === false) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../workers/image-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.error) p.reject(new Error(e.data.error));
      else p.resolve(new Uint8ClampedArray(e.data.buffer));
    };
    worker.onerror = (e) => {
      console.warn('Image worker failed, using main thread', e.message);
      e.preventDefault?.();
      worker = false;
      for (const [, p] of pending) p.fallback();
      pending.clear();
    };
  } catch {
    worker = false;
  }
  return worker || null;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function runPixels(imageData, adj, seed) {
  const { width: w, height: h } = imageData;
  const sync = () => { processImageData(imageData.data, w, h, adj, seed); return imageData.data; };
  const wk = getWorker();
  if (!wk) return Promise.resolve(sync());
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const copy = new Uint8ClampedArray(imageData.data); // keep original for fallback
    pending.set(id, { resolve, reject, fallback: () => resolve(sync()) });
    wk.postMessage({ id, w, h, buffer: copy.buffer, adj, seed }, [copy.buffer]);
  });
}

/** Render cropped source at a given scale and apply adjustments. Returns a canvas. */
export async function renderProcessed(layer, asset, res) {
  const c = layer.crop;
  const w = Math.max(1, Math.round(c.w * res));
  const h = Math.max(1, Math.round(c.h * res));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(asset.source, c.x, c.y, c.w, c.h, 0, 0, w, h);
  if (isNeutral(layer.adjustments)) return canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const out = await runPixels(img, { ...layer.adjustments }, hashSeed(layer.id));
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const BUCKETS = [600, 1000, 1600, 2400, 3200, 4096];
const cache = new Map(); // layerId -> { key, canvas, running, next }

function previewKey(layer, asset, res) {
  const c = layer.crop;
  return `${asset.id}|${c.x},${c.y},${c.w},${c.h}|${adjKey(layer.adjustments)}|${res.toFixed(4)}`;
}

/**
 * Returns a processed preview canvas (possibly slightly stale while a newer
 * one is being computed) or null when the raw image should be drawn.
 */
export function getPreview(layer, asset, displayPx) {
  if (isNeutral(layer.adjustments)) return null;
  const longest = Math.max(layer.crop.w, layer.crop.h);
  const target = BUCKETS.find((b) => b >= displayPx) || BUCKETS[BUCKETS.length - 1];
  const res = Math.min(1, target / longest);
  const key = previewKey(layer, asset, res);
  let entry = cache.get(layer.id);
  if (!entry) { entry = { key: null, canvas: null, running: null, next: null }; cache.set(layer.id, entry); }
  if (entry.key === key) return entry.canvas;
  if (entry.running !== key) {
    const snapshot = JSON.parse(JSON.stringify(layer));
    if (entry.running) entry.next = { key, snapshot, asset, res };
    else start(entry, { key, snapshot, asset, res });
  }
  return entry.canvas;
}

function start(entry, job) {
  entry.running = job.key;
  renderProcessed(job.snapshot, job.asset, job.res)
    .then((canvas) => { entry.canvas = canvas; entry.key = job.key; })
    .catch((e) => console.error(e))
    .finally(() => {
      entry.running = null;
      const n = entry.next; entry.next = null;
      if (n && n.key !== entry.key) start(entry, n);
      bus.emit('render');
    });
}

/** Full-quality processing for export at the scale actually needed. */
export async function processForExport(layer, asset, neededRes = 1) {
  return renderProcessed(layer, asset, Math.min(1, Math.max(0.01, neededRes)));
}

export function clearPreviewCache() { cache.clear(); }
