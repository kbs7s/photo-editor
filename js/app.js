// Application bootstrap: screens, toolbar, export, settings, shortcuts, PWA.
import { state, bus, saveSettings, selectedLayer } from './state.js';
import * as E from './editor.js';
import { initPanels, renderPanel, renderLayers, replacePhoto } from './panels.js';
import { clearSelection } from './selection-engine.js';
import { attachInteraction } from './touch-manager.js';
import { initHome, renderHome, openPhotosAsProject } from './home.js';
import { t, setLang, applyStaticTranslations } from './i18n.js';
import { h, formatBytes, isTouchDevice } from './utils.js';
import { icon } from './icons.js';
import { modal, toast, contextMenu, confirmDialog, promptDialog, Binder, segmented, slider, toggle, selectBox } from './ui-manager.js';
import { renderForExport } from './export-engine.js';
import { openPrintStudio } from './print-studio.js';
import { exportImage, saveBlob, shareBlob, canShareFiles, fileNameFor, FORMATS, ExportTooLargeError } from './export-engine.js';
import { exportProjectFile, exportAllProjects, importBackup, collectGarbage, FILE_EXT } from './project-manager.js';
import { openCropDialog } from './image-editor.js';
import { watchFontLoading, preloadBundledFonts, loadCustomFonts } from './fonts.js';
import { storageEstimate, requestPersistentStorage, db } from './storage-manager.js';
import { assets } from './asset-store.js';
import { bumpFontGeneration } from './text-engine.js';

const APP_VERSION = '1.0.0';
const $ = (id) => document.getElementById(id);

// ---------------- Theme & language ----------------
function applyTheme() {
  const pref = state.settings.theme;
  const dark = pref === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : pref !== 'light';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121318' : '#f4f5f8');
  E.stage?.readColors();
  E.stage?.requestRender();
}

function changeLang(lang) {
  state.settings.lang = lang;
  saveSettings();
  setLang(lang);
  bumpFontGeneration();
  buildRail();
  bus.emit('lang');
  updateTopbar();
}

bus.on('toggle-lang', () => changeLang(state.settings.lang === 'ar' ? 'en' : 'ar'));
bus.on('toggle-theme', () => {
  state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  saveSettings(); applyTheme(); renderHome();
});
bus.on('open-settings', () => openSettings());
bus.on('open-help', () => openHelp());

// ---------------- Screens ----------------
async function showScreen(name) {
  state.screen = name;
  $('home').hidden = name !== 'home';
  $('editor').hidden = name !== 'editor';
  document.body.classList.toggle('in-editor', name === 'editor');
  if (name === 'home') renderHome();
}

async function openEditor(project) {
  clearSelection();
  await showScreen('editor');
  await E.openProject(project);
  try { localStorage.setItem('psp.lastProject', project.id); } catch { /* ignore */ }
  if (history.state?.screen !== 'editor') history.pushState({ screen: 'editor' }, '');
  updateTopbar();
}

async function goHome() {
  if (state.project && state.dirty) await E.save({ quiet: true });
  state.project = null; state.doc = null;
  try { localStorage.removeItem('psp.lastProject'); } catch { /* ignore */ }
  await showScreen('home');
}

window.addEventListener('popstate', () => {
  if (state.screen === 'editor') goHome();
});

// ---------------- Top bar & rail ----------------
const TOOLS = [
  { id: 'select', icon: 'select', key: 'V' },
  { id: 'photo', icon: 'image', action: () => $('file-add').click() },
  { id: 'text', icon: 'text', key: 'T' },
  { id: 'shapes', icon: 'shapes', key: 'U' },
  { id: 'adjust', icon: 'adjust', key: 'A' },
  { id: 'looks', icon: 'looks', key: 'L' },
  { id: 'effects', icon: 'effects', key: 'F' },
  { id: 'stickers', icon: 'sticker', key: 'S' },
  { id: 'draw', icon: 'brush', key: 'B' },
  { id: 'erase', icon: 'eraser', key: 'E' },
  { id: 'marquee', icon: 'select2', key: 'M' },
  { id: 'retouch', icon: 'heal', key: 'J' },
  { id: 'crop', icon: 'crop', key: 'C' },
  { id: 'canvas', icon: 'canvas' },
  { id: 'layers', icon: 'layers', mobileOnly: true },
];

