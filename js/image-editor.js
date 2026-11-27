// Image-level and canvas-level editing dialogs: crop (with aspect presets),
// canvas size, image resize, rotate/flip the whole design.
import { state, selectedLayer } from './state.js';
import { stage, commit, select } from './editor.js';
import { assets } from './asset-store.js';
import { modal, Binder, toggle } from './ui-manager.js';
import { h, clamp, deg2rad } from './utils.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import { resizeCanvas, scaleDoc, rotateDoc90, flipDoc, layerAABB } from './layer-manager.js';

const RATIOS = [
  { id: 'free', r: 0 }, { id: 'original', r: -1 },
  { id: '1:1', r: 1 }, { id: '4:5', r: 4 / 5 }, { id: '3:4', r: 3 / 4 }, { id: '2:3', r: 2 / 3 },
  { id: '9:16', r: 9 / 16 }, { id: '16:9', r: 16 / 9 }, { id: '3:2', r: 3 / 2 }, { id: '4:3', r: 4 / 3 }, { id: '5:4', r: 5 / 4 },
];

export async function openCropDialog(layer = selectedLayer()) {
  if (!layer || layer.type !== 'image') return;
  const asset = assets.get(layer.assetId);
  if (!asset) return;
  const iw = asset.width, ih = asset.height;
  let crop = { ...layer.crop };
  let ratio = 0;
  const b = layerAABB(layer);
  const coversCanvas = state.doc.layers.length === 1 ||
    (Math.abs(b.w - state.doc.width) < 2 && Math.abs(b.h - state.doc.height) < 2);
  const isCell = !!layer.cell;
  const opts = { fitCanvas: coversCanvas && !isCell };
  if (isCell) ratio = layer.w / layer.h; // collage cell: the frame stays, only the framing changes

  const canvas = h('canvas', { class: 'crop-canvas' });
  const wrap = h('div', { class: 'crop-wrap' }, canvas);
  const sizeLabel = h('span', { class: 'crop-size' });
  const ctx = canvas.getContext('2d');
  let k = 1, ox = 0, oy = 0, dpr = 1;

  const layout = () => {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(3, devicePixelRatio || 1);
    const cw = Math.max(50, r.width), ch = Math.max(50, r.height);
    canvas.width = cw * dpr; canvas.height = ch * dpr;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    const pad = 18;
    k = Math.min((cw - pad * 2) / iw, (ch - pad * 2) / ih);
    ox = (cw - iw * k) / 2; oy = (ch - ih * k) / 2;
    draw();
  };

  const toScreen = (x, y) => ({ x: ox + x * k, y: oy + y * k });
  const handles = () => {
    const a = toScreen(crop.x, crop.y), z = toScreen(crop.x + crop.w, crop.y + crop.h);
    const mx = (a.x + z.x) / 2, my = (a.y + z.y) / 2;
    const hs = { nw: [a.x, a.y], ne: [z.x, a.y], se: [z.x, z.y], sw: [a.x, z.y] };
    if (!ratio) Object.assign(hs, { n: [mx, a.y], e: [z.x, my], s: [mx, z.y], w: [a.x, my] });
    return hs;
  };

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(asset.source, ox, oy, iw * k, ih * k);
    const a = toScreen(crop.x, crop.y);
    const w = crop.w * k, hh = crop.h * k;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath();
    ctx.rect(ox, oy, iw * k, ih * k);
    ctx.rect(a.x, a.y, w, hh);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 3; i++) {
      ctx.moveTo(a.x + (w * i) / 3, a.y); ctx.lineTo(a.x + (w * i) / 3, a.y + hh);
      ctx.moveTo(a.x, a.y + (hh * i) / 3); ctx.lineTo(a.x + w, a.y + (hh * i) / 3);
    }
    ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.strokeRect(a.x, a.y, w, hh);
    ctx.fillStyle = '#fff';
    for (const [x, y] of Object.values(handles())) {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
    sizeLabel.textContent = `${Math.round(crop.w)} × ${Math.round(crop.h)} px`;
  }

  function setRatio(r) {
    ratio = r === -1 ? iw / ih : r;
    if (ratio) {
      const cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
      // largest rectangle of this ratio that fits the image, centred on the current crop
      let w = iw, hh = w / ratio;
      if (hh > ih) { hh = ih; w = hh * ratio; }
      crop = { x: clamp(cx - w / 2, 0, iw - w), y: clamp(cy - hh / 2, 0, ih - hh), w, h: hh };
    }
    draw();
  }

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const hit = Object.entries(handles()).find(([, [x, y]]) => Math.hypot(x - p.x, y - p.y) < (e.pointerType === 'touch' ? 24 : 14));
    const a = toScreen(crop.x, crop.y);
    if (hit) drag = { type: hit[0], start: { ...crop } };
    else if (p.x >= a.x && p.y >= a.y && p.x <= a.x + crop.w * k && p.y <= a.y + crop.h * k) drag = { type: 'move', start: { ...crop }, p };
    else drag = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = canvas.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const ix = clamp((p.x - ox) / k, 0, iw), iy = clamp((p.y - oy) / k, 0, ih);
    const s = drag.start;
    if (drag.type === 'move') {
      const dx = (p.x - drag.p.x) / k, dy = (p.y - drag.p.y) / k;
      crop.x = clamp(s.x + dx, 0, iw - s.w);
      crop.y = clamp(s.y + dy, 0, ih - s.h);
    } else {
      const t = drag.type;
      let x0 = s.x, y0 = s.y, x1 = s.x + s.w, y1 = s.y + s.h;
      if (t.includes('w')) x0 = Math.min(ix, x1 - 8);
      if (t.includes('e')) x1 = Math.max(ix, x0 + 8);
      if (t.includes('n')) y0 = Math.min(iy, y1 - 8);
      if (t.includes('s')) y1 = Math.max(iy, y0 + 8);
      if (ratio && t.length === 2) {
        // anchor at opposite corner
        const ax = t.includes('w') ? s.x + s.w : s.x;
        const ay = t.includes('n') ? s.y + s.h : s.y;
        let w = Math.abs((t.includes('w') ? x0 : x1) - ax);
        let hh = Math.abs((t.includes('n') ? y0 : y1) - ay);
        if (w / hh > ratio) w = hh * ratio; else hh = w / ratio;
        const maxW = t.includes('w') ? ax : iw - ax;
        const maxH = t.includes('n') ? ay : ih - ay;
        if (w > maxW) { w = maxW; hh = w / ratio; }
        if (hh > maxH) { hh = maxH; w = hh * ratio; }
        x0 = t.includes('w') ? ax - w : ax; x1 = x0 + w;
        y0 = t.includes('n') ? ay - hh : ay; y1 = y0 + hh;
      }
      crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    draw();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });

  const chips = h('div', { class: 'chips' }, RATIOS.map((rr) => {
    const b = h('button', { class: `chip ${rr.id === 'free' ? 'active' : ''}`, onclick: () => {
      chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      b.classList.add('active');
      setRatio(rr.r);
    } }, rr.id === 'free' ? t('free') : rr.id === 'original' ? t('original') : rr.id);
    return b;
  }));

  const binder = new Binder();
  const body = h('div', { class: 'crop-dialog' },
    wrap,
    isCell ? h('div', { class: 'crop-tools' }, h('p', { class: 'muted small' }, t('cellCropHint')), sizeLabel) : h('div', { class: 'crop-tools' },
      chips,
      h('div', { class: 'crop-row' },
        sizeLabel,
        h('button', { class: 'btn btn-sm', onclick: () => { if (ratio) { ratio = 1 / ratio; setRatio(ratio); } else { crop = { x: 0, y: 0, w: iw, h: ih }; draw(); } } }, icon('rotR', 16), t('swapRatio')),
        h('button', { class: 'btn btn-sm', onclick: () => { crop = { x: 0, y: 0, w: iw, h: ih }; if (ratio) setRatio(ratio); else draw(); } }, icon('reset', 16), t('reset'))),
      toggle(binder, { label: t('fitCanvasToCrop'), get: () => opts.fitCanvas, set: (v) => { opts.fitCanvas = v; } })));

  const ro = new ResizeObserver(layout);
  setTimeout(() => { ro.observe(wrap); layout(); }, 0);

  const ok = await modal({
    title: t('crop'), body, wide: true, className: 'modal-crop',
    actions: [{ label: t('cancel'), value: false }, { label: t('apply'), value: true, primary: true }],
  });
  ro.disconnect();
  if (!ok) return;

  crop = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.max(1, Math.round(crop.w)), h: Math.max(1, Math.round(crop.h)) };
  if (isCell) { layer.crop = crop; commit(); return; }
  const old = layer.crop;
  const kx = layer.w / old.w, ky = layer.h / old.h;
  // shift centre by the change of the crop centre, in layer space
  const dcx = (crop.x + crop.w / 2 - (old.x + old.w / 2)) * kx * (layer.flipX ? -1 : 1);
  const dcy = (crop.y + crop.h / 2 - (old.y + old.h / 2)) * ky * (layer.flipY ? -1 : 1);
  const a = deg2rad(layer.rotation || 0);
  layer.x += dcx * Math.cos(a) - dcy * Math.sin(a);
  layer.y += dcx * Math.sin(a) + dcy * Math.cos(a);
  layer.crop = crop;
  layer.w = crop.w * kx; layer.h = crop.h * ky;

  if (opts.fitCanvas) {
    const bb = layerAABB(layer);
    const W = Math.max(1, Math.round(bb.w)), H = Math.max(1, Math.round(bb.h));
    const dx = W / 2 - layer.x, dy = H / 2 - layer.y;
    for (const l of state.doc.layers) { l.x += dx; l.y += dy; }
    state.doc.width = W; state.doc.height = H;
  }
  commit();
  stage.fit();
}

