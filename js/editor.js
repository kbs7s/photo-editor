// Editor controller: owns the open project, selection, history and the
// high-level editing commands used by panels, menus and shortcuts.
import { state, bus, selectedLayer } from './state.js';
import { History } from './history.js';
import { Stage } from './canvas-engine.js';
import {
  addLayer, removeLayer, duplicateLayer, moveLayerTo, layerIndex, findLayer,
  createImageLayer, createTextLayer, createShapeLayer, layerAABB, normAngle, scaleTextProps,
} from './layer-manager.js';
import { addAssetFromBlob, ensureDocAssets } from './asset-store.js';
import { saveProject, duplicateProject } from './project-manager.js';
import { syncTextBox } from './text-engine.js';
import { clearPreviewCache } from './image-processor.js';
import { throttle, debounce } from './utils.js';
import { toast } from './ui-manager.js';
import { t } from './i18n.js';

export const history = new History();
export let stage = null;

export function initStage(canvas) {
  stage = new Stage(canvas);
  stage.onViewChange = () => bus.emit('view');
  bus.on('render', () => stage.requestRender());
  return stage;
}

// ---------- open / close ----------
export async function openProject(project) {
  await ensureDocAssets(project.doc);
  clearPreviewCache();
  state.project = project;
  state.doc = project.doc;
  state.selectedId = null;
  state.dirty = false;
  state.tool = 'select';
  for (const l of state.doc.layers) if (l.type === 'text') syncTextBox(l);
  history.reset(state.doc, null);
  stage.setDoc(state.doc);
  stage.selectedId = null;
  bus.emit('project');
  bus.emit('doc');
  bus.emit('select');
  bus.emit('tool');
  requestAnimationFrame(() => stage.fit());
}

// ---------- change tracking ----------
const refreshPanels = throttle(() => bus.emit('live'), 60);

/** Call during continuous edits (dragging, sliders). No history entry. */
export function live() {
  stage.requestRender();
  refreshPanels();
}

/** Call when an edit is complete: records undo history and schedules autosave. */
export function commit() {
  if (!state.doc) return;
  if (history.push(state.doc, state.selectedId)) {
    state.dirty = true;
    scheduleAutosave();
  }
  stage.requestRender();
  bus.emit('doc');
}

export function applyEdit(fn) {
  const l = selectedLayer();
  if (!l) return;
  fn(l);
  if (l.type === 'text') syncTextBox(l);
  commit();
}

function restore(entry) {
  if (!entry) return;
  state.doc = entry.doc;
  state.project.doc = entry.doc;
  stage.setDoc(entry.doc);
  ensureDocAssets(entry.doc).then(() => stage.requestRender());
  state.selectedId = entry.sel && findLayer(entry.doc, entry.sel) ? entry.sel : null;
  stage.selectedId = state.selectedId;
  state.dirty = true;
  scheduleAutosave();
  bus.emit('doc');
  bus.emit('select');
  stage.requestRender();
}

export function undo() { restore(history.undo()); }
export function redo() { restore(history.redo()); }

// ---------- autosave ----------
let saving = false;
const autosave = debounce(async () => {
  if (!state.settings.autosave || !state.project) return;
  await save({ quiet: true });
}, 1500);

export function scheduleAutosave() {
  if (state.settings.autosave) autosave();
}

export async function save({ quiet = false } = {}) {
  if (!state.project || saving) return;
  saving = true;
  bus.emit('saving', true);
  try {
    await saveProject(state.project);
    state.dirty = false;
    if (!quiet) toast(t('saved'), { type: 'success', timeout: 1600 });
  } catch (e) {
    console.error(e);
    toast(t('saveFailed') + ' ' + (e.message || ''), { type: 'error', timeout: 6000 });
  } finally {
    saving = false;
    bus.emit('saving', false);
  }
}

export async function saveAs(name) {
  if (!state.project) return;
  await save({ quiet: true });
  const copy = await duplicateProject(state.project.id, name);
  if (!copy) return;
  state.project = { id: copy.id, name: copy.name, created: copy.created, updated: copy.updated, doc: state.doc };
  bus.emit('project');
  toast(t('savedAs', { name }), { type: 'success' });
}