function chooseTool(id) {
  const tool = TOOLS.find((x) => x.id === id);
  if (tool?.action) { tool.action(); return; }
  if (id === 'layers') { setSideTab('layers'); expandSide(true); return; }
  const l = selectedLayer();
  // Auto-select a suitable layer so the tool is immediately useful.
  if (['adjust', 'looks', 'crop', 'effects', 'erase', 'marquee', 'retouch'].includes(id) && (l?.type !== 'image' || (id === 'effects' && l.kind === 'drawing'))) {
    const img = [...state.doc.layers].reverse().find((x) => x.type === 'image' && !x.locked && x.kind !== 'drawing');
    if (img) E.select(img.id);
  }
  if (id === 'text' && l?.type !== 'text') { E.addText(); state.focusText = true; }
  E.setTool(id);
  setSideTab('props');
  expandSide(true);
  if (id === 'crop' && selectedLayer()?.type === 'image' && state.lastToolClick !== 'crop') openCropDialog();
  state.lastToolClick = id;
}

function buildRail() {
  const rail = $('rail');
  rail.replaceChildren(...TOOLS.map((tool) => h('button', {
    class: `rail-btn ${tool.mobileOnly ? 'mobile-only' : ''}`, dataset: { tool: tool.id },
    title: t('tool_' + tool.id) + (tool.key ? ` (${tool.key})` : ''), 'aria-label': t('tool_' + tool.id),
    onclick: () => chooseTool(tool.id),
  }, icon(tool.icon, 22), h('span', null, t('tool_' + tool.id)))));
  updateRail();
}

