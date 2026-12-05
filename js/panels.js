// Contextual property panels and the layers panel.
import { state, bus, selectedLayer } from './state.js';
import * as E from './editor.js';
import { h, debounce, throttle, round } from './utils.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import {
  Binder, slider, colorPicker, segmented, toggle, selectBox, numberField, section, iconButton, button,
  promptDialog, toast,
} from './ui-manager.js';
import { BLEND_MODES, SHAPES, layerIndex } from './layer-manager.js';
import { ADJUSTMENT_GROUPS, LOOKS, processImageData, isNeutral } from './filter-engine.js';
import {
  BUILTIN_FONTS, customFonts, TEXT_PRESETS, applyTextStyle, extractTextStyle, syncTextBox, drawText, layoutText,
} from './text-engine.js';
import { drawShape } from './shape-engine.js';
import { renderLayerThumb } from './canvas-engine.js';
import { assets } from './asset-store.js';
import { openCropDialog, openCanvasSizeDialog, openResizeDialog, rotateCanvas, flipCanvas, canvasToLayer } from './image-editor.js';
import { importFontFile } from './fonts.js';
import { resizeCanvas, createImageLayer, createTextLayer, addLayer, coverCrop } from './layer-manager.js';
import { EFFECTS, EFFECT_CONTROLS } from './effects-engine.js';
import { PATTERNS, paintBackground } from './canvas-engine.js';
import { addAssetFromBlob } from './asset-store.js';
import {
  STICKER_SETS, EMOJI, stickerSvg, svgBlob, listUserStickers, addUserStickers, deleteUserSticker, recentStickers, pushRecentSticker,
} from './stickers.js';
import { brush, saveBrush, BRUSH_TYPES, clearMask, newDrawingLayer, RETOUCH_MODES } from './drawing-engine.js';
import { openRemoveBackground } from './bg-remover.js';
import { selection, saveSelectionPrefs, hasSelection, clearSelection, maskSelection, selectionToLayer, invertSelection, selectAll } from './selection-engine.js';
import { confirmDialog } from './ui-manager.js';

const L = () => selectedLayer();
let binder = new Binder();
let panelKey = '';
let propsEl, layerListEl;

export function initPanels() {
  propsEl = document.getElementById('props');
  layerListEl = document.getElementById('layer-list');
  bus.on('select', renderPanel);
  bus.on('tool', renderPanel);
  bus.on('project', renderPanel);
  bus.on('doc', () => { maybeRebuild(); binder.refresh(); renderLayersSoon(); });
  bus.on('live', () => { binder.refresh(); thumbsSoon(); });
  bus.on('select', renderLayersSoon);
  bus.on('lang', () => { panelKey = ''; renderPanel(); renderLayers(); });
  initLayerActions();
  bus.on('lang', initLayerActions);
  bus.on('selection', () => { if (state.tool === 'marquee') renderPanel(); });
  bus.on('brush', () => { if (state.tool === 'retouch') renderPanel(); });
}

function currentKey() {
  const l = L();
  return [state.tool, l?.id || '', l?.type || '', l?.shape || '', l?.fillMode || '', l?.shadow?.enabled, l?.bg?.enabled, l?.stroke?.width > 0, state.doc?.background.type, state.doc?.background.gradient?.kind, l?.adjustments?.fx?.id, l?.border?.width > 0, l?.extrude?.depth > 0, l?.stroke2?.width > 0, !!l?.maskId, l?.kind].join('|');
}

function maybeRebuild() {
  if (currentKey() !== panelKey) renderPanel();
}

/** Setter helper: live while dragging, commit when final. */
const setter = (fn) => (v, final) => {
  const l = L();
  if (!l) return;
  fn(l, v);
  if (l.type === 'text') syncTextBox(l);
  if (final) E.commit(); else E.live();
};

export function renderPanel() {
  if (!propsEl || !state.doc) return;
  binder = new Binder();
  panelKey = currentKey();
  const l = L();
  let content;
  switch (state.tool) {
    case 'text': content = l?.type === 'text' ? textPanel() : emptyPanel('text'); break;
    case 'shapes': content = shapesPanel(l?.type === 'shape' ? l : null); break;
    case 'adjust': content = l?.type === 'image' ? adjustPanel() : emptyPanel('image'); break;
    case 'looks': content = l?.type === 'image' ? looksPanel() : emptyPanel('image'); break;
    case 'crop': content = l?.type === 'image' ? cropPanel() : emptyPanel('image'); break;
    case 'canvas': content = designPanel(true); break;
    case 'effects': content = l?.type === 'image' && l.kind !== 'drawing' ? effectsPanel() : emptyPanel('image'); break;
    case 'stickers': content = stickersPanel(); break;
    case 'draw': content = drawPanel(); break;
    case 'erase': content = l?.type === 'image' ? erasePanel() : emptyPanel('image'); break;
    case 'marquee': content = l?.type === 'image' ? marqueePanel() : emptyPanel('image'); break;
    case 'retouch': content = l?.type === 'image' && l.kind !== 'drawing' ? retouchPanel() : emptyPanel('image'); break;
    default: content = l ? layerPanel() : designPanel(false);
  }
  const scrollTop = propsEl.scrollTop;
  propsEl.replaceChildren(content);
  propsEl.scrollTop = scrollTop;
}

function emptyPanel(kind) {
  const hasImage = state.doc.layers.some((x) => x.type === 'image');
  if (kind === 'image') {
    return section(null,
      h('div', { class: 'empty' },
        icon('image', 36),
        h('p', null, hasImage ? t('selectImageFirst') : t('noImageYet')),
        hasImage
          ? button(t('selectTopImage'), () => { const img = [...state.doc.layers].reverse().find((x) => x.type === 'image'); if (img) E.select(img.id); }, { cls: 'btn-primary' })
          : button(t('addPhoto'), () => document.getElementById('file-add').click(), { cls: 'btn-primary', iconName: 'image' })));
  }
  return section(null, h('div', { class: 'empty' }, icon('text', 36), h('p', null, t('selectTextFirst')),
    button(t('addText'), () => E.addText(), { cls: 'btn-primary', iconName: 'plus' })));
}

// ---------------- Design (no selection) ----------------
const SIZE_PRESETS = [
  { id: 'square', w: 1080, h: 1080 }, { id: 'portrait', w: 1080, h: 1350 }, { id: 'story', w: 1080, h: 1920 },
  { id: 'landscape', w: 1920, h: 1080 }, { id: 'ytThumb', w: 1280, h: 720 }, { id: 'fbCover', w: 1640, h: 624 },
  { id: 'a4', w: 2480, h: 3508 }, { id: 'photo4x6', w: 1200, h: 1800 },
];

function designPanel(full) {
  const d = state.doc;
  const parts = [
    section(t('design'),
      h('div', { class: 'info-row' }, h('span', { class: 'muted' }, t('size')), h('strong', null, `${d.width} × ${d.height} px`)),
      ...backgroundControls()),
    section(t('canvas'),
      h('div', { class: 'btn-grid' },
        button(t('canvasSize'), openCanvasSizeDialog, { iconName: 'canvas' }),
        button(t('resizeImage'), openResizeDialog, { iconName: 'fit' }),
        button(t('rotateLeft'), () => rotateCanvas(false), { iconName: 'rotL' }),
        button(t('rotateRight'), () => rotateCanvas(true), { iconName: 'rotR' }),
        button(t('flipH'), () => flipCanvas(true), { iconName: 'flipH' }),
        button(t('flipV'), () => flipCanvas(false), { iconName: 'flipV' }))),
  ];
  if (full) {
    parts.push(section(t('sizePresets'),
      h('p', { class: 'muted small' }, t('sizePresetsHelp')),
      h('div', { class: 'preset-list' }, SIZE_PRESETS.map((p) => h('button', {
        class: 'preset-item',
        onclick: () => { resizeCanvas(state.doc, p.w, p.h); E.commit(); E.stage.fit(); renderPanel(); },
      }, h('span', { class: 'preset-shape', style: { aspectRatio: `${p.w}/${p.h}` } }), h('span', null, t('preset_' + p.id)), h('small', null, `${p.w}×${p.h}`))))));
  } else {
    parts.push(section(null, h('p', { class: 'muted small hint' }, t('designHint'))));
  }
  return h('div', null, parts);
}