// ---------------- Canvas size / resize ----------------

export async function openCanvasSizeDialog() {
  const doc = state.doc;
  let W = doc.width, H = doc.height, anchor = [0.5, 0.5];
  const wIn = h('input', { class: 'input', type: 'number', min: 1, max: 30000, value: W, inputmode: 'numeric' });
  const hIn = h('input', { class: 'input', type: 'number', min: 1, max: 30000, value: H, inputmode: 'numeric' });
  const grid = h('div', { class: 'anchor-grid', role: 'group', 'aria-label': t('anchor') });
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const b = h('button', { class: `anchor-cell ${x === 1 && y === 1 ? 'active' : ''}`, 'aria-label': `${x},${y}`, onclick: () => {
      grid.querySelectorAll('.anchor-cell').forEach((c) => c.classList.remove('active'));
      b.classList.add('active'); anchor = [x / 2, y / 2];
    } });
    grid.append(b);
  }
  const body = h('div', { class: 'form' },
    h('p', { class: 'muted' }, t('canvasSizeHelp')),
    h('div', { class: 'form-row' }, h('label', null, t('width'), wIn), h('label', null, t('height'), hIn)),
    h('label', { class: 'ctl-label' }, t('anchor')), grid);
  const ok = await modal({ title: t('canvasSize'), body, actions: [{ label: t('cancel'), value: false }, { label: t('apply'), value: true, primary: true }] });
  if (!ok) return;
  W = clamp(Math.round(Number(wIn.value) || doc.width), 1, 30000);
  H = clamp(Math.round(Number(hIn.value) || doc.height), 1, 30000);
  resizeCanvas(doc, W, H, anchor);
  commit();
  stage.fit();
}