function updateRail() {
  document.querySelectorAll('.rail-btn').forEach((b) => {
    const on = b.dataset.tool === state.tool || (b.dataset.tool === 'layers' && sideTab === 'layers' && sideExpanded && isMobile());
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
}

function updateTopbar() {
  if (!state.project) return;
  $('project-name').textContent = state.project.name;
  $('btn-undo').disabled = !E.history.canUndo;
  $('btn-redo').disabled = !E.history.canRedo;
  $('zoom-pct').textContent = Math.round((E.stage?.view.zoom || 1) * 100) + '%';
  $('doc-size').textContent = state.doc ? `${state.doc.width} × ${state.doc.height}` : '';
}

let sideTab = 'props';
let sideExpanded = true;
const isMobile = () => matchMedia('(max-width: 899px)').matches;
function setSideTab(tab) {
  sideTab = tab;
  $('side').dataset.tab = tab;
  document.querySelectorAll('.side-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  updateRail();
}
function expandSide(v) {
  sideExpanded = v;
  $('side').classList.toggle('collapsed', !v);
  $('side-toggle').replaceChildren(icon(v ? 'chevDown' : 'chevUp', 18));
  $('side-toggle').setAttribute('aria-expanded', v);
  updateRail();
}

function setupEditorChrome() {
  $('btn-home').append(icon('home'));
  $('btn-undo').append(icon('undo'));
  $('btn-redo').append(icon('redo'));
  $('btn-save').append(icon('save'));
  $('btn-more').append(icon('more'));
  $('btn-export').prepend(icon('export', 18));
  $('zoom-out').append(icon('minus', 18));
  $('zoom-in').append(icon('plus', 18));
  $('zoom-fit').append(icon('fit', 18));

  $('btn-home').onclick = () => history.state?.screen === 'editor' ? history.back() : goHome();
  $('btn-undo').onclick = () => E.undo();
  $('btn-redo').onclick = () => E.redo();
  $('btn-save').onclick = () => E.save();
  $('btn-export').onclick = () => openExport();
  $('btn-more').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); moreMenu(r.left, r.bottom + 4); };
  $('project-name').onclick = renameCurrent;
  $('zoom-in').onclick = () => E.stage.zoomBy(1.25);
  $('zoom-out').onclick = () => E.stage.zoomBy(0.8);
  $('zoom-fit').onclick = () => E.stage.fit();
  $('zoom-pct').onclick = () => E.stage.zoomTo(1);
  document.querySelectorAll('.side-tab').forEach((b) => { b.onclick = () => { setSideTab(b.dataset.tab); expandSide(true); }; });
  $('side-toggle').onclick = () => expandSide(!sideExpanded);
  $('file-add').onchange = async (e) => { await E.addImageFiles(e.target.files); e.target.value = ''; };

  bus.on('doc', updateTopbar);
  bus.on('view', updateTopbar);
  bus.on('project', updateTopbar);
  bus.on('tool', updateRail);
  bus.on('saving', (v) => { $('save-state').textContent = v ? t('saving') : ''; });
  bus.on('fonts', () => { renderLayers(); });
  setSideTab('props');
  expandSide(!isMobile());
}

async function renameCurrent() {
  const n = await promptDialog(t('renameProject'), state.project.name);
  if (!n) return;
  state.project.name = n;
  updateTopbar();
  E.save({ quiet: true });
}

function moreMenu(x, y) {
  contextMenu(x, y, [
    { label: t('save'), icon: 'save', hint: 'Ctrl+S', onClick: () => E.save() },
    { label: t('saveAs'), icon: 'copy', hint: 'Ctrl+Shift+S', onClick: saveAsFlow },
    { label: t('renameProject'), icon: 'text', onClick: renameCurrent },
    { label: t('exportProjectFile'), icon: 'download', onClick: exportProjectFlow },
    { label: t('printPdf'), icon: 'print', hint: 'Ctrl+P', onClick: openPrintFromEditor },
    '-',
    { label: t('settings'), icon: 'settings', onClick: openSettings },
    { label: t('help'), icon: 'help', onClick: openHelp },
  ]);
}

async function openPrintFromEditor() {
  const d = state.doc;
  const busy = toast(t('rendering'), { timeout: 0 });
  let canvas;
  try {
    // Enough pixels for an A4 page at 300 DPI, never fewer than the design itself.
    const scale = Math.min(4, Math.max(1, 3508 / Math.max(d.width, d.height)));
    canvas = await renderForExport(d, { scale, flatten: '#ffffff' });
  } catch (e) {
    console.error(e);
    toast(t('exportFailed') + ' ' + (e.message || ''), { type: 'error' });
    return;
  } finally { busy.remove(); }
  const square = Math.abs(d.width / d.height - 1) < 0.02;
  const portraitSmall = d.width < d.height && d.width / d.height > 0.7 && d.width / d.height < 0.85;
  await openPrintStudio({ sources: [canvas], name: state.project.name, defaultMode: square || portraitSmall ? undefined : 'fit' });
}

async function saveAsFlow() {
  const n = await promptDialog(t('saveAs'), state.project.name + ' ' + t('copySuffix'));
  if (n) await E.saveAs(n);
}

async function exportProjectFlow() {
  await E.save({ quiet: true });
  const blob = await exportProjectFile(state.project);
  await saveBlob(blob, `${state.project.name}.${FILE_EXT}`);
}

// ---------------- Layer context menu ----------------
function layerMenu(x, y, l) {
  if (!l) {
    contextMenu(x, y, [
      { label: t('addPhoto'), icon: 'image', onClick: () => $('file-add').click() },
      { label: t('addText'), icon: 'text', onClick: () => chooseTool('text') },
      { label: t('fitView'), icon: 'fit', onClick: () => E.stage.fit() },
    ]);
    return;
  }
  contextMenu(x, y, [
    l.type === 'text' ? { label: t('editText'), icon: 'text', onClick: () => { state.focusText = true; E.setTool('text'); expandSide(true); } } : null,
    l.type === 'image' ? { label: t('crop'), icon: 'crop', onClick: () => openCropDialog(l) } : null,
    l.type === 'image' ? { label: t('adjust'), icon: 'adjust', onClick: () => chooseTool('adjust') } : null,
    { label: t('duplicate'), icon: 'copy', hint: 'Ctrl+D', onClick: () => E.duplicate(l.id) },
    { label: t('bringFront'), icon: 'top', onClick: () => E.arrange('front', l.id) },
    { label: t('sendBack'), icon: 'bottom', onClick: () => E.arrange('back', l.id) },
    { label: t('flipH'), icon: 'flipH', onClick: () => E.flip('h') },
    { label: l.locked ? t('unlock') : t('lock'), icon: l.locked ? 'unlock' : 'lock', onClick: () => E.toggleLock(l.id) },
    { label: t('hide'), icon: 'eyeOff', onClick: () => E.toggleVisible(l.id) },
    '-',
    { label: t('delete'), icon: 'trash', hint: 'Del', danger: true, onClick: () => E.deleteLayer(l.id) },
  ]);
}

// ---------------- Export ----------------
async function openExport() {
  if (!state.doc) return;
  const s = state.settings;
  const o = { format: s.exportFormat, quality: Math.round(s.exportQuality * 100), scale: 1, transparent: state.doc.background.type === 'transparent', dpi: s.dpi, name: state.project.name };
  const binder = new Binder();
  const dims = h('strong', { class: 'export-dims' });
  const nameIn = h('input', { class: 'input', type: 'text', value: o.name });
  nameIn.oninput = () => { o.name = nameIn.value; };
  let body;
  const update = () => {
    const W = Math.round(state.doc.width * o.scale), H = Math.round(state.doc.height * o.scale);
    dims.textContent = `${W} × ${H} px`;
    body?.querySelector('.quality-wrap')?.toggleAttribute('hidden', !FORMATS[o.format].lossy);
    body?.querySelector('.transparent-wrap')?.toggleAttribute('hidden', !FORMATS[o.format].alpha);
  };
  binder.add(update);
  const status = h('p', { class: 'export-status muted small', role: 'status' });
  body = h('div', { class: 'form export-form' },
    segmented(binder, { label: t('format'), options: [{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }], get: () => o.format, set: (v) => { o.format = v; binder.refresh(); } }),
    h('div', { class: 'quality-wrap' }, slider(binder, { label: t('quality'), min: 10, max: 100, def: 92, unit: '%', get: () => o.quality, set: (v) => { o.quality = v; } })),
    segmented(binder, { label: t('sizeScale'), options: [0.25, 0.5, 1, 2, 3, 4].map((x) => ({ value: x, label: `${x}×` })), get: () => o.scale, set: (v) => { o.scale = v; binder.refresh(); } }),
    h('div', { class: 'info-row' }, h('span', { class: 'muted' }, t('outputSize')), dims),
    h('div', { class: 'transparent-wrap' }, toggle(binder, { label: t('transparentBgExport'), get: () => o.transparent, set: (v) => { o.transparent = v; } })),
    h('label', { class: 'field' }, h('span', null, t('dpiMeta')), (() => { const i = h('input', { class: 'input', type: 'number', min: 0, max: 2400, value: o.dpi, inputmode: 'numeric' }); i.oninput = () => { o.dpi = Number(i.value) || 0; }; return i; })()),
    h('label', { class: 'field' }, h('span', null, t('fileName')), nameIn),
    status);
  update();

  let lastBlob = null, lastKey = '';
  const render = async () => {
    const key = JSON.stringify(o) + E.history.index;
    if (lastBlob && key === lastKey) return lastBlob;
    status.textContent = t('rendering');
    try {
      const blob = await exportImage(state.doc, { format: o.format, quality: o.quality / 100, scale: o.scale, transparent: o.transparent, dpi: o.dpi });
      status.textContent = `${t('ready')} · ${formatBytes(blob.size)}`;
      lastBlob = blob; lastKey = key;
      state.settings.exportFormat = o.format; state.settings.exportQuality = o.quality / 100; saveSettings();
      return blob;
    } catch (e) {
      console.error(e);
      status.textContent = '';
      if (e instanceof ExportTooLargeError) toast(t('exportTooLarge', { size: e.message }), { type: 'error', timeout: 8000 });
      else if (e.message === 'webp-unsupported') toast(t('webpUnsupported'), { type: 'error', timeout: 6000 });
      else toast(t('exportFailed') + ' ' + (e.message || ''), { type: 'error', timeout: 6000 });
      return null;
    }
  };

  const actions = [
    { label: t('cancel'), value: false },
    { label: t('printPdf'), onClick: () => { setTimeout(openPrintFromEditor, 250); return true; } },
    { label: t('download'), primary: true, onClick: async () => {
      const blob = await render();
      if (!blob) return false;
      const ok = await saveBlob(blob, fileNameFor(o.name, o.format));
      if (ok) toast(t('exported'), { type: 'success' });
      return ok;
    } },
  ];
  if (navigator.share && isTouchDevice()) {
    actions.splice(1, 0, { label: t('share'), onClick: async () => {
      const blob = await render();
      if (!blob) return false;
      const fname = fileNameFor(o.name, o.format);
      if (!canShareFiles(blob, fname)) { toast(t('shareUnsupported'), { type: 'error' }); return false; }
      try { await shareBlob(blob, fname, o.name); return true; } catch (e) {
        if (e.name === 'AbortError') return false;
        // User activation may have expired while rendering: offer a second tap.
        toast(t('readyToShare'), { timeout: 10000, action: { label: t('share'), onClick: () => shareBlob(blob, fname, o.name).catch(() => {}) } });
        return true;
      }
    } });
  }
  await modal({ title: t('exportImage'), body, actions });
}

// ---------------- Settings ----------------
async function openSettings() {
  const s = state.settings;
  const binder = new Binder();
  const est = await storageEstimate();
  const projects = await db.getAllKeys('projects').catch(() => []);
  const swInfo = h('span', { class: 'muted' }, '…');
  getSwStatus().then((info) => { swInfo.textContent = info; });

  const body = h('div', { class: 'form settings-form' },
    h('h3', { class: 'panel-title' }, t('general')),
    segmented(binder, { label: t('language'), options: [{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }], get: () => s.lang, set: (v) => { changeLang(v); } }),
    segmented(binder, { label: t('theme'), options: [{ value: 'dark', label: t('dark') }, { value: 'light', label: t('light') }, { value: 'system', label: t('system') }], get: () => s.theme, set: (v) => { s.theme = v; saveSettings(); applyTheme(); } }),
    toggle(binder, { label: t('autosave'), get: () => s.autosave, set: (v) => { s.autosave = v; saveSettings(); } }),
    h('h3', { class: 'panel-title' }, t('exportDefaults')),
    selectBox(binder, { label: t('format'), options: [{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }], get: () => s.exportFormat, set: (v) => { s.exportFormat = v; saveSettings(); } }),
    slider(binder, { label: t('quality'), min: 10, max: 100, def: 92, unit: '%', get: () => Math.round(s.exportQuality * 100), set: (v, f) => { s.exportQuality = v / 100; if (f) saveSettings(); } }),
    slider(binder, { label: t('defaultDpi'), min: 72, max: 600, step: 1, def: 300, get: () => s.dpi, set: (v, f) => { s.dpi = v; if (f) saveSettings(); } }),
    h('h3', { class: 'panel-title' }, t('storageOffline')),
    h('div', { class: 'info-row' }, h('span', null, t('projectsSaved')), h('strong', null, String(projects.length))),
    h('div', { class: 'info-row' }, h('span', null, t('storageUsed')), h('strong', null, est ? `${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : '—')),
    h('div', { class: 'info-row' }, h('span', null, t('offlineCache')), swInfo),
    h('div', { class: 'info-row' }, h('span', null, t('version')), h('strong', null, APP_VERSION)),
    h('div', { class: 'btn-grid' },
      h('button', { class: 'btn', onclick: backupAll }, icon('download', 18), t('backupAll')),
      h('button', { class: 'btn', onclick: restoreBackup }, icon('upload', 18), t('restoreBackup')),
      h('button', { class: 'btn', onclick: checkForUpdate }, icon('reset', 18), t('checkUpdates')),
      h('button', { class: 'btn btn-danger-soft', onclick: clearCache }, icon('trash', 18), t('clearCache'))),
    h('p', { class: 'muted small' }, t('iosNote')));
  await modal({ title: t('settings'), body, actions: [{ label: t('done'), value: true, primary: true }] });
}

async function backupAll() {
  const blob = await exportAllProjects();
  const d = new Date().toISOString().slice(0, 10);
  await saveBlob(blob, `photo-studio-backup-${d}.${FILE_EXT}`);
}

async function restoreBackup() {
  const input = h('input', { type: 'file', accept: `.${FILE_EXT},.json,application/json` });
  input.onchange = async () => {
    const f = input.files[0];
    if (!f) return;
    try {
      const list = await importBackup(f);
      toast(t('importedProjects', { n: list.length }), { type: 'success' });
      if (state.screen === 'home') renderHome();
    } catch { toast(t('importFailed'), { type: 'error' }); }
  };
  input.click();
}

// ---------------- Help ----------------
function openHelp() {
  const sc = [
    ['Ctrl+Z', t('undo')], ['Ctrl+Y / Ctrl+Shift+Z', t('redo')], ['Ctrl+S', t('save')], ['Ctrl+Shift+S', t('saveAs')],
    ['Ctrl+E', t('exportImage')], ['Ctrl+O', t('addPhoto')], ['Ctrl+D', t('duplicate')], ['Delete', t('delete')],
    ['← ↑ → ↓', t('nudge')], ['Shift + ←↑→↓', t('nudge10')], ['[ / ]', t('sendBackward') + ' / ' + t('bringForward')],
    ['Ctrl+0', t('fitView')], ['Ctrl+1', '100%'], ['Ctrl + / −', t('zoom')], [t('spaceDrag'), t('pan')],
    ['V T U A L F S B E M J C', t('toolKeys')], ['Esc', t('deselect')], ['Shift', t('shiftHint')], ['Alt', t('altHint')],
  ];
  const body = h('div', { class: 'help' },
    h('h3', { class: 'panel-title' }, t('gettingStarted')),
    h('ol', null, ['help1', 'help2', 'help3', 'help4', 'help5'].map((k) => h('li', null, t(k)))),
    h('h3', { class: 'panel-title' }, t('touchGestures')),
    h('ul', null, ['gest1', 'gest2', 'gest3', 'gest4', 'gest5'].map((k) => h('li', null, t(k)))),
    h('h3', { class: 'panel-title' }, t('shortcuts')),
    h('table', { class: 'shortcut-table' }, sc.map(([k, v]) => h('tr', null, h('td', null, h('kbd', null, k)), h('td', null, v)))),
    h('h3', { class: 'panel-title' }, t('offlineUse')),
    h('p', null, t('offlineHelp')));
  modal({ title: t('help'), body, wide: true, actions: [{ label: t('done'), value: true, primary: true }] });
}

// ---------------- Shortcuts, paste, drop ----------------
function isTyping(e) {
  const el = e.target;
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function onKey(e) {
  if (state.screen !== 'editor' || document.querySelector('.modal-overlay')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 's') { e.preventDefault(); if (e.shiftKey) saveAsFlow(); else E.save(); return; }
  if (isTyping(e)) return;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? E.redo() : E.undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); E.redo(); return; }
  if (mod && k === 'e') { e.preventDefault(); openExport(); return; }
  if (mod && k === 'p') { e.preventDefault(); openPrintFromEditor(); return; }
  if (mod && k === 'o') { e.preventDefault(); $('file-add').click(); return; }
  if (mod && k === 'd') { e.preventDefault(); E.duplicate(); return; }
  if (mod && (k === '0')) { e.preventDefault(); E.stage.fit(); return; }
  if (mod && (k === '1')) { e.preventDefault(); E.stage.zoomTo(1); return; }
  if (mod && (k === '=' || k === '+')) { e.preventDefault(); E.stage.zoomBy(1.25); return; }
  if (mod && (k === '-')) { e.preventDefault(); E.stage.zoomBy(0.8); return; }
  if (mod) return;
  if (k === 'delete' || k === 'backspace') { if (state.selectedId) { e.preventDefault(); E.deleteLayer(); } return; }
  if (k === 'escape') { E.select(null); E.setTool('select'); return; }
  if (k.startsWith('arrow')) {
    if (!state.selectedId) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    E.nudge(k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0);
    return;
  }
  if (k === '[') { E.arrange('backward'); return; }
  if (k === ']') { E.arrange('forward'); return; }
  const tool = TOOLS.find((x) => x.key && x.key.toLowerCase() === k);
  if (tool) chooseTool(tool.id);
}

function setupDropAndPaste() {
  const wrap = $('stage-wrap');
  let depth = 0;
  window.addEventListener('dragenter', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { depth++; document.body.classList.add('dragging-files'); } });
  window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) document.body.classList.remove('dragging-files'); });
  window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', async (e) => {
    depth = 0; document.body.classList.remove('dragging-files');
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    if (state.screen === 'editor') await E.addImageFiles(files);
    else {
      const proj = files.find((f) => /\.(pspro|json)$/i.test(f.name));
      if (proj) {
        try { const list = await importBackup(proj); if (list[0]) openEditor(list[0]); } catch { toast(t('importFailed'), { type: 'error' }); }
      } else openPhotosAsProject(files);
    }
  });
  wrap.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('paste', async (e) => {
    if (isTyping(e)) return;
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    if (state.screen === 'editor') await E.addImageFiles(files);
    else openPhotosAsProject(files);
  });
}

// ---------------- Service worker / offline ----------------
let swReg = null;
async function setupServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  try {
    swReg = await navigator.serviceWorker.register('./service-worker.js');
    const notify = () => {
      toast(t('updateAvailable'), {
        timeout: 0,
        action: { label: t('updateNow'), onClick: async () => { if (state.dirty) await E.save({ quiet: true }); swReg.waiting?.postMessage({ type: 'SKIP_WAITING' }); } },
      });
    };
    if (swReg.waiting && navigator.serviceWorker.controller) notify();
    swReg.addEventListener('updatefound', () => {
      const nw = swReg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed') {
          if (navigator.serviceWorker.controller) notify();
          else toast(t('offlineReady'), { type: 'success' });
        }
      });
    });
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    });
  } catch (e) { console.warn('SW registration failed', e); }
}

function getSwStatus() {
  return new Promise((resolve) => {
    const c = navigator.serviceWorker?.controller;
    if (!c) { resolve(t('swNotActive')); return; }
    const ch = new MessageChannel();
    const timer = setTimeout(() => resolve(t('swActive')), 1500);
    ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(`${t('swActive')} · v${e.data.version} · ${e.data.count} ${t('files')}`); };
    c.postMessage({ type: 'STATUS' }, [ch.port2]);
  });
}

async function checkForUpdate() {
  if (!swReg) { toast(t('swNotActive')); return; }
  try {
    await swReg.update();
    if (!swReg.waiting && !swReg.installing) toast(t('upToDate'), { type: 'success' });
  } catch { toast(t('updateCheckFailed'), { type: 'error' }); }
}

async function clearCache() {
  if (!(await confirmDialog(t('confirmClearCache'), { okLabel: t('clearCache'), danger: true }))) return;
  if (state.dirty) await E.save({ quiet: true });
  try {
    for (const k of await caches.keys()) await caches.delete(k);
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  } catch (e) { console.warn(e); }
  location.reload();
}

function setupOnlineStatus() {
  const upd = () => { document.body.classList.toggle('is-offline', !navigator.onLine); bus.emit('online'); };
  window.addEventListener('online', upd);
  window.addEventListener('offline', upd);
  upd();
}

// ---------------- Boot ----------------
async function boot() {
  setLang(state.settings.lang);
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (state.settings.theme === 'system') applyTheme(); });
  applyStaticTranslations();

  E.initStage($('stage'));
  attachInteraction($('stage'), {
    onContextMenu: (x, y, l) => layerMenu(x, y, l),
    onDoubleTap: (l) => {
      if (l.type === 'text') { state.focusText = true; E.setTool('text'); setSideTab('props'); expandSide(true); }
      else if (l.type === 'image' && l.placeholder) replacePhoto();
      else if (l.type === 'image') openCropDialog(l);
      else if (l.type === 'shape') { E.setTool('shapes'); expandSide(true); }
    },
    onPicked: () => { renderPanel(); toast(t('colorPicked'), { timeout: 1500 }); },
    onPaintBlocked: (r) => toast(r === 'needs-source' ? t('cloneNeedsSource') : ['erase', 'retouch', 'marquee'].includes(state.tool) ? t('eraseNeedsImage') : t('layerLocked')),
  });
  bus.on('tool', () => {
    const painting = ['draw', 'erase', 'retouch', 'marquee'].includes(state.tool);
    E.stage.hideHandles = painting;
    if (state.tool !== 'marquee') clearSelection();
    if (state.tool !== 'retouch') state.cloneSetting = false;
    if (!painting) { state.picking = false; E.stage.brushCursor = null; $('stage').style.cursor = ''; }
    else if (state.tool === 'marquee') $('stage').style.cursor = 'crosshair';
    E.stage.requestRender();
    updateRail();
  });
  setupEditorChrome();
  buildRail();
  initPanels();
  initHome(openEditor);
  window.addEventListener('keydown', onKey);
  setupDropAndPaste();
  setupOnlineStatus();
  watchFontLoading();
  window.addEventListener('beforeunload', () => { if (state.dirty && state.project) E.save({ quiet: true }); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.dirty && state.project) E.save({ quiet: true }); });
  matchMedia('(max-width: 899px)').addEventListener?.('change', () => { updateRail(); E.stage.fit(); });

  await loadCustomFonts();
  await showScreen('home');
  $('splash')?.remove();
  preloadBundledFonts();
  requestPersistentStorage();
  setupServiceWorker();
  collectGarbage().catch(() => {});

  // Recover the project that was open when the app was closed.
  let last = null;
  try { last = localStorage.getItem('psp.lastProject'); } catch { /* ignore */ }
  if (last) {
    const { loadProject } = await import('./project-manager.js');
    const p = await loadProject(last).catch(() => null);
    if (p) { await openEditor(p); toast(t('restoredSession'), { timeout: 2500 }); }
  }
}

boot().catch((e) => {
  console.error(e);
  document.body.append(h('div', { class: 'fatal' }, h('h2', null, 'Photo Studio Pro'), h('p', null, String(e.message || e))));
});

export { assets };