// ---------------- Common layer panel ----------------
function layerPanel() {
  const l = L();
  const typeActions = {
    image: [
      button(t('adjust'), () => E.setTool('adjust'), { iconName: 'adjust' }),
      button(t('looks'), () => E.setTool('looks'), { iconName: 'looks' }),
      button(t('tool_effects'), () => E.setTool('effects'), { iconName: 'effects' }),
      button(t('crop'), () => openCropDialog(), { iconName: 'crop' }),
      button(t('tool_erase'), () => E.setTool('erase'), { iconName: 'eraser' }),
      button(t('tool_marquee'), () => E.setTool('marquee'), { iconName: 'select2' }),
      button(t('removeBackground'), () => openRemoveBackground(L()), { iconName: 'sparkle' }),
      button(t('tool_retouch'), () => E.setTool('retouch'), { iconName: 'heal' }),
    ],
    text: [button(t('editText'), () => E.setTool('text'), { iconName: 'text', cls: 'btn-primary' })],
    shape: [button(t('shapeStyle'), () => E.setTool('shapes'), { iconName: 'shapes', cls: 'btn-primary' })],
  }[l.type];

  return h('div', null,
    section(null,
      h('div', { class: 'layer-head' }, h('span', { class: 'badge' }, t('type_' + l.type)), h('strong', { class: 'ellipsis' }, layerName(l))),
      l.placeholder ? h('div', { class: 'placeholder-cta' }, h('p', { class: 'muted small' }, t('placeholderHint')), button(t('replacePhoto'), replacePhoto, { iconName: 'image', cls: 'btn-primary btn-block' })) : null,
      h('div', { class: 'btn-grid' }, l.kind === 'drawing' ? [button(t('tool_draw'), () => E.setTool('draw'), { iconName: 'brush', cls: 'btn-primary' })] : typeActions)),
    l.locked ? section(null, h('p', { class: 'muted' }, t('layerLocked')), button(t('unlock'), () => E.toggleLock(), { iconName: 'unlock' })) : null,
    transformSection(l),
    l.type === 'image' && l.kind !== 'drawing' ? photoStyleSection() : null,
    section(t('appearance'),
      slider(binder, { label: t('opacity'), min: 0, max: 100, def: 100, unit: '%', get: () => Math.round((L()?.opacity ?? 1) * 100), set: setter((x, v) => { x.opacity = v / 100; }) }),
      selectBox(binder, {
        label: t('blendMode'),
        options: BLEND_MODES.map((m) => ({ value: m, label: t('blend_' + m) })),
        get: () => L()?.blend || 'source-over',
        set: setter((x, v) => { x.blend = v; }),
      })),
    arrangeSection());
}

function transformSection(l) {
  const isText = l.type === 'text';
  return section(t('transform'),
    h('div', { class: 'num-grid' },
      numberField(binder, { label: 'X', get: () => L()?.x ?? 0, set: setter((x, v) => { x.x = v; }) }),
      numberField(binder, { label: 'Y', get: () => L()?.y ?? 0, set: setter((x, v) => { x.y = v; }) }),
      isText
        ? numberField(binder, { label: t('fontSizeShort'), min: 1, max: 5000, get: () => L()?.fontSize ?? 0, set: setter((x, v) => { x.fontSize = v; }) })
        : numberField(binder, { label: t('wShort'), min: 1, max: 60000, get: () => L()?.w ?? 0, set: setter((x, v) => { x.w = v; }) }),
      isText ? null : numberField(binder, { label: t('hShort'), min: 1, max: 60000, get: () => L()?.h ?? 0, set: setter((x, v) => { x.h = v; }) })),
    slider(binder, { label: t('rotation'), min: -180, max: 180, def: 0, unit: '°', get: () => L()?.rotation ?? 0, set: setter((x, v) => { x.rotation = v; }) }),
    h('div', { class: 'icon-row' },
      iconButton('rotL', t('rotateLeft'), () => E.rotateBy(-90)),
      iconButton('rotR', t('rotateRight'), () => E.rotateBy(90)),
      iconButton('flipH', t('flipH'), () => E.flip('h')),
      iconButton('flipV', t('flipV'), () => E.flip('v')),
      iconButton('fit', t('fitCanvas'), () => E.fitLayer('contain')),
      iconButton('canvas', t('fillCanvas'), () => E.fitLayer('cover'))),
    h('div', { class: 'icon-row' },
      iconButton('alignL', t('alignLeft'), () => E.align('left')),
      iconButton('alignCH', t('alignHCenter'), () => E.align('hcenter')),
      iconButton('alignR', t('alignRight'), () => E.align('right')),
      iconButton('alignT', t('alignTop'), () => E.align('top')),
      iconButton('alignCV', t('alignVCenter'), () => E.align('vcenter')),
      iconButton('alignB', t('alignBottom'), () => E.align('bottom'))));
}

function arrangeSection() {
  const l = L();
  return section(t('arrange'),
    h('div', { class: 'icon-row' },
      iconButton('top', t('bringFront'), () => E.arrange('front')),
      iconButton('up', t('bringForward'), () => E.arrange('forward')),
      iconButton('down', t('sendBackward'), () => E.arrange('backward')),
      iconButton('bottom', t('sendBack'), () => E.arrange('back')),
      iconButton(l.locked ? 'unlock' : 'lock', l.locked ? t('unlock') : t('lock'), () => { E.toggleLock(); renderPanel(); }),
      iconButton(l.visible ? 'eye' : 'eyeOff', l.visible ? t('hide') : t('show'), () => { E.toggleVisible(); renderPanel(); })),
    h('div', { class: 'btn-grid' },
      button(t('duplicate'), () => E.duplicate(), { iconName: 'copy' }),
      button(t('delete'), () => E.deleteLayer(), { iconName: 'trash', cls: 'btn-danger-soft' })));
}

