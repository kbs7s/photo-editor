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
import { resizeCanvas } from './layer-manager.js';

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
}

function currentKey() {
  const l = L();
  return [state.tool, l?.id || '', l?.type || '', l?.shape || '', l?.fillMode || '', l?.shadow?.enabled, l?.bg?.enabled, l?.stroke?.width > 0, state.doc?.background.type].join('|');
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
      toggle(binder, {
        label: t('transparentBg'),
        get: () => state.doc.background.type !== 'color',
        set: (v) => { state.doc.background.type = v ? 'transparent' : 'color'; E.commit(); renderPanel(); },
      }),
      state.doc.background.type === 'color' ? colorPicker(binder, {
        label: t('backgroundColor'),
        get: () => state.doc.background.color,
        set: (v, final) => { state.doc.background.color = v; if (final) E.commit(); else E.live(); },
      }) : null),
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
      button(t('crop'), () => openCropDialog(), { iconName: 'crop' }),
    ],
    text: [button(t('editText'), () => E.setTool('text'), { iconName: 'text', cls: 'btn-primary' })],
    shape: [button(t('shapeStyle'), () => E.setTool('shapes'), { iconName: 'shapes', cls: 'btn-primary' })],
  }[l.type];

  return h('div', null,
    section(null,
      h('div', { class: 'layer-head' }, h('span', { class: 'badge' }, t('type_' + l.type)), h('strong', { class: 'ellipsis' }, layerName(l))),
      h('div', { class: 'btn-grid' }, typeActions)),
    l.locked ? section(null, h('p', { class: 'muted' }, t('layerLocked')), button(t('unlock'), () => E.toggleLock(), { iconName: 'unlock' })) : null,
    transformSection(l),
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
      L().stroke?.width > 0 ? colorPicker(binder, { label: t('outlineColor'), get: () => L()?.stroke?.color, set: setter((x, v) => { x.stroke.color = v; }) }) : null),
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
  const sample = { ...JSON.parse(JSON.stringify(L() || {})), text: state.settings.lang === 'ar' ? 'أبجد' : 'Abc', fontSize: 30, letterSpacing: 0, stroke: { width: 0, color: '#000' }, shadow: { enabled: false, color: '#000', opacity: 0, blur: 0, x: 0, y: 0 }, bg: { enabled: false, color: '#000', opacity: 0, padding: 0, radius: 0 }, gradient: { from: '#fff', to: '#000', angle: 90 } };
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
    button(t('resetAll'), () => { const l = L(); if (!l) return; l.adjustments = {}; l.look = null; E.commit(); }, { iconName: 'reset', cls: 'btn-sm' })));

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
        x.adjustments = look.id === 'none' ? {} : scaled(look, (x.look.amount) / 100);
        E.commit(); update(); renderPanel();
      },
    }, lookThumb(l, look), h('span', null, t('look_' + look.id)));
    return b;
  });
  const update = () => items.forEach((b, i) => {
    const cur = L()?.look?.id || (isNeutral(L()?.adjustments) ? 'none' : '');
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
          x.adjustments = scaled(look, v / 100);
        }),
      }) : null,
      h('p', { class: 'muted small' }, t('looksHint'))));
}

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
