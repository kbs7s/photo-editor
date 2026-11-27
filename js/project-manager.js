// Projects: create, save (IndexedDB), list, duplicate, delete, portable files.
import { db } from './storage-manager.js';
import { uid, canvasToBlob, blobToDataURL, dataURLToBlob, deepClone } from './utils.js';
import { createDoc } from './layer-manager.js';
import { renderForExport } from './export-engine.js';
import { ensureDocAssets, putAssetRecord, flushAssetWrites } from './asset-store.js';

export const FILE_FORMAT = 'photo-studio-pro';
export const FILE_EXT = 'pspro';

export function newProject(name, width, height, background = '#ffffff') {
  const now = Date.now();
  return { id: uid(), name, created: now, updated: now, doc: createDoc(width, height, background) };
}

async function makeThumbnail(doc) {
  try {
    const scale = Math.min(1, 360 / Math.max(doc.width, doc.height));
    const c = await renderForExport(doc, { scale, transparent: false, flatten: '#ffffff' });
    return await canvasToBlob(c, 'image/jpeg', 0.8);
  } catch (e) {
    console.warn('thumbnail failed', e);
    return null;
  }
}

export async function saveProject(project, { thumbnail = true } = {}) {
  await flushAssetWrites();
  project.updated = Date.now();
  const rec = {
    id: project.id,
    name: project.name,
    created: project.created,
    updated: project.updated,
    doc: deepClone(project.doc),
    width: project.doc.width,
    height: project.doc.height,
  };
  if (thumbnail) rec.thumb = await makeThumbnail(project.doc);
  else {
    const old = await db.get('projects', project.id);
    rec.thumb = old?.thumb || null;
  }
  await db.put('projects', rec);
  return rec;
}

export async function listProjects() {
  const all = await db.getAll('projects');
  return all.sort((a, b) => b.updated - a.updated);
}

export async function loadProject(id) {
  const rec = await db.get('projects', id);
  if (!rec) return null;
  await ensureDocAssets(rec.doc);
  return { id: rec.id, name: rec.name, created: rec.created, updated: rec.updated, doc: rec.doc };
}

export async function renameProject(id, name) {
  const rec = await db.get('projects', id);
  if (!rec) return;
  rec.name = name;
  await db.put('projects', rec);
}

export async function duplicateProject(id, name) {
  const rec = await db.get('projects', id);
  if (!rec) return null;
  const now = Date.now();
  const copy = { ...rec, id: uid(), name: name || rec.name, created: now, updated: now };
  await db.put('projects', copy);
  return copy;
}

export async function deleteProject(id) {
  await db.delete('projects', id);
  await collectGarbage();
}

/** Removes image assets that no saved project references. */
export async function collectGarbage(extraKeep = []) {
  const projects = await db.getAll('projects');
  const keep = new Set(extraKeep);
  for (const p of projects) for (const l of p.doc.layers) { if (l.assetId) keep.add(l.assetId); if (l.maskId) keep.add(l.maskId); }
  const keys = await db.getAllKeys('assets');
  for (const k of keys) if (!keep.has(k)) await db.delete('assets', k);
}

// ---- Portable project file (.pspro): JSON with embedded assets ----

export async function exportProjectFile(project) {
  const ids = [...new Set(project.doc.layers.flatMap((l) => [l.assetId, l.maskId]).filter(Boolean))];
  const embedded = {};
  for (const id of ids) {
    const rec = await db.get('assets', id);
    if (rec) embedded[id] = { type: rec.type, name: rec.name, width: rec.width, height: rec.height, data: await blobToDataURL(rec.blob) };
  }
  const payload = { format: FILE_FORMAT, version: 1, exported: new Date().toISOString(), name: project.name, doc: project.doc, assets: embedded };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function importProjectFile(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (data.format !== FILE_FORMAT || !data.doc) throw new Error('not-a-project');
  for (const [id, a] of Object.entries(data.assets || {})) {
    const blob = await dataURLToBlob(a.data);
    await putAssetRecord({ id, blob, type: a.type, name: a.name, width: a.width, height: a.height, created: Date.now() });
  }
  const now = Date.now();
  const project = { id: uid(), name: data.name || file.name.replace(/\.[^.]+$/, ''), created: now, updated: now, doc: data.doc };
  await ensureDocAssets(project.doc);
  await saveProject(project);
  return project;
}

/** Full backup of every project in one file. */
export async function exportAllProjects() {
  const projects = await listProjects();
  const assetsOut = {};
  for (const p of projects) {
 for (const id of p.doc.layers.flatMap((l) => [l.assetId, l.maskId]).filter(Boolean)) {
      if (assetsOut[id]) continue;
      const rec = await db.get('assets', id);
      if (rec) assetsOut[id] = { type: rec.type, name: rec.name, width: rec.width, height: rec.height, data: await blobToDataURL(rec.blob) };
    }
  }
  const payload = {
    format: FILE_FORMAT + '-backup', version: 1, exported: new Date().toISOString(),
    projects: projects.map((p) => ({ name: p.name, created: p.created, updated: p.updated, doc: p.doc })),
    assets: assetsOut,
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.format === FILE_FORMAT) return [await importProjectFile(file)];
  if (data.format !== FILE_FORMAT + '-backup') throw new Error('not-a-project');
  for (const [id, a] of Object.entries(data.assets || {})) {
    await putAssetRecord({ id, blob: await dataURLToBlob(a.data), type: a.type, name: a.name, width: a.width, height: a.height, created: Date.now() });
  }
  const out = [];
  for (const p of data.projects || []) {
    const project = { id: uid(), name: p.name, created: p.created || Date.now(), updated: p.updated || Date.now(), doc: p.doc };
    await ensureDocAssets(project.doc);
    await saveProject(project);
    out.push(project);
  }
  return out;
}