// ---------------- Text ----------------
function textPanel() {
  const textarea = h('textarea', { class: 'input text-input', rows: 3, dir: 'auto', spellcheck: false, 'aria-label': t('text') });
  const commitText = debounce(() => E.commit(), 600);
  textarea.addEventListener('input', () => {
    const l = L(); if (!l) return;
    l.text = textarea.value;
    syncTextBox(l);
    E.live();
    commitText();
  });
  textarea.addEventListener('blur', () => commitText.flush());
  binder.add(() => { if (document.activeElement !== textarea) textarea.value = L()?.text ?? ''; });
  textarea.value = L()?.text ?? '';
  if (state.focusText) { state.focusText = false; setTimeout(() => { textarea.focus(); textarea.select(); }, 60); }

  const fs = () => L()?.fontSize || 40;

  return h('div', null,
    section(t('text'), textarea,
      h('div', { class: 'btn-grid' }, button(t('addAnotherText'), () => { E.addText(); state.focusText = true; renderPanel(); }, { iconName: 'plus' }))),
    section(t('textStyles'), presetStrip(), savedStylesStrip()),
    section(t('font'), fontStrip(),
      button(t('importFont'), () => pickFont(), { iconName: 'upload', cls: 'btn-sm' }),
      slider(binder, { label: t('fontSize'), min: 4, max: Math.max(400, Math.round(fs() * 2)), def: fs(), get: () => round(L()?.fontSize ?? 0, 1), set: setter((x, v) => { x.fontSize = Math.max(1, v); }) }),
      h('div', { class: 'toggle-row' },
        toggleBtn('B', t('bold'), () => (L()?.fontWeight || 400) >= 600, (x) => { x.fontWeight = x.fontWeight >= 600 ? 400 : 700; }, 'tb-bold'),
        toggleBtn('I', t('italic'), () => !!L()?.italic, (x) => { x.italic = !x.italic; }, 'tb-italic'),
        toggleBtn('U', t('underline'), () => !!L()?.underline, (x) => { x.underline = !x.underline; }, 'tb-underline'),
        toggleBtn('S', t('strike'), () => !!L()?.strike, (x) => { x.strike = !x.strike; }, 'tb-strike')),
      segmented(binder, { label: t('alignment'), options: [
        { value: 'left', icon: 'textL', title: t('alignLeft') },
        { value: 'center', icon: 'textC', title: t('alignHCenter') },
        { value: 'right', icon: 'textR', title: t('alignRight') }],
      get: () => L()?.align, set: setter((x, v) => { x.align = v; }) }),
      segmented(binder, { label: t('direction'), options: [
        { value: 'auto', label: t('auto') }, { value: 'rtl', label: t('rtl') }, { value: 'ltr', label: t('ltr') }],
      get: () => L()?.direction || 'auto', set: setter((x, v) => { x.direction = v; }) }),
      slider(binder, { label: t('letterSpacing'), min: -Math.round(fs() * 0.2), max: Math.round(fs()), def: 0, get: () => round(L()?.letterSpacing ?? 0, 1), set: setter((x, v) => { x.letterSpacing = v; }) }),
      slider(binder, { label: t('lineHeight'), min: 0.6, max: 3, step: 0.05, def: 1.25, get: () => L()?.lineHeight ?? 1.25, set: setter((x, v) => { x.lineHeight = v; }) })),
    section(t('fill'),
      segmented(binder, { options: [
        { value: 'solid', label: t('solid') }, { value: 'gradient', label: t('gradient') }, { value: 'none', label: t('none') }],
      get: () => L()?.fillMode || 'solid', set: setter((x, v) => { x.fillMode = v; }) }),
      L().fillMode === 'gradient' ? gradientControls() : L().fillMode === 'none' ? null
        : colorPicker(binder, { label: t('color'), get: () => L()?.color, set: setter((x, v) => { x.color = v; }) })),
    section(t('outline'),
      slider(binder, { label: t('thickness'), min: 0, max: Math.max(10, Math.round(fs() * 0.25)), step: 0.5, def: 0, get: () => round(L()?.stroke?.width ?? 0, 1), set: setter((x, v) => { x.stroke.width = v; }) }),
      L().stroke?.width > 0 ? colorPicker(binder, { label: t('outlineColor'), get: () => L()?.stroke?.color, set: setter((x, v) => { x.stroke.color = v; }) }) : null,
      slider(binder, { label: t('outline2'), min: 0, max: Math.max(10, Math.round(fs() * 0.4)), step: 0.5, def: 0, get: () => round(L()?.stroke2?.width ?? 0, 1), set: setter((x, v) => { x.stroke2 = { color: '#ffffff', ...(x.stroke2 || {}), width: v }; }) }),
      L().stroke2?.width > 0 ? colorPicker(binder, { label: t('outline2Color'), get: () => L()?.stroke2?.color, set: setter((x, v) => { x.stroke2.color = v; }) }) : null),
    section(t('curveText'),
      slider(binder, { label: t('curve'), min: -360, max: 360, def: 0, unit: '°', get: () => L()?.curve ?? 0, set: setter((x, v) => { x.curve = v; }) }),
      h('p', { class: 'muted small' }, t('curveHint'))),
    section(t('extrude3d'),
      slider(binder, { label: t('depth'), min: 0, max: Math.max(20, Math.round(fs() * 0.5)), def: 0, get: () => round(L()?.extrude?.depth ?? 0, 1), set: setter((x, v) => { x.extrude = { color: '#333333', angle: 45, ...(x.extrude || {}), depth: v }; }) }),
      L().extrude?.depth > 0 ? [
        colorPicker(binder, { label: t('color'), get: () => L()?.extrude?.color, set: setter((x, v) => { x.extrude.color = v; }) }),
        slider(binder, { label: t('angle'), min: 0, max: 360, def: 45, unit: '°', get: () => L()?.extrude?.angle ?? 45, set: setter((x, v) => { x.extrude.angle = v; }) }),
      ] : null),
    shadowSection(fs()),
    section(t('textBackground'),
      toggle(binder, { label: t('enabled'), get: () => !!L()?.bg?.enabled, set: setter((x, v) => { x.bg.enabled = v; }) }),
      L().bg?.enabled ? [
        colorPicker(binder, { label: t('color'), get: () => L()?.bg?.color, set: setter((x, v) => { x.bg.color = v; }) }),
        slider(binder, { label: t('opacity'), min: 0, max: 100, def: 60, unit: '%', get: () => Math.round((L()?.bg?.opacity ?? 1) * 100), set: setter((x, v) => { x.bg.opacity = v / 100; }) }),
        slider(binder, { label: t('padding'), min: 0, max: Math.round(fs()), def: Math.round(fs() * 0.3), get: () => round(L()?.bg?.padding ?? 0, 1), set: setter((x, v) => { x.bg.padding = v; }) }),
        slider(binder, { label: t('cornerRadius'), min: 0, max: Math.round(fs()), def: 0, get: () => round(L()?.bg?.radius ?? 0, 1), set: setter((x, v) => { x.bg.radius = v; }) }),
      ] : null),
    section(t('appearance'),
      slider(binder, { label: t('opacity'), min: 0, max: 100, def: 100, unit: '%', get: () => Math.round((L()?.opacity ?? 1) * 100), set: setter((x, v) => { x.opacity = v / 100; }) }),
      slider(binder, { label: t('rotation'), min: -180, max: 180, def: 0, unit: '°', get: () => L()?.rotation ?? 0, set: setter((x, v) => { x.rotation = v; }) })),
    arrangeSection());
}

function toggleBtn(label, title, get, fn, cls) {
  const b = h('button', { class: `tbtn ${cls}`, title, 'aria-label': title, onclick: () => { const l = L(); if (!l) return; fn(l); syncTextBox(l); E.commit(); update(); } }, label);
  const update = () => { const on = get(); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); };
  binder.add(update); update();
  return b;
}

function gradientControls() {
  return [
    h('div', { class: 'two-col' },
      colorPicker(binder, { label: t('from'), get: () => L()?.gradient?.from, set: setter((x, v) => { x.gradient.from = v; }) }),
      colorPicker(binder, { label: t('to'), get: () => L()?.gradient?.to, set: setter((x, v) => { x.gradient.to = v; }) })),
    slider(binder, { label: t('angle'), min: 0, max: 360, def: 90, unit: '°', get: () => L()?.gradient?.angle ?? 90, set: setter((x, v) => { x.gradient.angle = v; }) }),
  ];
}

function shadowSection(fs) {
  return section(t('shadowGlow'),
    toggle(binder, { label: t('enabled'), get: () => !!L()?.shadow?.enabled, set: setter((x, v) => { x.shadow.enabled = v; }) }),
    L().shadow?.enabled ? [
      colorPicker(binder, { label: t('color'), get: () => L()?.shadow?.color, set: setter((x, v) => { x.shadow.color = v; }) }),
      slider(binder, { label: t('opacity'), min: 0, max: 100, def: 50, unit: '%', get: () => Math.round((L()?.shadow?.opacity ?? 0.5) * 100), set: setter((x, v) => { x.shadow.opacity = v / 100; }) }),
      slider(binder, { label: t('blur'), min: 0, max: Math.max(40, Math.round(fs)), def: 10, get: () => round(L()?.shadow?.blur ?? 0, 1), set: setter((x, v) => { x.shadow.blur = v; }) }),
      slider(binder, { label: t('offsetX'), min: -Math.max(30, Math.round(fs / 2)), max: Math.max(30, Math.round(fs / 2)), def: 0, get: () => round(L()?.shadow?.x ?? 0, 1), set: setter((x, v) => { x.shadow.x = v; }) }),
      slider(binder, { label: t('offsetY'), min: -Math.max(30, Math.round(fs / 2)), max: Math.max(30, Math.round(fs / 2)), def: 0, get: () => round(L()?.shadow?.y ?? 0, 1), set: setter((x, v) => { x.shadow.y = v; }) }),
    ] : null);
}

function stylePreview(style) {
  const c = h('canvas', { width: 128, height: 72, class: 'style-canvas' });
  const ctx = c.getContext('2d');
  const sample = { ...JSON.parse(JSON.stringify(L() || {})), text: state.settings.lang === 'ar' ? 'أبجد' : 'Abc', fontSize: 30, letterSpacing: 0, stroke: { width: 0, color: '#000' }, shadow: { enabled: false, color: '#000', opacity: 0, blur: 0, x: 0, y: 0 }, bg: { enabled: false, color: '#000', opacity: 0, padding: 0, radius: 0 }, gradient: { from: '#fff', to: '#000', angle: 90 }, stroke2: { width: 0, color: '#fff' }, extrude: { depth: 0, color: '#333', angle: 45 }, curve: 0 };
  sample.fontFamily = style.fontFamily || sample.fontFamily || 'Cairo';
  applyTextStyle(sample, style);
  const lay = layoutText(sample);
  sample.w = lay.w; sample.h = lay.h;
  ctx.translate(64, 36);
  const s = Math.min(1, 116 / lay.w, 64 / lay.h);
  ctx.scale(s, s);
  try { drawText(ctx, sample); } catch { /* ignore */ }
  return c;
}

function presetStrip() {
  return h('div', { class: 'style-strip' }, TEXT_PRESETS.map((p) => h('button', {
    class: 'style-item', title: t('preset_' + p.id), 'aria-label': t('preset_' + p.id),
    onclick: () => { const l = L(); if (!l) return; applyTextStyle(l, p.style); syncTextBox(l); E.commit(); renderPanel(); },
  }, stylePreview(p.style), h('span', null, t('preset_' + p.id)))));
}

function savedStyles() { try { return JSON.parse(localStorage.getItem('psp.textStyles')) || []; } catch { return []; } }
function saveStyles(list) { try { localStorage.setItem('psp.textStyles', JSON.stringify(list)); } catch { /* ignore */ } }