export async function openResizeDialog() {
  const doc = state.doc;
  const ar = doc.width / doc.height;
  let lock = true;
  const wIn = h('input', { class: 'input', type: 'number', min: 1, max: 30000, value: doc.width, inputmode: 'numeric' });
  const hIn = h('input', { class: 'input', type: 'number', min: 1, max: 30000, value: doc.height, inputmode: 'numeric' });
  const pIn = h('input', { class: 'input', type: 'number', min: 1, max: 1000, value: 100, inputmode: 'numeric' });
  wIn.addEventListener('input', () => { if (lock) hIn.value = Math.round(Number(wIn.value) / ar); pIn.value = Math.round((Number(wIn.value) / doc.width) * 100); });
  hIn.addEventListener('input', () => { if (lock) wIn.value = Math.round(Number(hIn.value) * ar); pIn.value = Math.round((Number(hIn.value) / doc.height) * 100); });
  pIn.addEventListener('input', () => { const p = Number(pIn.value) / 100; wIn.value = Math.round(doc.width * p); hIn.value = Math.round(doc.height * p); });
  const binder = new Binder();
  const body = h('div', { class: 'form' },
    h('p', { class: 'muted' }, t('resizeHelp')),
    h('div', { class: 'form-row' }, h('label', null, t('width'), wIn), h('label', null, t('height'), hIn), h('label', null, '%', pIn)),
    toggle(binder, { label: t('keepAspect'), get: () => lock, set: (v) => { lock = v; } }));
  const ok = await modal({ title: t('resizeImage'), body, actions: [{ label: t('cancel'), value: false }, { label: t('apply'), value: true, primary: true }] });
  if (!ok) return;
  const W = clamp(Math.round(Number(wIn.value) || doc.width), 1, 30000);
  const H = clamp(Math.round(Number(hIn.value) || doc.height), 1, 30000);
  scaleDoc(doc, W, H);
  commit();
  stage.fit();
}

export function rotateCanvas(cw) { rotateDoc90(state.doc, cw); commit(); stage.fit(); }
export function flipCanvas(horizontal) { flipDoc(state.doc, horizontal); commit(); }

/** Make the canvas exactly match the selected layer's bounds. */
export function canvasToLayer() {
  const l = selectedLayer();
  if (!l) return;
  const bb = layerAABB(l);
  const dx = -bb.x, dy = -bb.y;
  for (const x of state.doc.layers) { x.x += dx; x.y += dy; }
  state.doc.width = Math.max(1, Math.round(bb.w));
  state.doc.height = Math.max(1, Math.round(bb.h));
  commit();
  stage.fit();
  select(l.id);
}
