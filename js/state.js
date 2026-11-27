// Shared application state and event bus.
import { Emitter, storageGet, storageSet } from './utils.js';

export const bus = new Emitter();

const defaultLang = (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';

export const DEFAULT_SETTINGS = {
  lang: defaultLang,
  theme: 'dark', // dark | light | system
  exportFormat: 'png',
  exportQuality: 0.92,
  dpi: 300,
  autosave: true,
  autosaveDelay: 2000,
  defaultWidth: 1080,
  defaultHeight: 1080,
};

export const state = {
  screen: 'home', // home | editor
  project: null, // { id, name, created, updated, doc }
  doc: null,
  selectedId: null,
  tool: 'select',
  compare: false,
  dirty: false,
  settings: { ...DEFAULT_SETTINGS, ...storageGet('psp.settings', {}) },
};

export function saveSettings() {
  storageSet('psp.settings', state.settings);
  bus.emit('settings');
}

export function selectedLayer() {
  if (!state.doc || !state.selectedId) return null;
  return state.doc.layers.find((l) => l.id === state.selectedId) || null;
}