function savedStylesStrip() {
  const list = savedStyles();
  return h('div', null,
    list.length ? h('div', { class: 'style-strip' }, list.map((s, i) => h('div', { class: 'style-item-wrap' },
      h('button', { class: 'style-item', title: s.name, onclick: () => { const l = L(); if (!l) return; applyTextStyle(l, s.style); syncTextBox(l); E.commit(); renderPanel(); } },
        stylePreview(s.style), h('span', null, s.name)),
      h('button', { class: 'style-del', 'aria-label': t('delete'), title: t('delete'), onclick: () => { const all = savedStyles(); all.splice(i, 1); saveStyles(all); renderPanel(); } }, icon('close', 14))))) : null,
    button(t('saveStyle'), async () => {
      const l = L(); if (!l) return;
      const name = await promptDialog(t('styleName'), t('myStyle') + ' ' + (list.length + 1));
      if (!name) return;
      saveStyles([...savedStyles(), { name, style: extractTextStyle(l) }]);
      toast(t('styleSaved'), { type: 'success' });
      renderPanel();
    }, { iconName: 'save', cls: 'btn-sm' }));
}

function fontStrip() {
  const fonts = [...customFonts.map((f) => ({ family: f.family, script: 'custom' })), ...BUILTIN_FONTS];
  const strip = h('div', { class: 'font-strip', role: 'listbox', 'aria-label': t('font') });
  const items = fonts.map((f) => {
    const label = f.script === 'sys' ? t('font_' + f.family.replace('-', '')) : f.family;
    const b = h('button', {
      class: 'font-item', role: 'option', style: { fontFamily: `"${f.family}", system-ui` },
      onclick: async () => {
        const l = L(); if (!l) return;
        l.fontFamily = f.family;
        try { await document.fonts.load(`700 20px "${f.family}"`, l.text); } catch { /* ignore */ }
        syncTextBox(l); E.commit(); update();
      },
    }, h('span', { class: 'font-sample' }, f.script === 'en' ? 'Aa' : 'أب'), h('small', null, label));
    return b;
  });
  const update = () => items.forEach((b, i) => { const on = L()?.fontFamily === fonts[i].family; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
  binder.add(update); update();
  strip.append(...items);
  return strip;
}

function pickFont() {
  const input = h('input', { type: 'file', accept: '.ttf,.otf,.woff,.woff2,font/*' });
  input.onchange = async () => {
    const f = input.files[0];
    if (!f) return;
    try {
      const family = await importFontFile(f);
      const l = L();
      if (l?.type === 'text') { l.fontFamily = family; syncTextBox(l); E.commit(); }
      toast(t('fontImported', { name: family }), { type: 'success' });
      renderPanel();
    } catch (e) {
      console.error(e);
      toast(t('fontImportFailed'), { type: 'error' });
    }
  };
  input.click();
}

// ---------------- Shapes ----------------
function shapeIcon(shape) {
  const c = h('canvas', { width: 64, height: 64, class: 'shape-canvas' });
  const ctx = c.getContext('2d');
  ctx.translate(32, 32);
  const fg = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#fff';
  const l = { shape, w: shape === 'arrow' || shape === 'line' ? 44 : 40, h: shape === 'arrow' ? 24 : shape === 'line' ? 4 : 40, radius: shape === 'roundrect' ? 9 : 0, points: 5, innerRatio: 0.45, sides: 6, fillMode: shape === 'line' ? 'none' : 'solid', fill: fg, stroke: { width: shape === 'line' ? 4 : 0, color: fg }, shadow: { enabled: false } };
  drawShape(ctx, l);
  return c;
}

function shapesPanel(l) {
  const grid = section(t('addShape'), h('div', { class: 'shape-grid' }, SHAPES.map((s) => h('button', {
    class: 'shape-item', title: t('shape_' + s), 'aria-label': t('shape_' + s), onclick: () => E.addShape(s),
  }, shapeIcon(s), h('small', null, t('shape_' + s))))));
  if (!l) return h('div', null, grid, section(null, h('p', { class: 'muted small' }, t('shapeHint'))));
  const isLine = l.shape === 'line';
  const maxDim = () => Math.max(20, Math.round(Math.min(L()?.w || 100, L()?.h || 100) / 2));
  return h('div', null,
    section(t('fill'),
      isLine ? null : segmented(binder, { options: [
        { value: 'solid', label: t('solid') }, { value: 'gradient', label: t('gradient') }, { value: 'none', label: t('none') }],
      get: () => L()?.fillMode, set: setter((x, v) => { x.fillMode = v; }) }),
      !isLine && l.fillMode === 'solid' ? colorPicker(binder, { label: t('color'), get: () => L()?.fill, set: setter((x, v) => { x.fill = v; }) }) : null,
      !isLine && l.fillMode === 'gradient' ? gradientControls() : null),
    section(isLine ? t('line') : t('outline'),
      slider(binder, { label: t('thickness'), min: 0, max: Math.max(40, maxDim()), step: 0.5, def: 0, get: () => round(L()?.stroke?.width ?? 0, 1), set: setter((x, v) => { x.stroke.width = v; if (x.shape === 'line') x.h = Math.max(2, v); }) }),
      colorPicker(binder, { label: isLine ? t('color') : t('outlineColor'), get: () => L()?.stroke?.color, set: setter((x, v) => { x.stroke.color = v; }) })),
    ['rect', 'roundrect'].includes(l.shape) ? section(t('shapeOptions'),
      slider(binder, { label: t('cornerRadius'), min: 0, max: maxDim(), def: 0, get: () => round(L()?.radius ?? 0, 1), set: setter((x, v) => { x.radius = v; }) })) : null,
    l.shape === 'star' ? section(t('shapeOptions'),
      slider(binder, { label: t('points'), min: 3, max: 24, def: 5, get: () => L()?.points ?? 5, set: setter((x, v) => { x.points = v; }) }),
      slider(binder, { label: t('innerRadius'), min: 5, max: 95, def: 45, unit: '%', get: () => Math.round((L()?.innerRatio ?? 0.45) * 100), set: setter((x, v) => { x.innerRatio = v / 100; }) })) : null,
    l.shape === 'polygon' ? section(t('shapeOptions'),
      slider(binder, { label: t('sides'), min: 3, max: 16, def: 6, get: () => L()?.sides ?? 6, set: setter((x, v) => { x.sides = v; }) })) : null,
    shadowSection(Math.min(l.w, l.h) / 2),
    section(t('appearance'),
      slider(binder, { label: t('opacity'), min: 0, max: 100, def: 100, unit: '%', get: () => Math.round((L()?.opacity ?? 1) * 100), set: setter((x, v) => { x.opacity = v / 100; }) })),
    grid);
}

// ---------------- Adjust ----------------
function adjustPanel() {
  const compare = h('button', { class: 'btn btn-sm', title: t('compareHint') }, icon('compare', 16), h('span', null, t('compare')));
  const on = (v) => (e) => { e.preventDefault(); E.stage.compare = v; E.stage.requestRender(); compare.classList.toggle('active', v); };
  compare.addEventListener('pointerdown', on(true));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => compare.addEventListener(ev, on(false)));
  compare.addEventListener('contextmenu', (e) => e.preventDefault());

  const head = section(null, h('div', { class: 'row-between' }, compare,
    button(t('resetAll'), () => { const l = L(); if (!l) return; l.adjustments = withFx({}, l); l.look = null; E.commit(); }, { iconName: 'reset', cls: 'btn-sm' })));

  const groups = ADJUSTMENT_GROUPS.map((g, gi) => {
    const det = h('details', { class: 'adj-group', open: gi === 0 || openGroups.has(g.id) },
      h('summary', null, h('span', null, t('group_' + g.id)),
        h('button', { class: 'link-btn', onclick: (e) => { e.preventDefault(); const l = L(); if (!l) return; for (const it of g.items) delete l.adjustments[it.key]; E.commit(); } }, t('reset'))),
      g.items.map((it) => slider(binder, {
        label: t('adj_' + it.key), min: it.min, max: it.max, def: 0,
        get: () => L()?.adjustments?.[it.key] || 0,
        set: setter((x, v) => { x.adjustments = { ...(x.adjustments || {}), [it.key]: v }; if (!v) delete x.adjustments[it.key]; }),
      })));
    det.addEventListener('toggle', () => { det.open ? openGroups.add(g.id) : openGroups.delete(g.id); });
    return det;
  });
  return h('div', null, head, h('div', { class: 'panel-section' }, groups));
}
const openGroups = new Set(['light']);

// ---------------- Looks ----------------
const lookThumbCache = new Map();
function lookThumb(layer, look) {
  const a = assets.get(layer.assetId);
  const c = h('canvas', { width: 80, height: 80, class: 'look-canvas' });
  if (!a) return c;
  const key = `${a.id}|${layer.crop.x},${layer.crop.y},${layer.crop.w},${layer.crop.h}|${look.id}`;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (lookThumbCache.has(key)) { ctx.putImageData(lookThumbCache.get(key), 0, 0); return c; }
  const cr = layer.crop;
  const s = Math.max(80 / cr.w, 80 / cr.h);
  const sw = 80 / s, sh = 80 / s;
  ctx.drawImage(a.source, cr.x + (cr.w - sw) / 2, cr.y + (cr.h - sh) / 2, sw, sh, 0, 0, 80, 80);
  const img = ctx.getImageData(0, 0, 80, 80);
  processImageData(img.data, 80, 80, look.adj, 7);
  ctx.putImageData(img, 0, 0);
  if (lookThumbCache.size > 200) lookThumbCache.clear();
  lookThumbCache.set(key, img);
  return c;
}

function looksPanel() {
  const l = L();
  const scaled = (look, amt) => Object.fromEntries(Object.entries(look.adj).map(([k, v]) => [k, Math.round(v * amt)]));
  const items = LOOKS.map((look) => {
    const b = h('button', {
      class: 'look-item',
      onclick: () => {
        const x = L(); if (!x) return;
        x.look = look.id === 'none' ? null : { id: look.id, amount: x.look?.amount ?? 100 };
        x.adjustments = withFx(look.id === 'none' ? {} : scaled(look, (x.look.amount) / 100), x);
        E.commit(); update(); renderPanel();
      },
    }, lookThumb(l, look), h('span', null, t('look_' + look.id)));
    return b;
  });
  const update = () => items.forEach((b, i) => {
    const { fx, ...tone } = L()?.adjustments || {};
    const cur = L()?.look?.id || (isNeutral(tone) ? 'none' : '');
    b.classList.toggle('active', LOOKS[i].id === cur);
  });
  binder.add(update); update();
  return h('div', null,
    section(t('looks'), h('div', { class: 'look-grid' }, items),
      l.look ? slider(binder, {
        label: t('intensity'), min: 0, max: 150, def: 100, unit: '%',
        get: () => L()?.look?.amount ?? 100,
        set: setter((x, v) => {
          if (!x.look) return;
          x.look.amount = v;
          const look = LOOKS.find((k) => k.id === x.look.id);
          x.adjustments = withFx(scaled(look, v / 100), x);
        }),
      }) : null,
      h('p', { class: 'muted small' }, t('looksHint'))));
}

const withFx = (adj, l) => (l.adjustments?.fx ? { ...adj, fx: l.adjustments.fx } : adj);

// ---------------- Crop & rotate ----------------
function cropPanel() {
  return h('div', null,
    section(t('crop'),
      button(t('cropPhoto'), () => openCropDialog(), { iconName: 'crop', cls: 'btn-primary btn-block' }),
      h('p', { class: 'muted small' }, t('cropHint'))),
    section(t('rotateFlip'),
      h('div', { class: 'btn-grid' },
        button(t('rotateLeft'), () => E.rotateBy(-90), { iconName: 'rotL' }),
        button(t('rotateRight'), () => E.rotateBy(90), { iconName: 'rotR' }),
        button(t('flipH'), () => E.flip('h'), { iconName: 'flipH' }),
        button(t('flipV'), () => E.flip('v'), { iconName: 'flipV' })),
      slider(binder, { label: t('straighten'), min: -45, max: 45, step: 0.1, def: 0, unit: '°', get: () => {
        const r = L()?.rotation ?? 0; const base = Math.round(r / 90) * 90; return round(r - base, 1);
      }, set: setter((x, v) => { const base = Math.round((x.rotation || 0) / 90) * 90; x.rotation = base + v; }) })),
    section(t('position'),
      h('div', { class: 'btn-grid' },
        button(t('fitCanvas'), () => E.fitLayer('contain'), { iconName: 'fit' }),
        button(t('fillCanvas'), () => E.fitLayer('cover'), { iconName: 'canvas' }),
        button(t('canvasToLayer'), canvasToLayer, { iconName: 'crop' }))));
}

// ---------------- Layers list ----------------
export function layerName(l) {
  if (l.name) return l.name;
  if (l.type === 'text') return (l.text || '').split('\n')[0].slice(0, 28) || t('type_text');
  if (l.type === 'shape') return t('shape_' + l.shape);
  return t('type_' + l.type);
}

const renderLayersSoon = debounce(() => renderLayers(), 30);
const thumbsSoon = throttle(() => {
  const l = L();
  if (!l || !layerListEl) return;
  const c = layerListEl.querySelector(`[data-id="${l.id}"] canvas`);
  if (c) renderLayerThumb(c, l);
}, 250);

export function renderLayers() {
  if (!layerListEl || !state.doc) return;
  const layers = [...state.doc.layers].reverse();
  const count = document.getElementById('layer-count');
  if (count) count.textContent = layers.length;
  if (!layers.length) {
    layerListEl.replaceChildren(h('li', { class: 'layers-empty' }, t('noLayers')));
    return;
  }
  const dpr = Math.min(2, devicePixelRatio || 1);
  layerListEl.replaceChildren(...layers.map((l) => {
    const thumb = h('canvas', { width: 44 * dpr, height: 44 * dpr, class: 'layer-thumb' });
    renderLayerThumb(thumb, l);
    const li = h('li', {
      class: `layer-row ${l.id === state.selectedId ? 'selected' : ''} ${l.visible ? '' : 'hidden-layer'}`,
      dataset: { id: l.id }, tabindex: 0, role: 'option', 'aria-selected': l.id === state.selectedId,
      onclick: (e) => { if (e.target.closest('.layer-btn')) return; E.select(l.id); },
      onkeydown: (e) => { if (e.key === 'Enter') E.select(l.id); },
      ondblclick: async (e) => {
        if (e.target.closest('.layer-btn')) return;
        const name = await promptDialog(t('renameLayer'), layerName(l));
        if (name) E.renameLayer(l.id, name);
      },
    },
    h('span', { class: 'layer-grip', title: t('dragToReorder'), 'aria-hidden': 'true' }, icon('grip', 16)),
    thumb,
    h('span', { class: 'layer-name', dir: 'auto' }, layerName(l)),
    h('button', { class: 'layer-btn', title: l.visible ? t('hide') : t('show'), 'aria-label': l.visible ? t('hide') : t('show'), onclick: () => E.toggleVisible(l.id) }, icon(l.visible ? 'eye' : 'eyeOff', 17)),
    h('button', { class: `layer-btn ${l.locked ? 'on' : ''}`, title: l.locked ? t('unlock') : t('lock'), 'aria-label': l.locked ? t('unlock') : t('lock'), onclick: () => E.toggleLock(l.id) }, icon(l.locked ? 'lock' : 'unlock', 17)));
    attachDrag(li, l.id);
    return li;
  }));
}

function attachDrag(li, id) {
  const grip = li.querySelector('.layer-grip');
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const rows = [...layerListEl.children];
    const rects = rows.map((r) => r.getBoundingClientRect());
    const startY = e.clientY;
    li.classList.add('dragging');
    let target = rows.indexOf(li);
    const move = (ev) => {
      const dy = ev.clientY - startY;
      li.style.transform = `translateY(${dy}px)`;
      const y = ev.clientY;
      target = rects.findIndex((r) => y < r.top + r.height / 2);
      if (target < 0) target = rows.length;
      rows.forEach((r, i) => r.classList.toggle('drop-before', i === target && r !== li));
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      li.classList.remove('dragging');
      li.style.transform = '';
      rows.forEach((r) => r.classList.remove('drop-before'));
      const from = rows.indexOf(li);
      const d = target > from ? target - 1 : target; // display position after removal
      if (d !== from) {
        const n = state.doc.layers.length;
        // the list shows the top layer first, the document stores it last
        const docIndex = n - 1 - d;
        const cur = layerIndex(state.doc, id);
        const arr = state.doc.layers;
        const [x] = arr.splice(cur, 1);
        arr.splice(Math.max(0, Math.min(arr.length, docIndex)), 0, x);
        E.commit();
      }
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
}

function initLayerActions() {
  const bar = document.getElementById('layer-actions');
  if (!bar) return;
  bar.replaceChildren(
    iconButton('up', t('bringForward'), () => E.arrange('forward')),
    iconButton('down', t('sendBackward'), () => E.arrange('backward')),
    iconButton('copy', t('duplicate'), () => E.duplicate()),
    iconButton('trash', t('delete'), () => E.deleteLayer()));
}

// ---------------- Background studio ----------------
const GRADIENT_PRESETS = [
  ['#ff7a59', '#7b2ff7'], ['#00c6ff', '#0072ff'], ['#f7971e', '#ffd200'], ['#11998e', '#38ef7d'],
  ['#fc466b', '#3f5efb'], ['#0f2027', '#2c5364'], ['#ee9ca7', '#ffdde1'], ['#c79a3a', '#3b2a12'],
];

function bgSet(fn) {
  return (v, final) => { fn(state.doc.background, v); if (final) E.commit(); else E.live(); };
}

function backgroundControls() {
  const bg = state.doc.background;
  const type = bg.type;
  const out = [segmented(binder, {
    label: t('background'),
    options: ['color', 'gradient', 'pattern', 'transparent'].map((v) => ({ value: v, label: t('bg_' + v) })),
    get: () => state.doc.background.type,
    set: (v) => {
      const b = state.doc.background;
      b.type = v;
      if (v === 'gradient' && !b.gradient) b.gradient = { kind: 'linear', from: GRADIENT_PRESETS[0][0], to: GRADIENT_PRESETS[0][1], angle: 135 };
      if (v === 'pattern' && !b.pattern) b.pattern = { kind: 'dots', color1: '#1f2937', color2: '#ffffff', size: 40 };
      E.commit(); renderPanel();
    },
  })];
  if (type === 'color') {
    out.push(colorPicker(binder, { label: t('backgroundColor'), get: () => state.doc.background.color, set: bgSet((b, v) => { b.color = v; }) }));
  } else if (type === 'gradient') {
    out.push(
      h('div', { class: 'chip-row' }, GRADIENT_PRESETS.map(([a, z]) => h('button', {
        class: 'grad-chip', style: { background: `linear-gradient(135deg, ${a}, ${z})` }, title: `${a} → ${z}`, 'aria-label': `${a} → ${z}`,
        onclick: () => { Object.assign(state.doc.background.gradient, { from: a, to: z }); E.commit(); },
      }))),
      segmented(binder, { options: [{ value: 'linear', label: t('linear') }, { value: 'radial', label: t('radial') }],
        get: () => state.doc.background.gradient?.kind, set: (v) => { state.doc.background.gradient.kind = v; E.commit(); renderPanel(); } }),
      h('div', { class: 'two-col' },
        colorPicker(binder, { label: t('from'), get: () => state.doc.background.gradient?.from, set: bgSet((b, v) => { b.gradient.from = v; }) }),
        colorPicker(binder, { label: t('to'), get: () => state.doc.background.gradient?.to, set: bgSet((b, v) => { b.gradient.to = v; }) })),
      bg.gradient?.kind === 'linear' ? slider(binder, { label: t('angle'), min: 0, max: 360, def: 135, unit: '°', get: () => state.doc.background.gradient?.angle ?? 135, set: bgSet((b, v) => { b.gradient.angle = v; }) }) : null);
  } else if (type === 'pattern') {
    const tiles = PATTERNS.map((kind) => {
      const c = h('canvas', { width: 56, height: 56, class: 'pattern-canvas' });
      const btn = h('button', { class: 'pattern-item', title: t('pat_' + kind), 'aria-label': t('pat_' + kind), onclick: () => { state.doc.background.pattern.kind = kind; E.commit(); } }, c, h('small', null, t('pat_' + kind)));
      return { kind, c, btn };
    });
    const update = () => {
      const p = state.doc.background.pattern;
      if (!p) return;
      tiles.forEach(({ kind, c, btn }) => {
        const x = c.getContext('2d');
        x.setTransform(1, 0, 0, 1, 0, 0);
        paintBackground(x, { width: 56, height: 56, background: { type: 'pattern', pattern: { ...p, kind, size: 16 } } });
        btn.classList.toggle('active', p.kind === kind);
      });
    };
    binder.add(update); update();
    out.push(
      h('div', { class: 'pattern-grid' }, tiles.map((x) => x.btn)),
      h('div', { class: 'two-col' },
        colorPicker(binder, { label: t('patternColor'), get: () => state.doc.background.pattern?.color1, set: bgSet((b, v) => { b.pattern.color1 = v; }) }),
        colorPicker(binder, { label: t('backgroundColor'), get: () => state.doc.background.pattern?.color2, set: bgSet((b, v) => { b.pattern.color2 = v; }) })),
      slider(binder, { label: t('patternSize'), min: 8, max: Math.max(80, Math.round(Math.min(state.doc.width, state.doc.height) / 4)), def: 40, get: () => state.doc.background.pattern?.size ?? 40, set: bgSet((b, v) => { b.pattern.size = v; }) }));
  } else {
    out.push(h('p', { class: 'muted small' }, t('transparentHint')));
  }
  return out;
}

// ---------------- Photo style (image layers) ----------------
function photoStyleSection() {
  const l = L();
  const maxR = () => Math.max(10, Math.round(Math.min(L()?.w || 100, L()?.h || 100) / 2));
  return section(t('photoStyle'),
    slider(binder, { label: t('cornerRadius'), min: 0, max: maxR(), def: 0, get: () => round(L()?.radius ?? 0, 1), set: setter((x, v) => { x.radius = v; }) }),
    slider(binder, { label: t('border'), min: 0, max: Math.max(10, Math.round(maxR() / 3)), def: 0, get: () => round(L()?.border?.width ?? 0, 1), set: setter((x, v) => { x.border = { color: '#ffffff', ...(x.border || {}), width: v }; }) }),
    l.border?.width > 0 ? colorPicker(binder, { label: t('borderColor'), get: () => L()?.border?.color, set: setter((x, v) => { x.border.color = v; }) }) : null,
    h('div', { class: 'btn-grid' },
      button(t('replacePhoto'), replacePhoto, { iconName: 'image' }),
      button(t('setAsBackground'), setAsBackground, { iconName: 'canvas' })));
}

export function replacePhoto() {
  const input = h('input', { type: 'file', accept: 'image/*' });
  input.onchange = async () => {
    const f = input.files[0];
    const l = L();
    if (!f || !l) return;
    try {
      const a = await addAssetFromBlob(f, f.name.replace(/\.[^.]+$/, ''));
      l.assetId = a.id;
      l.crop = coverCrop(a, l.w, l.h);
      l.maskId = null;
      l.name = a.name;
      delete l.placeholder;
      E.commit(); renderPanel();
    } catch (e) {
      console.error(e);
      toast(t('imageLoadFailed', { name: f.name }), { type: 'error' });
    }
  };
  input.click();
}

function setAsBackground() {
  const l = L();
  const a = l && assets.get(l.assetId);
  if (!a) return;
  const W = state.doc.width, H = state.doc.height;
  Object.assign(l, { x: W / 2, y: H / 2, w: W, h: H, rotation: 0, crop: coverCrop(a, W, H), radius: 0 });
  const arr = state.doc.layers;
  arr.splice(arr.indexOf(l), 1);
  arr.unshift(l);
  E.commit();
  toast(t('setAsBackgroundDone'));
}

// ---------------- Effects ----------------
const fxThumbCache = new Map();
function fxThumb(layer, fx) {
  const a = assets.get(layer.assetId);
  const c = h('canvas', { width: 80, height: 80, class: 'look-canvas' });
  if (!a) return c;
  const cr = layer.crop;
  const key = `${a.id}|${cr.x},${cr.y},${cr.w},${cr.h}|${fx.id}`;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (fxThumbCache.has(key)) { ctx.putImageData(fxThumbCache.get(key), 0, 0); return c; }
  const s = Math.max(80 / cr.w, 80 / cr.h);
  const sw = 80 / s, sh = 80 / s;
  ctx.drawImage(a.source, cr.x + (cr.w - sw) / 2, cr.y + (cr.h - sh) / 2, sw, sh, 0, 0, 80, 80);
  const img = ctx.getImageData(0, 0, 80, 80);
  if (fx.id !== 'none') {
    try { processImageData(img.data, 80, 80, { fx: { id: fx.id, ...fx.params, amount: 100 } }, 7); } catch (e) { console.warn(e); }
  }
  ctx.putImageData(img, 0, 0);
  if (fxThumbCache.size > 200) fxThumbCache.clear();
  fxThumbCache.set(key, img);
  return c;
}

const FX_RANGES = { size: [1, 100], levels: [2, 12], edges: [0, 100] };

function effectsPanel() {
  const l = L();
  const list = [{ id: 'none', params: {} }, ...EFFECTS];
  const items = list.map((fx) => h('button', {
    class: 'look-item',
    onclick: () => {
      const x = L(); if (!x) return;
      const adj = { ...(x.adjustments || {}) };
      if (fx.id === 'none') delete adj.fx;
      else adj.fx = { id: fx.id, ...fx.params };
      x.adjustments = adj;
      E.commit(); renderPanel();
    },
  }, fxThumb(l, fx), h('span', null, t('fx_' + fx.id))));
  const update = () => items.forEach((b, i) => b.classList.toggle('active', list[i].id === (L()?.adjustments?.fx?.id || 'none')));
  binder.add(update); update();
  const fx = l.adjustments?.fx;
  const fxSet = (key) => setter((x, v) => { if (!x.adjustments?.fx) return; x.adjustments = { ...x.adjustments, fx: { ...x.adjustments.fx, [key]: v } }; });
  const def = fx && EFFECTS.find((e) => e.id === fx.id)?.params;
  const controls = fx ? [
    slider(binder, { label: t('intensity'), min: 0, max: 100, def: def?.amount ?? 100, unit: '%', get: () => L()?.adjustments?.fx?.amount ?? 100, set: fxSet('amount') }),
    ...(EFFECT_CONTROLS[fx.id] || []).map((k) => (k.startsWith('color')
      ? colorPicker(binder, { label: t('fxp_' + k), get: () => L()?.adjustments?.fx?.[k], set: fxSet(k) })
      : slider(binder, { label: t('fxp_' + k), min: FX_RANGES[k][0], max: FX_RANGES[k][1], def: def?.[k] ?? 0, get: () => L()?.adjustments?.fx?.[k] ?? def?.[k] ?? 0, set: fxSet(k) }))),
  ] : [];
  return h('div', null,
    section(t('tool_effects'), h('div', { class: 'look-grid' }, items), ...controls,
      h('p', { class: 'muted small' }, t('effectsHint'))));
}

// ---------------- Stickers ----------------
const stickerPrefs = { set: 'decor', color: '#ff6b4a', accent: '#ffffff', ...(() => { try { return JSON.parse(localStorage.getItem('psp.stickerPrefs')) || {}; } catch { return {}; } })() };
const saveStickerPrefs = () => { try { localStorage.setItem('psp.stickerPrefs', JSON.stringify(stickerPrefs)); } catch { /* ignore */ } };
const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const userStickerUrls = new Map();

function findSticker(ref) {
  const [kind, a, b] = ref.split(':');
  if (kind === 'set') { const s = STICKER_SETS.find((x) => x.id === a); return s?.items[b] ? { kind, svg: s.items[b], set: a, id: b } : null; }
  if (kind === 'emoji') return { kind, ch: ref.slice(6) };
  if (kind === 'user') return { kind, id: a };
  return null;
}

async function insertSticker(ref) {
  const st = findSticker(ref);
  if (!st) return;
  const doc = state.doc;
  if (st.kind === 'emoji') {
    const l = createTextLayer(doc, { text: st.ch, fontFamily: 'system-ui', fontSize: Math.round(Math.min(doc.width, doc.height) * 0.18), align: 'center' });
    l.name = st.ch;
    syncTextBox(l);
    addLayer(doc, l); E.select(l.id); E.commit();
    pushRecentSticker(ref);
    return;
  }
  let blob, name, meta = null;
  if (st.kind === 'set') {
    blob = svgBlob(stickerSvg(st.svg, stickerPrefs.color, stickerPrefs.accent));
    name = t('stk_' + st.id); meta = { ref, color: stickerPrefs.color, accent: stickerPrefs.accent };
  } else {
    const rec = (await listUserStickers()).find((x) => x.id === st.id);
    if (!rec) return;
    blob = rec.blob; name = rec.name;
  }
  try {
    const a = await addAssetFromBlob(blob, name);
    const l = createImageLayer(a, doc, { fit: false });
    const s = (Math.min(doc.width, doc.height) * 0.35) / Math.max(a.width, a.height);
    l.w = a.width * s; l.h = a.height * s;
    if (meta) l.sticker = meta;
    addLayer(doc, l); E.select(l.id); E.commit();
    pushRecentSticker(ref);
  } catch (e) {
    console.error(e);
    toast(t('imageLoadFailed', { name }), { type: 'error' });
  }
}

/** Re-colour the selected built-in sticker with the current colours. */
async function recolorSelected() {
  const l = L();
  const st = l?.sticker && findSticker(l.sticker.ref);
  if (!st || st.kind !== 'set') return;
  const a = await addAssetFromBlob(svgBlob(stickerSvg(st.svg, stickerPrefs.color, stickerPrefs.accent)), l.name);
  l.assetId = a.id;
  l.crop = { x: 0, y: 0, w: a.width, h: a.height };
  l.sticker = { ...l.sticker, color: stickerPrefs.color, accent: stickerPrefs.accent };
  E.commit();
}

function stickerTile(ref, title) {
  const st = findSticker(ref);
  if (!st) return null;
  let content;
  if (st.kind === 'set') content = h('img', { src: svgUrl(stickerSvg(st.svg, stickerPrefs.color, stickerPrefs.accent)), alt: '', draggable: false });
  else if (st.kind === 'emoji') content = h('span', { class: 'emoji' }, st.ch);
  else content = h('img', { src: userStickerUrls.get(st.id) || '', alt: '', draggable: false, dataset: { uid: st.id } });
  return h('button', { class: 'sticker-item', title, 'aria-label': title, onclick: () => insertSticker(ref) }, content);
}

function stickersPanel() {
  const l = L();
  const isSticker = !!l?.sticker;
  const colorSet = (key) => async (v, final) => {
    stickerPrefs[key] = v;
    if (!final) return;
    saveStickerPrefs();
    if (isSticker) await recolorSelected();
    renderPanel();
  };
  const setTabs = h('div', { class: 'chip-row chips' }, [...STICKER_SETS.map((s) => s.id), 'emoji', 'mine'].map((id) => h('button', {
    class: `chip ${stickerPrefs.set === id ? 'active' : ''}`,
    onclick: () => { stickerPrefs.set = id; saveStickerPrefs(); renderPanel(); },
  }, t('stkset_' + id))));

  let grid;
  if (stickerPrefs.set === 'emoji') {
    grid = h('div', { class: 'sticker-grid emoji-grid' }, EMOJI.map((e) => stickerTile('emoji:' + e, e)));
  } else if (stickerPrefs.set === 'mine') {
    grid = h('div', { class: 'sticker-grid' }, h('p', { class: 'muted small' }, t('loading')));
    listUserStickers().then((list) => {
      if (!list.length) { grid.replaceChildren(h('p', { class: 'muted small' }, t('noUserStickers'))); return; }
      grid.replaceChildren(...list.map((rec) => {
        if (!userStickerUrls.has(rec.id)) userStickerUrls.set(rec.id, URL.createObjectURL(rec.blob));
        return h('div', { class: 'style-item-wrap' }, stickerTile('user:' + rec.id, rec.name),
          h('button', { class: 'style-del', title: t('delete'), 'aria-label': t('delete'), onclick: async () => {
            if (!(await confirmDialog(t('confirmDeleteSticker', { name: rec.name }), { danger: true, okLabel: t('delete') }))) return;
            await deleteUserSticker(rec.id);
            URL.revokeObjectURL(userStickerUrls.get(rec.id)); userStickerUrls.delete(rec.id);
            renderPanel();
          } }, icon('close', 14)));
      }));
    });
  } else {
    const set = STICKER_SETS.find((s) => s.id === stickerPrefs.set) || STICKER_SETS[0];
    grid = h('div', { class: 'sticker-grid' }, Object.keys(set.items).map((id) => stickerTile(`set:${set.id}:${id}`, t('stk_' + id))));
  }

  const recent = recentStickers().filter((r) => !r.startsWith('user:') || userStickerUrls.has(r.slice(5)));
  return h('div', null,
    isSticker ? section(null, h('p', { class: 'muted small' }, t('stickerRecolorHint'))) : null,
    section(t('stickerColors'), h('div', { class: 'two-col' },
      colorPicker(binder, { label: t('mainColor'), get: () => stickerPrefs.color, set: colorSet('color') }),
      colorPicker(binder, { label: t('accentColor'), get: () => stickerPrefs.accent, set: colorSet('accent') }))),
    recent.length ? section(t('recent'), h('div', { class: 'sticker-grid' }, recent.map((r) => stickerTile(r, '')))) : null,
    section(t('tool_stickers'), setTabs, grid,
      stickerPrefs.set === 'mine' ? button(t('importStickers'), importStickers, { iconName: 'upload', cls: 'btn-sm' }) : null,
      h('p', { class: 'muted small' }, t('stickersHint'))));
}

function importStickers() {
  const input = h('input', { type: 'file', accept: 'image/png,image/webp,image/svg+xml,.png,.webp,.svg', multiple: true });
  input.onchange = async () => {
    const added = await addUserStickers([...input.files]);
    toast(added.length ? t('stickersImported', { n: added.length }) : t('noImagesFound'), { type: added.length ? 'success' : 'error' });
    stickerPrefs.set = 'mine'; saveStickerPrefs();
    renderPanel();
  };
  input.click();
}

// ---------------- Drawing ----------------
const BRUSH_ICONS = { pencil: 'pencil', brush: 'brush', marker: 'marker', airbrush: 'spray', line: 'lineTool', eraser: 'eraser' };
const brushSet = (key, map = (v) => v) => (v, final) => { brush[key] = map(v); if (final) saveBrush(); };

function drawPanel() {
  const type = brush.type;
  const l = L();
  const onDrawing = l?.kind === 'drawing';
  const types = h('div', { class: 'brush-grid' }, BRUSH_TYPES.map((id) => h('button', {
    class: `brush-item ${type === id ? 'active' : ''}`, 'aria-pressed': type === id,
    onclick: () => { brush.type = id; saveBrush(); renderPanel(); },
  }, icon(BRUSH_ICONS[id], 22), h('small', null, t('brush_' + id)))));
  return h('div', null,
    section(t('brushes'), types,
      slider(binder, { label: t('brushSize'), min: 1, max: 300, def: 24, get: () => brush.size, set: brushSet('size') }),
      type !== 'eraser' ? slider(binder, { label: t('opacity'), min: 1, max: 100, def: 100, unit: '%', get: () => brush.opacity, set: brushSet('opacity') }) : null,
      ['brush', 'eraser'].includes(type) ? slider(binder, { label: t('hardness'), min: 0, max: 100, def: 70, unit: '%', get: () => brush.hardness, set: brushSet('hardness') }) : null,
      type !== 'eraser' ? colorPicker(binder, { label: t('color'), get: () => brush.color, set: brushSet('color') }) : null,
      type !== 'eraser' ? button(t('eyedropper'), () => { state.picking = true; toast(t('eyedropperHint')); }, { iconName: 'dropper', cls: 'btn-sm' }) : null,
      toggle(binder, { label: t('penPressure'), get: () => brush.pressure, set: brushSet('pressure') })),
    section(t('drawingLayer'),
      h('p', { class: 'muted small' }, onDrawing ? t('drawingOnLayer') : t('drawingNewLayer')),
      h('div', { class: 'btn-grid' },
        button(t('newDrawingLayer'), () => newDrawingLayer(), { iconName: 'plus' }),
        button(t('done'), () => E.setTool('select'), { iconName: 'check', cls: 'btn-primary' }))));
}

// ---------------- Eraser / mask ----------------
function erasePanel() {
  const l = L();
  return h('div', null,
    section(t('removeBackground'),
      button(t('removeBackgroundAuto'), () => openRemoveBackground(L()), { iconName: 'sparkle', cls: 'btn-primary btn-block' }),
      h('p', { class: 'muted small' }, t('removeBackgroundHint'))),
    section(t('tool_erase'),
      segmented(binder, { options: [{ value: 'erase', label: t('maskErase') }, { value: 'restore', label: t('maskRestore') }],
        get: () => brush.maskMode, set: (v) => { brush.maskMode = v; saveBrush(); } }),
      slider(binder, { label: t('brushSize'), min: 2, max: 500, def: 60, get: () => brush.maskSize, set: brushSet('maskSize') }),
      slider(binder, { label: t('hardness'), min: 0, max: 100, def: 50, unit: '%', get: () => brush.maskHardness, set: brushSet('maskHardness') }),
      h('p', { class: 'muted small' }, t('eraseHint'))),
    section(null, h('div', { class: 'btn-grid' },
      l.maskId ? button(t('resetMask'), () => clearMask(), { iconName: 'reset' }) : null,
      button(t('done'), () => E.setTool('select'), { iconName: 'check', cls: 'btn-primary' }))));
}

// ---------------- Area selection ----------------
function marqueePanel() {
  const has = hasSelection();
  return h('div', null,
    section(t('tool_marquee'),
      button(t('selectSubject'), () => openRemoveBackground(L(), { mode: 'select', op: selection.op }), { iconName: 'sparkle', cls: 'btn-primary btn-block' }),
      segmented(binder, { options: [
        { value: 'rect', label: t('sel_rect') }, { value: 'ellipse', label: t('sel_ellipse') }, { value: 'lasso', label: t('sel_lasso') }, { value: 'wand', label: t('sel_wand') }],
      get: () => selection.mode, set: (v) => { selection.mode = v; saveSelectionPrefs(); renderPanel(); } }),
      segmented(binder, { label: t('selOp'), options: [
        { value: 'new', label: t('op_new') }, { value: 'add', label: t('op_add') }, { value: 'subtract', label: t('op_subtract') }],
      get: () => selection.op, set: (v) => { selection.op = v; saveSelectionPrefs(); } }),
      selection.mode === 'wand' ? [
        slider(binder, { label: t('tolerance'), min: 1, max: 100, def: 32, get: () => selection.tolerance, set: (v, final) => { selection.tolerance = v; if (final) saveSelectionPrefs(); } }),
        toggle(binder, { label: t('contiguous'), get: () => selection.contiguous, set: (v) => { selection.contiguous = v; saveSelectionPrefs(); } }),
      ] : null,
      slider(binder, { label: t('feather'), min: 0, max: 100, def: 0, get: () => selection.feather, set: (v, final) => { selection.feather = v; if (final) saveSelectionPrefs(); } }),
      h('p', { class: 'muted small' }, has ? (selection.inverted ? t('selInvertedHint') : t('selReadyHint')) : selection.mode === 'wand' ? t('wandHint') : t('selHint')),
      h('div', { class: 'btn-grid' },
        button(t('selectAll'), () => selectAll(), { iconName: 'canvas' }),
        has ? button(t('invertSelection'), () => invertSelection(), { iconName: 'compare' }) : null,
        has ? button(t('clearSelection'), () => clearSelection(), { iconName: 'close' }) : null)),
    has ? section(t('selectionActions'), h('div', { class: 'btn-grid' },
      button(t('copyToLayer'), () => { selectionToLayer(false); toast(t('copiedToLayer'), { type: 'success' }); }, { iconName: 'copy' }),
      button(t('cutToLayer'), () => { selectionToLayer(true); toast(t('cutToLayerDone'), { type: 'success' }); }, { iconName: 'layers' }),
      button(t('deleteArea'), () => { maskSelection(false); }, { iconName: 'eraser' }),
      button(t('keepOnlyArea'), () => { maskSelection(true); }, { iconName: 'crop' })),
    h('p', { class: 'muted small' }, t('selActionsHint'))) : null);
}

// ---------------- Retouch ----------------
const RETOUCH_ICONS = { heal: 'heal', clone: 'copy', blur: 'looks', sharpen: 'sparkle', lighten: 'sun', darken: 'moon' };
function retouchPanel() {
  const mode = brush.retouchMode;
  const l = L();
  return h('div', null,
    section(t('tool_retouch'),
      h('div', { class: 'brush-grid' }, RETOUCH_MODES.map((id) => h('button', {
        class: `brush-item ${mode === id ? 'active' : ''}`, 'aria-pressed': mode === id,
        onclick: () => { brush.retouchMode = id; state.cloneSetting = false; saveBrush(); },
      }, icon(RETOUCH_ICONS[id], 22), h('small', null, t('rt_' + id))))),
      slider(binder, { label: t('brushSize'), min: 4, max: 400, def: 40, get: () => brush.retouchSize, set: brushSet('retouchSize') }),
      mode !== 'heal' ? slider(binder, { label: t('strength'), min: 5, max: 100, def: 60, unit: '%', get: () => brush.retouchStrength, set: brushSet('retouchStrength') }) : null,
      mode === 'clone' ? h('div', null,
        button(state.cloneSetting ? t('cloneTapSource') : brush.cloneSrc?.layerId === l?.id ? t('cloneChangeSource') : t('cloneSetSource'), () => { state.cloneSetting = !state.cloneSetting; renderPanel(); }, { iconName: 'center', cls: state.cloneSetting ? 'btn-primary btn-block' : 'btn-block' })) : null,
      h('p', { class: 'muted small' }, t('rthint_' + mode))),
    section(null, h('div', { class: 'btn-grid' },
      button(t('done'), () => E.setTool('select'), { iconName: 'check', cls: 'btn-primary' }))));
}
