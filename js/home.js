// Home dashboard: new designs, open photos, recent projects, roadmap.
import { state, bus } from './state.js';
import { h, formatBytes, isTouchDevice } from './utils.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import {
  listProjects, newProject, saveProject, loadProject, deleteProject, duplicateProject, renameProject,
  exportProjectFile, importBackup, FILE_EXT,
} from './project-manager.js';
import { addAssetFromBlob } from './asset-store.js';
import { createImageLayer, addLayer } from './layer-manager.js';
import { modal, confirmDialog, promptDialog, contextMenu, toast, Binder, slider, colorPicker } from './ui-manager.js';
import { LAYOUTS, COLLAGE_SIZES, createCollage } from './collage-engine.js';
import { openPrintStudio, sourcesFromFiles } from './print-studio.js';
import { openRemoveBackground } from './bg-remover.js';
import { TEMPLATES, TEMPLATE_CATS, buildTemplateDoc, templateFonts } from './templates.js';
import { renderDoc } from './canvas-engine.js';
import { storageEstimate } from './storage-manager.js';
import { saveBlob } from './export-engine.js';

export const NEW_SIZES = [
  { id: 'square', w: 1080, h: 1080 },
  { id: 'portrait', w: 1080, h: 1350 },
  { id: 'story', w: 1080, h: 1920 },
  { id: 'landscape', w: 1920, h: 1080 },
  { id: 'ytThumb', w: 1280, h: 720 },
  { id: 'fbCover', w: 1640, h: 624 },
  { id: 'a4', w: 2480, h: 3508 },
  { id: 'photo4x6', w: 1200, h: 1800 },
];

let openEditor = null;
export function initHome(open) {
  openEditor = open;
  bus.on('lang', renderHome);
  bus.on('online', renderStatus);
}

const isImageFile = (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(f.name);

export async function openPhotosAsProject(files) {
  const imgs = [...files].filter(isImageFile);
  if (!imgs.length) { toast(t('noImagesFound'), { type: 'error' }); return; }
  const busy = toast(t('opening'), { timeout: 0 });
  try {
    const first = imgs[0];
    const asset = await addAssetFromBlob(first, first.name.replace(/\.[^.]+$/, ''));
    const transparentType = /png|webp|gif|svg/.test(first.type);
    const p = newProject(asset.name || t('untitled'), asset.width, asset.height, transparentType ? null : '#ffffff');
    addLayer(p.doc, createImageLayer(asset, p.doc, { fit: false }));
    for (const f of imgs.slice(1)) {
      try {
        const a = await addAssetFromBlob(f, f.name.replace(/\.[^.]+$/, ''));
        addLayer(p.doc, createImageLayer(a, p.doc));
      } catch (e) { console.error(e); }
    }
    await saveProject(p);
    await openEditor(p);
  } catch (e) {
    console.error(e);
    toast(t('imageLoadFailed', { name: files[0]?.name || '' }) + ' ' + (e.message || ''), { type: 'error', timeout: 6000 });
  } finally { busy.remove(); }
}

export async function createBlank(w, h, name) {
  const p = newProject(name || t('untitled'), w, h, '#ffffff');
  await saveProject(p, { thumbnail: true });
  await openEditor(p);
}

async function customSizeDialog() {
  const wIn = h('input', { class: 'input', type: 'number', min: 1, max: 20000, value: state.settings.defaultWidth, inputmode: 'numeric' });
  const hIn = h('input', { class: 'input', type: 'number', min: 1, max: 20000, value: state.settings.defaultHeight, inputmode: 'numeric' });
  const ok = await modal({
    title: t('customSize'),
    body: h('div', { class: 'form' }, h('div', { class: 'form-row' }, h('label', null, t('width'), wIn), h('label', null, t('height'), hIn)), h('p', { class: 'muted small' }, t('pixels'))),
    actions: [{ label: t('cancel'), value: false }, { label: t('create'), value: true, primary: true }],
  });
  if (!ok) return;
  const w = Math.min(20000, Math.max(1, Math.round(Number(wIn.value) || 1080)));
  const hh = Math.min(20000, Math.max(1, Math.round(Number(hIn.value) || 1080)));
  createBlank(w, hh);
}

function pickFiles({ accept = 'image/*', multiple = true, capture } = {}) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, multiple });
    if (capture) input.setAttribute('capture', capture);
    input.onchange = () => resolve([...input.files]);
    input.click();
  });
}

