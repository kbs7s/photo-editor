// Pointer, touch, pen and wheel interaction on the stage canvas:
// select / move / scale / rotate layers, pinch-zoom, two-finger pan,
// gesture rotate+scale of the selected layer, snapping, long-press menu.
import { state } from './state.js';
import { stage, select, live, commit } from './editor.js';
import { hitTest, docToLocal, localToDoc, layerAABB, scaleTextProps, normAngle } from './layer-manager.js';
import { syncTextBox } from './text-engine.js';
import { rad2deg, deepClone } from './utils.js';
import { beginStroke, moveStroke, endStroke, cancelStroke, pickColor, brush } from './drawing-engine.js';

const PAINT_TOOLS = new Set(['draw', 'erase', 'retouch', 'marquee']);

const SNAP_PX = 7;

export function attachInteraction(canvas, { onContextMenu, onDoubleTap, onPicked, onPaintBlocked }) {
  const pointers = new Map();
  let mode = null; // move | scale | rotate | pan | gesture-view | gesture-layer
  let start = null;
  let changed = false;
  let longPress = 0;
  let lastTap = { time: 0, id: null };
  let spaceDown = false;

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const layerState = (l) => deepClone(l);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !isTyping(e)) { spaceDown = true; canvas.classList.add('grab'); if (e.target === document.body) e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { spaceDown = false; canvas.classList.remove('grab'); }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.doc) return;
    canvas.setPointerCapture?.(e.pointerId);
    const p = pos(e);
    pointers.set(e.pointerId, p);
    clearTimeout(longPress);

    if (pointers.size === 2) { if (mode === 'paint') cancelStroke(); startGesture(); return; }
    if (pointers.size > 2) return;
    if (e.button === 2) return; // handled by contextmenu

    changed = false;
    const d = stage.toDoc(p);
    const sel = state.selectedId ? state.doc.layers.find((l) => l.id === state.selectedId) : null;

    if (e.button === 1 || spaceDown || state.tool === 'hand') {
      mode = 'pan'; start = { p, view: { ...stage.view } };
      canvas.classList.add('grabbing');
      return;
    }

    if (PAINT_TOOLS.has(state.tool) && e.button === 0) {
      if (state.picking) { state.picking = false; pickColor(p); onPicked?.(); mode = null; return; }
      changed = false;
      const r = beginStroke(d, e);
      mode = r === true ? 'paint' : null;
      if (!r || r === 'needs-source') onPaintBlocked?.(r);
      return;
    }

    const handle = sel ? stage.hitHandle(sel, p) : null;
    if (handle) {
      mode = handle === 'rot' ? 'rotate' : 'scale';
      start = { p, d, handle, layer: layerState(sel) };
      return;
    }

    const tol = (e.pointerType === 'touch' ? 10 : 2) / stage.view.zoom;
    // Prefer keeping the current selection when tapping inside it (lets you grab layers under others).
    let hit = null;
    if (sel && !sel.locked && sel.visible) {
      const lp = docToLocal(d, sel);
      if (Math.abs(lp.x) <= sel.w / 2 + tol && Math.abs(lp.y) <= sel.h / 2 + tol) hit = sel;
    }
    hit = hit || hitTest(state.doc, d, tol);

    if (hit) {
      const now = performance.now();
      const isDouble = now - lastTap.time < 350 && lastTap.id === hit.id;
      lastTap = { time: now, id: hit.id };
      select(hit.id);
      if (isDouble) { onDoubleTap?.(hit); mode = null; return; }
      mode = 'move';
      start = { p, d, layer: layerState(hit) };
      if (e.pointerType !== 'mouse') {
        longPress = setTimeout(() => {
          if (!changed && pointers.size === 1) {
            mode = null;
            const r = canvas.getBoundingClientRect();
            onContextMenu?.(r.left + p.x, r.top + p.y, hit);
          }
        }, 550);
      }
    } else {
      select(null);
      mode = 'pan'; start = { p, view: { ...stage.view } };
      canvas.classList.add('grabbing');
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.doc) return;
    const p = pos(e);
    if (PAINT_TOOLS.has(state.tool) && state.tool !== 'marquee' && e.pointerType !== 'touch') {
      const size = state.tool === 'erase' ? brush.maskSize : state.tool === 'retouch' ? brush.retouchSize : brush.size;
      stage.brushCursor = { x: p.x, y: p.y, r: (size / 2) * stage.view.zoom };
      canvas.style.cursor = state.picking ? 'copy' : 'crosshair';
      stage.requestRender();
    } else stage.brushCursor = null;
    if (mode === 'paint' && pointers.has(e.pointerId) && pointers.size === 1) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (evs.length ? evs : [e])) moveStroke(stage.toDoc(pos(ce)), ce);
      return;
    }
    if (!pointers.has(e.pointerId)) {
      // hover highlight (mouse only)
      if (e.pointerType === 'mouse' && !PAINT_TOOLS.has(state.tool)) {
        const hit = hitTest(state.doc, stage.toDoc(p), 1 / stage.view.zoom);
        const id = hit ? hit.id : null;
        if (stage.hoverId !== id) { stage.hoverId = id; stage.requestRender(); }
        const sel = state.selectedId && state.doc.layers.find((l) => l.id === state.selectedId);
        const hnd = sel ? stage.hitHandle(sel, p) : null;
        canvas.style.cursor = hnd ? cursorFor(hnd, sel) : hit ? 'move' : spaceDown ? 'grab' : 'default';
      }
      return;
    }
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2) { updateGesture(); return; }
    if (!mode || !start) return;
    const dist = Math.hypot(p.x - start.p.x, p.y - start.p.y);
    if (!changed && dist < 3) return;
    clearTimeout(longPress);
    const l = state.selectedId && state.doc.layers.find((x) => x.id === state.selectedId);

    if (mode === 'pan') {
      stage.view.x = start.view.x + (p.x - start.p.x);
      stage.view.y = start.view.y + (p.y - start.p.y);
      stage.autoFit = false;
      stage.viewChanged();
      return;
    }
    if (!l) return;
    const d = stage.toDoc(p);
    changed = true;
    if (mode === 'move') {
      l.x = start.layer.x + (d.x - start.d.x);
      l.y = start.layer.y + (d.y - start.d.y);
      if (!e.altKey) snap(l);
    } else if (mode === 'rotate') {
      const a = rad2deg(Math.atan2(d.y - l.y, d.x - l.x)) + 90;
      let r = normAngle(a);
      const step = e.shiftKey ? 15 : 0;
      if (step) r = Math.round(r / step) * step;
      else for (const s of [0, 90, 180, -90, -180, 45, -45, 135, -135]) if (Math.abs(r - s) < 3) r = s;
      l.rotation = normAngle(r);
    } else if (mode === 'scale') {
      scaleFromHandle(l, start, d, e.shiftKey);
    }
    live();
  });

  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    clearTimeout(longPress);
    canvas.classList.remove('grabbing');
    if (mode === 'gesture-layer' || mode === 'gesture-view') {
      if (pointers.size < 2) {
        if (mode === 'gesture-layer' && changed) commit();
        mode = null; start = null; changed = false;
      }
      return;
    }
    if (mode === 'paint') { endStroke(); mode = null; start = null; return; }
    if (pointers.size === 0) {
      if (changed && (mode === 'move' || mode === 'scale' || mode === 'rotate')) commit();
      stage.guides = [];
      stage.requestRender();
      mode = null; start = null; changed = false;
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { stage.brushCursor = null; if (stage.hoverId) stage.hoverId = null; stage.requestRender(); });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!state.doc) return;
    const p = pos(e);
    const hit = hitTest(state.doc, stage.toDoc(p), 2 / stage.view.zoom) ||
      (state.selectedId && state.doc.layers.find((l) => l.id === state.selectedId && l.locked && containsPoint(l, stage.toDoc(p))));
    if (hit) select(hit.id);
    onContextMenu?.(e.clientX, e.clientY, hit || null);
  });

  canvas.addEventListener('wheel', (e) => {
    if (!state.doc) return;
    e.preventDefault();
    const p = pos(e);
    const isMouseWheel = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && e.deltaX === 0 && Number.isInteger(e.deltaY));
    if (e.ctrlKey || e.metaKey || isMouseWheel) {
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015) * (e.deltaMode === 1 ? 33 : 1));
      stage.zoomBy(f, p);
    } else {
      stage.panBy(-e.deltaX, -e.deltaY);
    }
  }, { passive: false });

  // Safari trackpad pinch
  let gScale = 1;
  canvas.addEventListener('gesturestart', (e) => { e.preventDefault(); gScale = 1; });
  canvas.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    stage.zoomBy(e.scale / gScale, { x: e.clientX - r.left, y: e.clientY - r.top });
    gScale = e.scale;
  });

  function startGesture() {
    clearTimeout(longPress);
    const [a, b] = [...pointers.values()];
    const sel = state.selectedId && state.doc.layers.find((l) => l.id === state.selectedId);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const base = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: Math.atan2(b.y - a.y, b.x - a.x), mid };
    // If the first finger was on the selected layer, transform the layer; otherwise the view.
    if (mode === 'move' && sel && !sel.locked) {
      if (changed) { Object.assign(sel, deepClone(start.layer)); }
      mode = 'gesture-layer';
      start = { ...base, layer: layerState(sel), midDoc: stage.toDoc(mid) };
    } else {
      mode = 'gesture-view';
      start = { ...base, view: { ...stage.view } };
    }
    changed = false;
  }

  function updateGesture() {
    if (!start || pointers.size < 2) return;
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const s = dist / start.dist;
    if (mode === 'gesture-view') {
      const z0 = start.view.zoom;
      const z = Math.min(32, Math.max(0.01, z0 * s));
      const docPt = { x: (start.mid.x - start.view.x) / z0, y: (start.mid.y - start.view.y) / z0 };
      stage.view.zoom = z;
      stage.view.x = mid.x - docPt.x * z;
      stage.view.y = mid.y - docPt.y * z;
      stage.autoFit = false;
      stage.viewChanged();
    } else if (mode === 'gesture-layer') {
      const l = state.doc.layers.find((x) => x.id === state.selectedId);
      if (!l) return;
      const L0 = start.layer;
      const midDoc = stage.toDoc(mid);
      applyScale(l, L0, s, s);
      l.rotation = normAngle(L0.rotation + rad2deg(angle - start.angle));
      l.x = L0.x + (midDoc.x - start.midDoc.x);
      l.y = L0.y + (midDoc.y - start.midDoc.y);
      changed = true;
      live();
    }
  }
}

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

