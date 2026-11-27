// Module worker: runs the adjustment pipeline off the main thread.
import { processImageData } from '../js/filter-engine.js';

self.onmessage = (e) => {
  const { id, w, h, buffer, adj, seed } = e.data;
  try {
    const data = new Uint8ClampedArray(buffer);
    processImageData(data, w, h, adj, seed);
    self.postMessage({ id, w, h, buffer: data.buffer }, [data.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
