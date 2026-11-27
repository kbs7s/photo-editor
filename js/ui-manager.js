// Generic UI building blocks: toasts, modals, menus and bound form controls.
import { h, clamp } from './utils.js';
import { icon } from './icons.js';
import { t } from './i18n.js';

// ---------- Toasts ----------
export function toast(message, { type = 'info', action, timeout = 3500 } = {}) {
  const host = document.getElementById('toasts');
  const el = h('div', { class: `toast toast-${type}`, role: 'status' }, h('span', null, message));
  if (action) {
    el.append(h('button', { class: 'btn btn-sm btn-primary', onclick: () => { action.onClick(); el.remove(); } }, action.label));
  }
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  if (timeout) setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, timeout);
  return el;
}

// ---------- Modals ----------
export function modal({ title, body, actions = [], wide = false, onClose, className = '' }) {
  return new Promise((resolve) => {
    const host = document.getElementById('modals');
    const prevFocus = document.activeElement;
    const close = (value) => {
      overlay.classList.remove('show');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => overlay.remove(), 200);
      onClose?.(value);
      prevFocus?.focus?.();
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(undefined); }
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
        const primary = actions.find((a) => a.primary);
        if (primary) { e.preventDefault(); run(primary); }
      }
    };
    const run = async (a) => {
      // An onClick handler may return false to keep the dialog open (e.g. failed validation).
      if (a.onClick) { const v = await a.onClick(); if (v !== false) close(a.value ?? v); return; }
      close(a.value);
    };
    const footer = actions.length
      ? h('div', { class: 'modal-actions' }, actions.map((a) => h('button', {
        class: `btn ${a.primary ? 'btn-primary' : ''} ${a.danger ? 'btn-danger' : ''}`,
        onclick: () => run(a),
      }, a.label)))
      : null;
    const dialog = h('div', { class: `modal ${wide ? 'modal-wide' : ''} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' },
        h('h2', null, title),
        h('button', { class: 'icon-btn', 'aria-label': t('close'), onclick: () => close(undefined) }, icon('close'))),
      h('div', { class: 'modal-body' }, body),
      footer);
    const overlay = h('div', { class: 'modal-overlay', onpointerdown: (e) => { if (e.target === overlay) close(undefined); } }, dialog);
    host.append(overlay);
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      overlay.classList.add('show');
      // Focus the first plain field (not a slider/colour widget, which would scroll the dialog).
      const f = dialog.querySelector('[autofocus]') || [...dialog.querySelectorAll('input, textarea, select')].find((x) => !x.closest('.ctl'));
      (f || dialog.querySelector('.btn-primary'))?.focus?.({ preventScroll: !f });
    });
    dialog.closeModal = close;
  });
}

export function confirmDialog(message, { title = t('confirm'), okLabel = t('ok'), danger = false } = {}) {
  return modal({
    title,
    body: h('p', null, message),
    actions: [
      { label: t('cancel'), value: false },
      { label: okLabel, value: true, primary: !danger, danger },
    ],
  }).then((v) => v === true);
}

export function promptDialog(message, value = '', { title = message, okLabel = t('ok') } = {}) {
  const input = h('input', { class: 'input', type: 'text', value, autofocus: true });
  setTimeout(() => input.select(), 50);
  return modal({
    title,
    body: input,
    actions: [
      { label: t('cancel'), value: null },
      { label: okLabel, primary: true, onClick: () => input.value.trim() || false },
    ],
  });
}

// ---------- Context menu ----------
let openMenu = null;
export function contextMenu(x, y, items) {
  closeMenu();
  const menu = h('div', { class: 'ctx-menu', role: 'menu' },
    items.filter(Boolean).map((it) => it === '-' ? h('div', { class: 'ctx-sep' }) : h('button', {
      class: `ctx-item ${it.danger ? 'danger' : ''}`, role: 'menuitem', disabled: it.disabled,
      onclick: () => { closeMenu(); it.onClick(); },
    }, it.icon ? icon(it.icon, 18) : h('span', { class: 'ctx-spacer' }), h('span', null, it.label), it.hint ? h('kbd', null, it.hint) : null)));
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = clamp(x, 8, innerWidth - r.width - 8) + 'px';
  menu.style.top = clamp(y, 8, innerHeight - r.height - 8) + 'px';
  openMenu = menu;
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escClose, true);
  });
  menu.querySelector('button')?.focus();
  return menu;
}
function outside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
function escClose(e) { if (e.key === 'Escape') closeMenu(); }
export function closeMenu() {
  openMenu?.remove(); openMenu = null;
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', escClose, true);
}

// ---------- Bound controls ----------
// Each control takes get() and set(v, final) callbacks. `final` is true when
// the user finishes an interaction (used to commit undo history). Controls
// register a refresher so panels can update values after canvas edits.

export class Binder {
  constructor() { this.refreshers = []; }
  add(fn) { this.refreshers.push(fn); return fn; }
  refresh() { this.refreshers.forEach((f) => f()); }
}

export function slider(binder, { label, min, max, step = 1, get, set, def = 0, unit = '', format }) {
  const input = h('input', { type: 'range', min, max, step, class: 'range' });
  const fmt = format || ((v) => `${Math.round(v * 100) / 100}${unit}`);
  const num = h('input', { type: 'number', class: 'range-num', min, max, step, 'aria-label': label });
  const fill = () => {
    const p = ((Number(input.value) - min) / (max - min)) * 100;
    input.style.setProperty('--p', `${p}%`);
    const z = ((clamp(def, min, max) - min) / (max - min)) * 100;
    input.style.setProperty('--z', `${z}%`);
  };
  const update = () => {
    const v = get();
    if (document.activeElement !== input) input.value = v;
    if (document.activeElement !== num) num.value = Math.round(v * 100) / 100;
    row.classList.toggle('changed', Math.abs(v - def) > 1e-9);
    fill();
  };
  input.addEventListener('input', () => { set(Number(input.value), false); num.value = fmt(Number(input.value)).replace(unit, ''); fill(); row.classList.toggle('changed', Number(input.value) !== def); });
  input.addEventListener('change', () => set(Number(input.value), true));
  num.addEventListener('change', () => { const v = clamp(Number(num.value) || 0, min, max); set(v, true); update(); });
  const reset = () => { set(def, true); update(); };
  const lab = h('label', { class: 'ctl-label', title: t('dblclickReset'), ondblclick: reset }, label);
  const row = h('div', { class: 'ctl ctl-slider' }, h('div', { class: 'ctl-top' }, lab, num), input);
  input.addEventListener('dblclick', reset);
  binder.add(update);
  update();
  return row;
}

export function colorPicker(binder, { label, get, set }) {
  const input = h('input', { type: 'color', class: 'color' });
  const hex = h('input', { type: 'text', class: 'input hex', maxlength: 7, spellcheck: false, 'aria-label': label });
  input.addEventListener('input', () => { hex.value = input.value; set(input.value, false); });
  input.addEventListener('change', () => { set(input.value, true); pushRecentColor(input.value); });
  hex.addEventListener('change', () => {
    let v = hex.value.trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-f]{6}$/i.test(v)) { set(v.toLowerCase(), true); pushRecentColor(v.toLowerCase()); }
    update();
  });
  const swatches = h('div', { class: 'swatches' });
  const renderSwatches = () => {
    swatches.replaceChildren(...recentColors().map((c) => h('button', {
      class: 'swatch', style: { background: c }, title: c, 'aria-label': c,
      onclick: () => { set(c, true); update(); },
    })));
  };
  const update = () => {
    const v = get() || '#000000';
    if (document.activeElement !== input) input.value = v;
    if (document.activeElement !== hex) hex.value = v;
  };
  binder.add(update);
  binder.add(renderSwatches);
  update(); renderSwatches();
  return h('div', { class: 'ctl ctl-color' }, h('label', { class: 'ctl-label' }, label), h('div', { class: 'color-row' }, input, hex), swatches);
}

const DEFAULT_SWATCHES = ['#ffffff', '#000000', '#ff6b4a', '#ffd36b', '#3ddc97', '#4aa8ff', '#8b5cf6', '#ff3d9a'];
export function recentColors() {
  try { return JSON.parse(localStorage.getItem('psp.recentColors')) || DEFAULT_SWATCHES; } catch { return DEFAULT_SWATCHES; }
}
export function pushRecentColor(c) {
  const list = [c, ...recentColors().filter((x) => x !== c)].slice(0, 10);
  try { localStorage.setItem('psp.recentColors', JSON.stringify(list)); } catch { /* ignore */ }
}

export function segmented(binder, { label, options, get, set }) {
  const btns = options.map((o) => h('button', {
    class: 'seg-btn', title: o.title || o.label || '', 'aria-label': o.title || o.label || o.value,
    onclick: () => { set(o.value, true); update(); },
  }, o.icon ? icon(o.icon, 18) : null, o.label ? h('span', null, o.label) : null));
  const update = () => {
    const v = get();
    btns.forEach((b, i) => { b.classList.toggle('active', options[i].value === v); b.setAttribute('aria-pressed', options[i].value === v); });
  };
  binder.add(update);
  update();
  return h('div', { class: 'ctl' }, label ? h('label', { class: 'ctl-label' }, label) : null, h('div', { class: 'segmented' }, btns));
}

export function toggle(binder, { label, get, set }) {
  const input = h('input', { type: 'checkbox', class: 'switch-input' });
  input.addEventListener('change', () => set(input.checked, true));
  const update = () => { input.checked = !!get(); };
  binder.add(update);
  update();
  return h('label', { class: 'ctl ctl-toggle' }, h('span', { class: 'ctl-label' }, label), input, h('span', { class: 'switch', 'aria-hidden': 'true' }));
}

export function selectBox(binder, { label, options, get, set }) {
  const sel = h('select', { class: 'input' }, options.map((o) => h('option', { value: o.value }, o.label)));
  sel.addEventListener('change', () => set(sel.value, true));
  const update = () => { sel.value = get(); };
  binder.add(update);
  update();
  return h('div', { class: 'ctl' }, h('label', { class: 'ctl-label' }, label), sel);
}

export function numberField(binder, { label, get, set, min = -1e6, max = 1e6, step = 1 }) {
  const input = h('input', { type: 'number', class: 'input', min, max, step, inputmode: 'decimal', 'aria-label': label });
  input.addEventListener('change', () => { const v = Number(input.value); if (Number.isFinite(v)) set(clamp(v, min, max), true); update(); });
  const update = () => { if (document.activeElement !== input) input.value = Math.round(get() * 10) / 10; };
  binder.add(update);
  update();
  return h('label', { class: 'num-field' }, h('span', null, label), input);
}

export function section(title, ...children) {
  return h('section', { class: 'panel-section' }, title ? h('h3', { class: 'panel-title' }, title) : null, ...children);
}

export function iconButton(name, label, onClick, { cls = '', active = false } = {}) {
  return h('button', { class: `icon-btn ${cls} ${active ? 'active' : ''}`, title: label, 'aria-label': label, onclick: onClick }, icon(name));
}

export function button(label, onClick, { cls = '', iconName } = {}) {
  return h('button', { class: `btn ${cls}`, onclick: onClick }, iconName ? icon(iconName, 18) : null, h('span', null, label));
}
