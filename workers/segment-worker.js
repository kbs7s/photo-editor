// Runs the U^2-Net (small) model with ONNX Runtime Web (WebAssembly) to find
// the main subject of a photo. Everything stays on the device.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';

const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
let session = null;

async function load() {
  if (session) return session;
  ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const res = await fetch(new URL('../models/u2netp.onnx', import.meta.url));
  if (!res.ok) throw new Error('model-unavailable');
  const buf = await res.arrayBuffer();
  session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return session;
}

self.onmessage = async (e) => {
  const { id, type, pixels } = e.data;
  try {
    if (type === 'warm') { await load(); self.postMessage({ id, ok: true }); return; }
    const s = await load();
    // pixels: RGBA SIZE×SIZE
    let max = 1;
    for (let i = 0; i < pixels.length; i += 4) max = Math.max(max, pixels[i], pixels[i + 1], pixels[i + 2]);
    const n = SIZE * SIZE;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) input[c * n + i] = (pixels[i * 4 + c] / max - MEAN[c]) / STD[c];
    }
    const feeds = { [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) };
    const out = await s.run(feeds);
    const d = out[s.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { if (d[i] < lo) lo = d[i]; if (d[i] > hi) hi = d[i]; }
    const mask = new Uint8ClampedArray(n);
    const r = hi - lo || 1;
    for (let i = 0; i < n; i++) mask[i] = ((d[i] - lo) / r) * 255;
    self.postMessage({ id, ok: true, mask }, [mask.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
