// Pixel helpers for retouching. inpaint() fills masked pixels smoothly from
// their surroundings (push–pull pyramid), which removes spots and blemishes.

/**
 * d: RGBA pixels (modified in place), hole: 0..1 per pixel (1 = replace), w×h.
 */
export function inpaint(d, hole, w, h) {
  const n = w * h;
  const C0 = new Float32Array(n * 3), A0 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const known = hole[i] < 0.02 ? 1 : 0;
    A0[i] = known;
    C0[i * 3] = d[i * 4]; C0[i * 3 + 1] = d[i * 4 + 1]; C0[i * 3 + 2] = d[i * 4 + 2];
  }
  const levels = [{ W: w, H: h, C: C0, A: A0 }];
  // push: average known pixels into coarser levels
  while (true) {
    const { W, H, C, A } = levels[levels.length - 1];
    if (W <= 1 && H <= 1) break;
    const nw = Math.max(1, Math.ceil(W / 2)), nh = Math.max(1, Math.ceil(H / 2));
    const Cn = new Float32Array(nw * nh * 3), An = new Float32Array(nw * nh);
    let missing = false;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let sa = 0, sr = 0, sg = 0, sb = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const fx = x * 2 + dx, fy = y * 2 + dy;
        if (fx >= W || fy >= H) continue;
        const j = fy * W + fx, a = A[j];
        sa += a; sr += C[j * 3] * a; sg += C[j * 3 + 1] * a; sb += C[j * 3 + 2] * a;
      }
      const o = y * nw + x;
      if (sa > 0) { Cn[o * 3] = sr / sa; Cn[o * 3 + 1] = sg / sa; Cn[o * 3 + 2] = sb / sa; } else missing = true;
      An[o] = Math.min(1, sa);
    }
    levels.push({ W: nw, H: nh, C: Cn, A: An });
    if (!missing && levels.length > 3) break;
  }
  // pull: fill uncertain pixels from the coarser level (bilinear)
  for (let li = levels.length - 2; li >= 0; li--) {
    const f = levels[li], c = levels[li + 1];
    for (let y = 0; y < f.H; y++) {
      const cy = Math.min(c.H - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const y0 = Math.floor(cy), y1 = Math.min(c.H - 1, y0 + 1), ty = cy - y0;
      for (let x = 0; x < f.W; x++) {
        const i = y * f.W + x, a = f.A[i];
        if (a >= 1) continue;
        const cx = Math.min(c.W - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const x0 = Math.floor(cx), x1 = Math.min(c.W - 1, x0 + 1), tx = cx - x0;
        for (let ch = 0; ch < 3; ch++) {
          const v = (c.C[(y0 * c.W + x0) * 3 + ch] * (1 - tx) + c.C[(y0 * c.W + x1) * 3 + ch] * tx) * (1 - ty)
            + (c.C[(y1 * c.W + x0) * 3 + ch] * (1 - tx) + c.C[(y1 * c.W + x1) * 3 + ch] * tx) * ty;
          f.C[i * 3 + ch] = a * f.C[i * 3 + ch] + (1 - a) * v;
        }
        f.A[i] = 1;
      }
    }
  }
  // blend back with a touch of grain so the patch does not look plastic
  for (let i = 0; i < n; i++) {
    const t = hole[i];
    if (t <= 0) continue;
    const g = (Math.random() - 0.5) * 6 * t;
    d[i * 4] = d[i * 4] * (1 - t) + (C0[i * 3] + g) * t;
    d[i * 4 + 1] = d[i * 4 + 1] * (1 - t) + (C0[i * 3 + 1] + g) * t;
    d[i * 4 + 2] = d[i * 4 + 2] * (1 - t) + (C0[i * 3 + 2] + g) * t;
  }
}
