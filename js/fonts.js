// Bundled font warm-up and user font import (stored in IndexedDB).
import { db } from './storage-manager.js';
import { uid } from './utils.js';
import { customFonts, bumpFontGeneration, BUILTIN_FONTS } from './text-engine.js';
import { bus } from './state.js';

export function watchFontLoading() {
  if (!document.fonts) return;
  document.fonts.addEventListener?.('loadingdone', () => {
    bumpFontGeneration();
    bus.emit('fonts');
    bus.emit('render');
  });
}

/** Ask the browser to load the bundled fonts (they are cached by the service worker). */
export async function preloadBundledFonts() {
  if (!document.fonts?.load) return;
  const loads = [];
  for (const f of BUILTIN_FONTS) {
    if (f.script === 'sys') continue;
    loads.push(document.fonts.load(`400 24px "${f.family}"`, 'أبAa'));
    loads.push(document.fonts.load(`700 24px "${f.family}"`, 'أبAa'));
  }
  await Promise.allSettled(loads);
  bumpFontGeneration();
  bus.emit('render');
}

function familyFromFile(name) {
  return name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').trim().slice(0, 40) || 'Custom Font';
}

async function registerFont(family, blob) {
  const buf = await blob.arrayBuffer();
  const face = new FontFace(family, buf);
  await face.load();
  document.fonts.add(face);
}

export async function importFontFile(file) {
  let family = familyFromFile(file.name);
  if (customFonts.some((f) => f.family === family) || BUILTIN_FONTS.some((f) => f.family === family)) family += ' ' + (customFonts.length + 1);
  await registerFont(family, file);
  const rec = { id: uid(), family, blob: file, created: Date.now() };
  await db.put('fonts', rec);
  customFonts.unshift({ id: rec.id, family });
  bumpFontGeneration();
  return family;
}

export async function loadCustomFonts() {
  try {
    const all = await db.getAll('fonts');
    for (const f of all.sort((a, b) => b.created - a.created)) {
      try {
        await registerFont(f.family, f.blob);
        customFonts.push({ id: f.id, family: f.family });
      } catch (e) { console.warn('font failed', f.family, e); }
    }
    if (all.length) bumpFontGeneration();
  } catch (e) { console.warn(e); }
}

export async function deleteCustomFont(id) {
  await db.delete('fonts', id);
  const i = customFonts.findIndex((f) => f.id === id);
  if (i >= 0) customFonts.splice(i, 1);
}