export async function importProjectFlow() {
  const [file] = await pickFiles({ accept: `.${FILE_EXT},.json,application/json`, multiple: false });
  if (!file) return;
  try {
    const projects = await importBackup(file);
    toast(t('importedProjects', { n: projects.length }), { type: 'success' });
    if (projects.length === 1) await openEditor(projects[0]);
    else renderHome();
  } catch (e) {
    console.error(e);
    toast(t('importFailed'), { type: 'error' });
  }
}

function sizeCard(s) {
  const ratio = s.w / s.h;
  const box = ratio >= 1 ? { width: '44px', height: `${44 / ratio}px` } : { height: '44px', width: `${44 * ratio}px` };
  return h('button', { class: 'size-card', onclick: () => createBlank(s.w, s.h, t('preset_' + s.id)) },
    h('span', { class: 'size-shape-wrap' }, h('span', { class: 'size-shape', style: box })),
    h('span', { class: 'size-name' }, t('preset_' + s.id)),
    h('small', { class: 'muted' }, `${s.w} × ${s.h}`));
}

function timeAgo(ts) {
  const d = (Date.now() - ts) / 1000;
  const rtf = new Intl.RelativeTimeFormat(state.settings.lang, { numeric: 'auto' });
  if (d < 60) return rtf.format(-Math.round(d), 'second');
  if (d < 3600) return rtf.format(-Math.round(d / 60), 'minute');
  if (d < 86400) return rtf.format(-Math.round(d / 3600), 'hour');
  return rtf.format(-Math.round(d / 86400), 'day');
}

function projectCard(p) {
  const url = p.thumb ? URL.createObjectURL(p.thumb) : null;
  const open = async () => {
    const full = await loadProject(p.id);
    if (full) await openEditor(full);
  };
  const menu = (x, y) => contextMenu(x, y, [
    { label: t('open'), icon: 'folder', onClick: open },
    { label: t('rename'), icon: 'text', onClick: async () => { const n = await promptDialog(t('rename'), p.name); if (n) { await renameProject(p.id, n); renderHome(); } } },
    { label: t('duplicate'), icon: 'copy', onClick: async () => { await duplicateProject(p.id, p.name + ' ' + t('copySuffix')); renderHome(); } },
    { label: t('exportProjectFile'), icon: 'download', onClick: async () => { const full = await loadProject(p.id); const blob = await exportProjectFile(full); await saveBlob(blob, `${p.name}.${FILE_EXT}`); } },
    '-',
    { label: t('delete'), icon: 'trash', danger: true, onClick: async () => {
      if (await confirmDialog(t('confirmDeleteProject', { name: p.name }), { okLabel: t('delete'), danger: true })) { await deleteProject(p.id); renderHome(); }
    } },
  ]);
  const card = h('div', { class: 'project-card' },
    h('button', { class: 'project-thumb', onclick: open, 'aria-label': `${t('open')} ${p.name}` },
      url ? h('img', { src: url, alt: '', loading: 'lazy', onload: () => setTimeout(() => URL.revokeObjectURL(url), 2000) }) : icon('image', 32)),
    h('div', { class: 'project-meta' },
      h('div', { class: 'project-text' },
        h('strong', { class: 'ellipsis', dir: 'auto' }, p.name),
        h('small', { class: 'muted' }, `${p.width}×${p.height} · ${timeAgo(p.updated)}`)),
      h('button', { class: 'icon-btn', 'aria-label': t('more'), title: t('more'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); menu(r.left, r.bottom); } }, icon('more'))));
  card.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(e.clientX, e.clientY); });
  return card;
}

let statusEl = null;
function renderStatus() {
  if (!statusEl) return;
  const online = navigator.onLine;
  const sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  statusEl.className = `status-chip ${online ? 'online' : 'offline'}`;
  statusEl.replaceChildren(h('span', { class: 'dot' }), h('span', null, online ? (sw ? t('onlineReadyOffline') : t('online')) : t('offlineMode')));
}

