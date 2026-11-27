// Rendering: the document renderer (shared by editor and export) and the
// interactive Stage (viewport, zoom/pan, selection overlay).
import { deg2rad, clamp } from './utils.js';
import { assets } from './asset-store.js';
import { drawText, syncTextBox } from './text-engine.js';
import { drawShape } from './shape-engine.js';
import { getPreview } from './image-processor.js';
import { layerCorners, localToDoc } from './layer-manager.js';

/**
 * Draws a document. The context transform must already map document units.
 * opts: { transparent, compare, displayScale, processed: Map<layerId, canvas> }
 */
export function renderDoc(ctx, doc, opts = {}) {
  if (!opts.transparent && doc.background.type === 'color') {
    ctx.fillStyle = doc.background.color;
    ctx.fillRect(0, 0, doc.width, doc.height);
  }
  for (const l of doc.layers) drawLayer(ctx, l, opts);
}

export function drawLayer(ctx, l, opts = {}) {
  if (!l.visible || l.opacity <= 0) return;
  if (l.type === 'text') syncTextBox(l);
  ctx.save();
  ctx.globalAlpha = clamp(l.opacity, 0, 1);
  ctx.globalCompositeOperation = l.blend || 'source-over';
  ctx.translate(l.x, l.y);
  if (l.rotation) ctx.rotate(deg2rad(l.rotation));
  if (l.flipX || l.flipY) ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
  if (l.type === 'image') drawImageLayer(ctx, l, opts);
  else if (l.type === 'text') drawText(ctx, l);
  else if (l.type === 'shape') drawShape(ctx, l);
  ctx.restore();
}

function drawImageLayer(ctx, l, opts) {
  const a = assets.get(l.assetId);
  if (!a?.source) {
    ctx.fillStyle = 'rgba(128,128,128,.35)';
    ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
    return;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let src = null;
  if (opts.processed) src = opts.processed.get(l.id) || null;
  else if (!opts.compare) src = getPreview(l, a, Math.max(l.w, l.h) * (opts.displayScale || 1));
  if (src) ctx.drawImage(src, -l.w / 2, -l.h / 2, l.w, l.h);
  else {
    const c = l.crop;
    ctx.drawImage(a.source, c.x, c.y, c.w, c.h, -l.w / 2, -l.h / 2, l.w, l.h);
  }
}

/** Renders a single layer into a small thumbnail canvas. */
export function renderLayerThumb(canvas, l) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const s = Math.min((W - 4) / l.w, (H - 4) / l.h);
  ctx.translate(W / 2, H / 2);
  ctx.scale(s, s);
  ctx.translate(-l.x, -l.y);
  drawLayer(ctx, { ...l, visible: true, opacity: 1, blend: 'source-over', rotation: 0 }, { displayScale: s });
}