function containsPoint(l, d) {
  const p = docToLocal(d, l);
  return Math.abs(p.x) <= l.w / 2 && Math.abs(p.y) <= l.h / 2;
}

function cursorFor(handle, l) {
  if (handle === 'rot') return 'crosshair';
  const base = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[handle] + (l.rotation || 0);
  const a = ((Math.round(base / 45) % 8) + 8) % 8;
  return ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'][a];
}

/** Apply a scale (sx, sy) relative to the starting layer state. */
function applyScale(l, L0, sx, sy) {
  if (l.type === 'text') {
    const s = Math.max(0.02, sx);
    Object.assign(l, deepClone({ fontSize: L0.fontSize, letterSpacing: L0.letterSpacing, stroke: L0.stroke, shadow: L0.shadow, bg: L0.bg }));
    scaleTextProps(l, s);
    syncTextBox(l);
  } else {
    l.w = Math.max(2, L0.w * sx);
    l.h = Math.max(l.shape === 'line' ? L0.h : 2, L0.h * sy);
  }
}

const SIGNS = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };

function scaleFromHandle(l, start, d, shift) {
  const L0 = start.layer;
  const [sx, sy] = SIGNS[start.handle];
  // Opposite point stays fixed.
  const anchorLocal = { x: (-sx * L0.w) / 2, y: (-sy * L0.h) / 2 };
  const anchor = localToDoc(anchorLocal, L0);
  const p = docToLocal(d, L0); // pointer in starting layer's local frame
  const vx = p.x - anchorLocal.x, vy = p.y - anchorLocal.y;
  const corner = sx !== 0 && sy !== 0;
  const keepAspect = l.type === 'text' || (corner && (l.type === 'image' ? !shift : shift));
  let fx = sx ? (vx * sx) / L0.w : 1;
  let fy = sy ? (vy * sy) / L0.h : 1;
  if (keepAspect) {
    let f;
    if (corner) {
      const dx = sx * L0.w, dy = sy * L0.h;
      f = (vx * dx + vy * dy) / (dx * dx + dy * dy);
    } else f = sx ? fx : fy;
    fx = fy = f;
  }
  fx = Math.max(0.01, fx); fy = Math.max(0.01, fy);
  applyScale(l, L0, fx, fy);
  // Re-centre so the anchor stays put.
  const ax = (-sx * l.w) / 2, ay = (-sy * l.h) / 2;
  const tmp = { ...l, x: 0, y: 0 };
  const off = localToDoc({ x: ax, y: ay }, tmp);
  l.x = anchor.x - off.x;
  l.y = anchor.y - off.y;
}

function snap(l) {
  const W = state.doc.width, H = state.doc.height;
  const tol = SNAP_PX / stage.view.zoom;
  stage.guides = [];
  const b = layerAABB(l);
  const xs = [[b.x + b.w / 2, W / 2], [b.x, 0], [b.x + b.w, W], [b.x, W / 2], [b.x + b.w, W / 2]];
  const ys = [[b.y + b.h / 2, H / 2], [b.y, 0], [b.y + b.h, H], [b.y, H / 2], [b.y + b.h, H / 2]];
  for (const [v, target] of xs) {
    if (Math.abs(v - target) < tol) { l.x += target - v; stage.guides.push({ axis: 'x', pos: target }); break; }
  }
  for (const [v, target] of ys) {
    if (Math.abs(v - target) < tol) { l.y += target - v; stage.guides.push({ axis: 'y', pos: target }); break; }
  }
}