export async function renderHome() {
  const root = document.getElementById('home');
  let projects = [];
  try { projects = await listProjects(); } catch (e) { console.error(e); }
  statusEl = h('span', { class: 'status-chip' });
  renderStatus();

  const recent = projects.length
    ? h('div', { class: 'project-grid' }, projects.map(projectCard))
    : h('div', { class: 'empty home-empty' }, icon('folder', 36), h('p', null, t('noProjects')));

  const est = await storageEstimate();
  const storageLine = est ? `${t('storageUsed')}: ${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : '';

  const root2 = h('div', { class: 'home-inner' },
    h('header', { class: 'home-header' },
      h('div', { class: 'brand' }, h('img', { src: 'assets/icons/icon.svg', alt: '', class: 'brand-mark' }),
        h('div', null, h('h1', null, t('appName')), h('p', { class: 'muted' }, t('tagline')))),
      h('div', { class: 'home-actions' },
        statusEl,
        h('button', { class: 'icon-btn', title: t('language'), 'aria-label': t('language'), onclick: () => bus.emit('toggle-lang') }, h('span', { class: 'lang-badge' }, state.settings.lang === 'ar' ? 'EN' : 'ع')),
        h('button', { class: 'icon-btn', title: t('theme'), 'aria-label': t('theme'), onclick: () => bus.emit('toggle-theme') }, icon(document.documentElement.dataset.theme === 'light' ? 'moon' : 'sun')),
        h('button', { class: 'icon-btn', title: t('help'), 'aria-label': t('help'), onclick: () => bus.emit('open-help') }, icon('help')),
        h('button', { class: 'icon-btn', title: t('settings'), 'aria-label': t('settings'), onclick: () => bus.emit('open-settings') }, icon('settings')))),

    h('section', { class: 'hero' },
      h('button', { class: 'hero-card primary', onclick: async () => openPhotosAsProject(await pickFiles()) },
        icon('image', 28), h('strong', null, t('openPhoto')), h('small', null, t('openPhotoHint'))),
      isTouchDevice() ? h('button', { class: 'hero-card', onclick: async () => openPhotosAsProject(await pickFiles({ multiple: false, capture: 'environment' })) },
        icon('camera', 28), h('strong', null, t('takePhoto')), h('small', null, t('takePhotoHint'))) : null,
      h('button', { class: 'hero-card', onclick: removeBackgroundFlow },
        icon('sparkle', 28), h('strong', null, t('removeBackground')), h('small', null, t('removeBackgroundCardHint'))),
      h('button', { class: 'hero-card', onclick: () => collageDialog() },
        icon('collage', 28), h('strong', null, t('collage')), h('small', null, t('collageHint'))),
      h('button', { class: 'hero-card', onclick: printStudioFlow },
        icon('print', 28), h('strong', null, t('printStudio')), h('small', null, t('printStudioHint'))),
      h('button', { class: 'hero-card', onclick: customSizeDialog },
        icon('plus', 28), h('strong', null, t('blankDesign')), h('small', null, t('blankDesignHint'))),
      h('button', { class: 'hero-card', onclick: importProjectFlow },
        icon('upload', 28), h('strong', null, t('importProject')), h('small', null, t('importProjectHint')))),

    templatesSection(),

    h('section', { class: 'home-section' },
      h('h2', null, t('startWithSize')),
      h('div', { class: 'size-grid' }, NEW_SIZES.map(sizeCard))),

    h('section', { class: 'home-section' },
      h('h2', null, t('yourProjects'), projects.length ? h('span', { class: 'count' }, projects.length) : null),
      recent),


    h('footer', { class: 'home-footer muted small' },
      h('span', null, storageLine),
      h('span', null, t('privacyNote'))));

  root.replaceChildren(root2);
}

// ---------------- Collage maker ----------------
function layoutPreview(layout) {
  const box = h('span', { class: 'layout-preview' });
  if (layout.id === 'free') {
    [[18, 20, -8], [52, 14, 6], [30, 52, 4]].forEach(([x, y, r]) => box.append(h('span', { class: 'layout-cell free', style: { left: x + '%', top: y + '%', transform: `rotate(${r}deg)` } })));
  } else {
    layout.cells.forEach(([x, y, w, hh]) => box.append(h('span', { class: 'layout-cell', style: { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: hh * 100 + '%' } })));
  }
  return box;
}

export async function collageDialog(initialFiles = []) {
  const o = { layout: LAYOUTS[5], size: COLLAGE_SIZES[0], spacing: 16, radius: 0, background: '#ffffff', files: initialFiles.filter(isImageFile) };
  const binder = new Binder();
  const layoutBtns = LAYOUTS.map((l) => h('button', {
    class: 'layout-item', title: t('layout_' + l.id), 'aria-label': t('layout_' + l.id),
    onclick: () => { o.layout = l; refresh(); },
  }, layoutPreview(l), h('small', null, l.n ? t('nPhotos', { n: l.n }) : t('layout_free'))));
  const sizeBtns = COLLAGE_SIZES.map((sz) => h('button', { class: 'chip', onclick: () => { o.size = sz; refresh(); } }, t('preset_' + sz.id)));
  const photosRow = h('div', { class: 'collage-photos' });
  const countEl = h('span', { class: 'muted small' });
  const urls = [];
  const renderPhotos = () => {
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    photosRow.replaceChildren(...o.files.map((f, i) => {
      const u = URL.createObjectURL(f); urls.push(u);
      return h('div', { class: 'collage-photo' }, h('img', { src: u, alt: '' }),
        h('button', { class: 'style-del', 'aria-label': t('delete'), title: t('delete'), onclick: () => { o.files.splice(i, 1); renderPhotos(); refresh(); } }, icon('close', 14)));
    }), h('button', { class: 'collage-add', onclick: async () => { o.files.push(...(await pickFiles()).filter(isImageFile)); renderPhotos(); refresh(); }, 'aria-label': t('addPhotos') }, icon('plus', 24), h('small', null, t('addPhotos'))));
  };
  const refresh = () => {
    layoutBtns.forEach((b, i) => b.classList.toggle('active', LAYOUTS[i] === o.layout));
    sizeBtns.forEach((b, i) => b.classList.toggle('active', COLLAGE_SIZES[i] === o.size));
    const need = o.layout.n;
    countEl.textContent = need ? t('collageCount', { n: o.files.length, need }) : t('collageCountFree', { n: o.files.length });
  };
  renderPhotos(); refresh();
  const body = h('div', { class: 'collage-dialog form' },
    h('h3', { class: 'panel-title' }, t('layout')),
    h('div', { class: 'layout-grid' }, layoutBtns),
    h('h3', { class: 'panel-title' }, t('photos'), ' ', countEl),
    photosRow,
    h('h3', { class: 'panel-title' }, t('size')),
    h('div', { class: 'chips' }, sizeBtns),
    slider(binder, { label: t('spacing'), min: 0, max: 80, def: 16, get: () => o.spacing, set: (v) => { o.spacing = v; } }),
    slider(binder, { label: t('cornerRadius'), min: 0, max: 120, def: 0, get: () => o.radius, set: (v) => { o.radius = v; } }),
    colorPicker(binder, { label: t('backgroundColor'), get: () => o.background, set: (v) => { o.background = v; } }));
  const ok = await modal({ title: t('collage'), body, wide: true, actions: [{ label: t('cancel'), value: false }, { label: t('create'), value: true, primary: true }] });
  urls.forEach((u) => URL.revokeObjectURL(u));
  if (!ok) return;
  if (!o.files.length) { toast(t('collageNeedsPhotos'), { type: 'error' }); return; }
  const busy = toast(t('opening'), { timeout: 0 });
  try {
    const files = o.layout.n ? o.files.slice(0, o.layout.n) : o.files.slice(0, 12);
    const p = await createCollage({ layout: o.layout, files, size: o.size, spacing: o.spacing, radius: o.radius, background: o.background, name: t('collage') });
    await openEditor(p);
    if (o.layout.n && o.files.length < o.layout.n) toast(t('collageRepeated'), { timeout: 5000 });
  } catch (e) {
    console.error(e);
    toast(t('imageLoadFailed', { name: '' }), { type: 'error' });
  } finally { busy.remove(); }
}

async function printStudioFlow() {
  const files = (await pickFiles()).filter(isImageFile);
  if (!files.length) return;
  const sources = await sourcesFromFiles(files);
  if (!sources.length) { toast(t('noImagesFound'), { type: 'error' }); return; }
  await openPrintStudio({
    sources, name: files[0].name.replace(/\.[^.]+$/, ''),
    getMore: async () => sourcesFromFiles((await pickFiles()).filter(isImageFile)),
  });
}

// ---------------- Templates ----------------
let templateCat = 'all';
const thumbCache = new Map(); // `${lang}|${id}` -> canvas

async function templateThumb(tp, holder) {
  const lang = state.settings.lang;
  const key = `${lang}|${tp.id}`;
  let c = thumbCache.get(key);
  if (!c) {
    try { await Promise.all(templateFonts(lang).map((f) => document.fonts.load(`700 40px "${f}"`))); } catch { /* ignore */ }
    const doc = await buildTemplateDoc(tp, lang, { preview: true });
    const k = 260 / Math.max(doc.width, doc.height);
    c = document.createElement('canvas');
    c.width = Math.round(doc.width * k * 2); c.height = Math.round(doc.height * k * 2);
    const ctx = c.getContext('2d');
    ctx.scale((c.width / doc.width), (c.height / doc.height));
    renderDoc(ctx, doc, {});
    thumbCache.set(key, c);
  }
  const out = h('canvas', { width: c.width, height: c.height, class: 'template-canvas' });
  out.getContext('2d').drawImage(c, 0, 0);
  holder.replaceChildren(out);
}

async function useTemplate(tp) {
  const busy = toast(t('opening'), { timeout: 0 });
  try {
    const lang = state.settings.lang;
    try { await Promise.all(templateFonts(lang).map((f) => document.fonts.load(`700 40px "${f}"`))); } catch { /* ignore */ }
    const p = newProject(t('tpl_' + tp.id), tp.w, tp.h, '#ffffff');
    p.doc = await buildTemplateDoc(tp, lang);
    await saveProject(p);
    await openEditor(p);
    if (tp.items.some((i) => i.t === 'photo')) toast(t('templatePhotoHint'), { timeout: 6000 });
  } catch (e) {
    console.error(e);
    toast(t('templateFailed'), { type: 'error' });
  } finally { busy.remove(); }
}

function templatesSection() {
  const grid = h('div', { class: 'template-grid' });
  const fill = () => {
    grid.replaceChildren(...TEMPLATES.filter((tp) => templateCat === 'all' || tp.cat === templateCat).map((tp) => {
      const holder = h('span', { class: 'template-thumb', style: { aspectRatio: `${tp.w} / ${tp.h}` } });
      templateThumb(tp, holder).catch((e) => console.warn(e));
      return h('button', { class: 'template-card', onclick: () => useTemplate(tp), title: t('tpl_' + tp.id) },
        h('span', { class: 'template-thumb-wrap' }, holder),
        h('span', { class: 'size-name' }, t('tpl_' + tp.id)),
        h('small', { class: 'muted' }, `${tp.w} × ${tp.h}`));
    }));
  };
  const chips = h('div', { class: 'chips chip-row' }, TEMPLATE_CATS.map((c) => h('button', {
    class: `chip ${c === templateCat ? 'active' : ''}`,
    onclick: (e) => { templateCat = c; chips.querySelectorAll('.chip').forEach((b) => b.classList.toggle('active', b === e.currentTarget)); fill(); },
  }, t('tcat_' + c))));
  fill();
  return h('section', { class: 'home-section' }, h('h2', null, t('templates')), chips, grid);
}

async function removeBackgroundFlow() {
  const [file] = (await pickFiles({ multiple: false })).filter(isImageFile);
  if (!file) return;
  try {
    const asset = await addAssetFromBlob(file, file.name.replace(/\.[^.]+$/, ''));
    const p = newProject(asset.name || t('untitled'), asset.width, asset.height, null);
    const l = createImageLayer(asset, p.doc, { fit: false });
    addLayer(p.doc, l);
    await saveProject(p);
    await openEditor(p);
    const layer = state.doc.layers[0];
    await openRemoveBackground(layer);
  } catch (e) {
    console.error(e);
    toast(t('imageLoadFailed', { name: file.name }), { type: 'error' });
  }
}