// ------------------------------------------------------------------

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = { zoom: 1, x: 0, y: 0 };
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.guides = [];
    this.hoverId = null;
    this.doc = null;
    this.selectedId = null;
    this.compare = false;
    this._raf = 0;
    this.onViewChange = null;
    this.colors = {};
    this.readColors();
    this.autoFit = true;
    new ResizeObserver(() => {
      const oldW = this.cssW, oldH = this.cssH;
      this.resize();
      if (this.doc && this.autoFit) this.fit();
      else if (oldW) { this.view.x += (this.cssW - oldW) / 2; this.view.y += (this.cssH - oldH) / 2; }
      this.render();
    }).observe(canvas.parentElement);
  }

  readColors() {
    const cs = getComputedStyle(document.documentElement);
    this.colors = {
      stage: cs.getPropertyValue('--stage-bg').trim() || '#0e0f13',
      accent: cs.getPropertyValue('--accent').trim() || '#ff6b4a',
      guide: cs.getPropertyValue('--guide').trim() || '#ff3d9a',
    };
    this._checker = null;
  }

  get handleSize() { return matchMedia('(pointer: coarse)').matches ? 22 : 12; }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, r.width); this.cssH = Math.max(1, r.height);
    const w = Math.round(this.cssW * this.dpr), h = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.canvas.style.width = this.cssW + 'px';
      this.canvas.style.height = this.cssH + 'px';
    }
  }

  setDoc(doc) { this.doc = doc; }

  fit() {
    if (!this.doc) return;
    this.resize();
    const pad = this.cssW < 600 ? 16 : 48;
    const z = Math.min((this.cssW - pad * 2) / this.doc.width, (this.cssH - pad * 2) / this.doc.height);
    this.view.zoom = clamp(z, 0.01, 32);
    this.view.x = (this.cssW - this.doc.width * this.view.zoom) / 2;
    this.view.y = (this.cssH - this.doc.height * this.view.zoom) / 2;
    this.autoFit = true;
    this.viewChanged();
  }

  zoomTo(z, center = { x: this.cssW / 2, y: this.cssH / 2 }) {
    z = clamp(z, 0.01, 32);
    const d = this.toDoc(center);
    this.view.zoom = z;
    this.view.x = center.x - d.x * z;
    this.view.y = center.y - d.y * z;
    this.autoFit = false;
    this.viewChanged();
  }

  zoomBy(f, center) { this.zoomTo(this.view.zoom * f, center); }

  panBy(dx, dy) { this.view.x += dx; this.view.y += dy; this.autoFit = false; this.viewChanged(); }

  viewChanged() { this.onViewChange?.(this.view); this.requestRender(); }

  toDoc(p) { return { x: (p.x - this.view.x) / this.view.zoom, y: (p.y - this.view.y) / this.view.zoom }; }
  toScreen(p) { return { x: p.x * this.view.zoom + this.view.x, y: p.y * this.view.zoom + this.view.y }; }

  requestRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
  }

  checker() {
    if (this._checker) return this._checker;
    const c = document.createElement('canvas');
    const s = 8 * this.dpr;
    c.width = c.height = s * 2;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, s * 2, s * 2);
    x.fillStyle = '#d9dce3'; x.fillRect(0, 0, s, s); x.fillRect(s, s, s, s);
    this._checker = this.ctx.createPattern(c, 'repeat');
    return this._checker;
  }

  /** Screen positions of the selection handles of a layer. */
  handlesFor(l) {
    const z = this.view.zoom;
    const hw = l.w / 2, hh = l.h / 2;
    const pts = {
      nw: { x: -hw, y: -hh }, ne: { x: hw, y: -hh }, se: { x: hw, y: hh }, sw: { x: -hw, y: hh },
    };
    if (l.type !== 'text') Object.assign(pts, { n: { x: 0, y: -hh }, e: { x: hw, y: 0 }, s: { x: 0, y: hh }, w: { x: -hw, y: 0 } });
    if (l.type === 'shape' && l.shape === 'line') { delete pts.n; delete pts.s; delete pts.nw; delete pts.ne; delete pts.se; delete pts.sw; }
    const out = {};
    for (const [k, p] of Object.entries(pts)) out[k] = this.toScreen(localToDoc(p, l));
    const rotOffset = (28 + this.handleSize) / z;
    out.rot = this.toScreen(localToDoc({ x: 0, y: (l.type === 'shape' && l.shape === 'line' ? -Math.max(hh, 0) : -hh) - rotOffset }, l));
    return out;
  }

  render() {
    const { ctx, dpr, view, doc } = this;
    if (!doc) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.colors.stage;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Page with drop shadow
    const sx = view.x * dpr, sy = view.y * dpr, sw = doc.width * view.zoom * dpr, sh = doc.height * view.zoom * dpr;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 30 * dpr;
    ctx.shadowOffsetY = 6 * dpr;
    ctx.fillStyle = doc.background.type === 'color' ? doc.background.color : '#ffffff';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.restore();
    if (doc.background.type !== 'color') {
      ctx.fillStyle = this.checker();
      ctx.fillRect(sx, sy, sw, sh);
    }

    ctx.save();
    ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
    ctx.setTransform(dpr * view.zoom, 0, 0, dpr * view.zoom, dpr * view.x, dpr * view.y);
    renderDoc(ctx, doc, { transparent: true, compare: this.compare, displayScale: view.zoom * dpr });
    ctx.restore();

    // Overlays in CSS pixel space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hover = this.hoverId && this.hoverId !== this.selectedId ? doc.layers.find((l) => l.id === this.hoverId) : null;
    if (hover) this.outline(hover, 1, 0.6);
    const sel = this.selectedId ? doc.layers.find((l) => l.id === this.selectedId) : null;
    if (sel && sel.visible && !this.hideHandles) this.drawSelection(sel);
    if (this.guides.length) {
      ctx.save();
      ctx.strokeStyle = this.colors.guide;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (const g of this.guides) {
        ctx.beginPath();
        if (g.axis === 'x') { const s = this.toScreen({ x: g.pos, y: 0 }); ctx.moveTo(s.x, 0); ctx.lineTo(s.x, this.cssH); }
        else { const s = this.toScreen({ x: 0, y: g.pos }); ctx.moveTo(0, s.y); ctx.lineTo(this.cssW, s.y); }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  outline(l, width = 1.5, alpha = 1) {
    const { ctx } = this;
    const c = layerCorners(l).map((p) => this.toScreen(p));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = this.colors.accent;
    ctx.lineWidth = width;
    ctx.beginPath();
    c.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  drawSelection(l) {
    const { ctx } = this;
    this.outline(l, 1.5);
    if (l.locked) {
      // lock badge
      const c = this.toScreen(localToDoc({ x: l.w / 2, y: -l.h / 2 }, l));
      ctx.save();
      ctx.fillStyle = this.colors.accent;
      ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(c.x - 4, c.y - 1, 8, 6);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(c.x, c.y - 2, 3, Math.PI, 0); ctx.stroke();
      ctx.restore();
      return;
    }
    const hs = this.handleSize;
    const H = this.handlesFor(l);
    const top = H.n || this.toScreen(localToDoc({ x: 0, y: -l.h / 2 }, l));
    ctx.save();
    ctx.strokeStyle = this.colors.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(H.rot.x, H.rot.y); ctx.stroke();
    for (const [k, p] of Object.entries(H)) {
      ctx.beginPath();
      if (k === 'rot') {
        ctx.fillStyle = this.colors.accent;
        ctx.arc(p.x, p.y, hs / 2 + 1, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, hs / 4 + 1, -Math.PI * 0.9, Math.PI * 0.6); ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = this.colors.accent;
        ctx.lineWidth = 1.5;
        const s = k.length === 1 ? hs * 0.8 : hs;
        ctx.rect(p.x - s / 2, p.y - s / 2, s, s);
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  hitHandle(l, p) {
    if (!l || l.locked || !l.visible) return null;
    const H = this.handlesFor(l);
    const r = this.handleSize * 0.9;
    let best = null, bd = Infinity;
    for (const [k, q] of Object.entries(H)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= r && d < bd) { best = k; bd = d; }
    }
    return best;
  }
}