// ---------- selection & tools ----------
export function select(id) {
  if (state.selectedId === id) return;
  state.selectedId = id;
  stage.selectedId = id;
  stage.requestRender();
  bus.emit('select');
}

export function setTool(tool) {
  state.tool = tool;
  bus.emit('tool');
}

// ---------- add content ----------
export async function addImageFiles(files) {
  const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(f.name));
  if (!list.length) return;
  let last = null;
  for (const f of list) {
    try {
      const asset = await addAssetFromBlob(f, f.name.replace(/\.[^.]+$/, ''));
      const layer = createImageLayer(asset, state.doc);
      addLayer(state.doc, layer);
      last = layer;
    } catch (e) {
      console.error(e);
      toast(t('imageLoadFailed', { name: f.name }), { type: 'error' });
    }
  }
  if (last) {
    select(last.id);
    commit();
  }
}

export function addText(text) {
  const l = createTextLayer(state.doc, { text: text || t('defaultText') });
  if (state.settings.lang === 'ar' || /[؀-ۿ]/.test(l.text)) l.align = 'center';
  syncTextBox(l);
  addLayer(state.doc, l);
  select(l.id);
  commit();
  return l;
}

export function addShape(shape) {
  const l = createShapeLayer(state.doc, shape);
  addLayer(state.doc, l);
  select(l.id);
  commit();
  return l;
}

// ---------- layer commands ----------
export function deleteLayer(id = state.selectedId) {
  if (!id) return;
  removeLayer(state.doc, id);
  if (state.selectedId === id) select(null);
  commit();
}

export function duplicate(id = state.selectedId) {
  if (!id) return;
  const c = duplicateLayer(state.doc, id);
  if (c) { select(c.id); commit(); }
}

export function arrange(dir, id = state.selectedId) {
  if (!id) return;
  const i = layerIndex(state.doc, id);
  const n = state.doc.layers.length;
  const to = { front: n - 1, back: 0, forward: i + 1, backward: i - 1 }[dir];
  if (to == null || to < 0 || to >= n || to === i) return;
  moveLayerTo(state.doc, id, to);
  commit();
}

export function toggleLock(id = state.selectedId) {
  const l = id && findLayer(state.doc, id);
  if (!l) return;
  l.locked = !l.locked;
  commit();
}

export function toggleVisible(id = state.selectedId) {
  const l = id && findLayer(state.doc, id);
  if (!l) return;
  l.visible = !l.visible;
  commit();
}

export function flip(axis) {
  applyEdit((l) => { if (axis === 'h') l.flipX = !l.flipX; else l.flipY = !l.flipY; });
}

export function rotateBy(deg) {
  applyEdit((l) => { l.rotation = normAngle((l.rotation || 0) + deg); });
}

export function align(where) {
  applyEdit((l) => {
    const b = layerAABB(l);
    const W = state.doc.width, H = state.doc.height;
    if (where === 'left') l.x += -b.x;
    if (where === 'right') l.x += W - (b.x + b.w);
    if (where === 'hcenter') l.x = W / 2;
    if (where === 'top') l.y += -b.y;
    if (where === 'bottom') l.y += H - (b.y + b.h);
    if (where === 'vcenter') l.y = H / 2;
  });
}

/** contain: whole layer visible inside canvas; cover: fills canvas */
export function fitLayer(mode) {
  applyEdit((l) => {
    const b = layerAABB(l);
    const W = state.doc.width, H = state.doc.height;
    const s = mode === 'cover' ? Math.max(W / b.w, H / b.h) : Math.min(W / b.w, H / b.h);
    if (l.type === 'text') {
      scaleTextProps(l, s);
    } else { l.w *= s; l.h *= s; }
    l.x = W / 2; l.y = H / 2;
  });
}

export function nudge(dx, dy) {
  const l = selectedLayer();
  if (!l || l.locked) return;
  l.x += dx; l.y += dy;
  live();
  commitNudge();
}
const commitNudge = debounce(() => commit(), 400);

export function renameLayer(id, name) {
  const l = findLayer(state.doc, id);
  if (!l) return;
  l.name = name;
  commit();
}
