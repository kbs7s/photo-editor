// "Remove background" / "Select subject" dialog.
import { state, selectedLayer } from './state.js';
import { commit, stage } from './editor.js';
import { h, debounce } from './utils.js';
import { t } from './i18n.js';
import { modal, toast, Binder, slider, toggle } from './ui-manager.js';
import { assets, addAssetFromCanvas } from './asset-store.js';
import { subjectProbability, refineMask, modelIsCached, MODEL_DOWNLOAD_MB } from './segment-engine.js';
import { setRasterSelection } from './selection-engine.js';
import { storageGet, storageSet } from './utils.js';

const MAX = 4096;

/** mode: 'mask' (remove background through the layer's mask) or 'select' (make a selection). */
export async function openRemoveBackground(layer = selectedLayer(), { mode = 'mask', op = 'new' } = {}) {
  if (!layer || layer.type !== 'image') { toast(t('eraseNeedsImage')); return; }
  const a = assets.get(layer.assetId);
  if (!a?.source) return;
  if (layer.locked) { toast(t('layerLocked')); return; }

  const cached = await modelIsCached();
  if (!cached && !navigator.onLine) { toast(t('bgModelOffline'), { type: 'error', timeout: 7000 }); return; }
  const busy = toast(cached ? t('bgAnalyzing') : t('bgDownloading', { mb: MODEL_DOWNLOAD_MB }), { timeout: 0 });
  let prob;
  const t0 = performance.now();
  try {
    prob = await subjectProbability(a);
  } catch (e) {
    console.error(e);
    toast(t('bgFailed') + ' ' + (e.message || ''), { type: 'error', timeout: 7000 });
    return;
  } finally { busy.remove(); }
  console.info(`subject mask in ${Math.round(performance.now() - t0)} ms`);

  const o = { followEdges: true, shift: 0, softness: 30, invert: false, ...storageGet('psp.bgremove', {}) };
  const binder = new Binder();
  const cr = layer.crop;
  const pk = Math.min(1, 520 / Math.max(cr.w, cr.h));
  const pw = Math.max(1, Math.round(cr.w * pk)), ph = Math.max(1, Math.round(cr.h * pk));
  const preview = h('canvas', { class: 'bg-preview', width: pw, height: ph });
  const pctx = preview.getContext('2d');
  const view = { bg: 'checker' };

  const render = () => {
    const ak = Math.min(1, 1024 / Math.max(a.width, a.height));
    const m = refineMask(a, prob, Math.round(a.width * ak), Math.round(a.height * ak), o);
    pctx.clearRect(0, 0, pw, ph);
    const tmp = document.createElement('canvas');
    tmp.width = pw; tmp.height = ph;
    const tx = tmp.getContext('2d');
    tx.drawImage(a.source, cr.x, cr.y, cr.w, cr.h, 0, 0, pw, ph);
    tx.globalCompositeOperation = 'destination-in';
    tx.drawImage(m, cr.x * ak, cr.y * ak, cr.w * ak, cr.h * ak, 0, 0, pw, ph);
    if (view.bg !== 'checker') { pctx.fillStyle = view.bg; pctx.fillRect(0, 0, pw, ph); }
    pctx.drawImage(tmp, 0, 0);
  };
  const renderSoon = debounce(render, 60);
  const set = (k) => (v, final) => { o[k] = v; storageSet('psp.bgremove', o); final ? render() : renderSoon(); };

  const bgChips = h('div', { class: 'chip-row' }, ['checker', '#ffffff', '#000000', '#22c55e'].map((c) => h('button', {
    class: 'grad-chip' + (c === 'checker' ? ' checker-chip' : ''), style: c === 'checker' ? {} : { background: c },
    title: t('previewBackground'), 'aria-label': t('previewBackground'),
    onclick: () => { view.bg = c; render(); },
  })));

  const body = h('div', { class: 'bg-dialog' },
    h('div', { class: 'bg-stage' }, preview, bgChips),
    h('div', { class: 'bg-controls' },
      h('p', { class: 'muted small' }, mode === 'mask' ? t('bgHint') : t('subjectHint')),
      toggle(binder, { label: t('followEdges'), get: () => o.followEdges, set: set('followEdges') }),
      slider(binder, { label: t('edgeShift'), min: -50, max: 50, def: 0, get: () => o.shift, set: set('shift') }),
      slider(binder, { label: t('edgeSoftness'), min: 0, max: 100, def: 30, get: () => o.softness, set: set('softness') }),
      toggle(binder, { label: mode === 'mask' ? t('keepBackgroundInstead') : t('selectBackgroundInstead'), get: () => o.invert, set: set('invert') })));
  setTimeout(render, 0);

  const ok = await modal({
    title: mode === 'mask' ? t('removeBackground') : t('selectSubject'), body, wide: true, className: 'modal-bg',
    actions: [{ label: t('cancel'), value: false }, { label: t('apply'), value: true, primary: true }],
  });
  if (!ok) return;
  const l = state.doc.layers.find((x) => x.id === layer.id);
  if (!l) return;
  const k = Math.min(1, MAX / Math.max(a.width, a.height));
  const mw = Math.max(1, Math.round(a.width * k)), mh = Math.max(1, Math.round(a.height * k));
  const mask = refineMask(a, prob, mw, mh, o);
  if (mode === 'select') { setRasterSelection(l, mask, op); return; }
  l.maskId = addAssetFromCanvas(mask, 'mask').id;
  commit();
  stage.requestRender();
  toast(t('bgRemoved'), { type: 'success', timeout: 5000 });
}
