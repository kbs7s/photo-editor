// Print studio: lay out a design or photos on paper (ID / passport photos,
// fit to page, photo grids), with margins, gaps and cut lines, then
// download a PDF, print, or save the sheets as JPEG. Everything is offline.
import { h, canvasToBlob, sanitizeFileName } from './utils.js';
import { t } from './i18n.js';
import { icon } from './icons.js';
import { modal, toast, Binder, segmented, slider, toggle, selectBox } from './ui-manager.js';
import { buildPdf } from './pdf-engine.js';
import { saveBlob, setJpegDpi } from './export-engine.js';
import { storageGet, storageSet } from './utils.js';

export const PAPERS = [
  { id: 'a4', w: 210, h: 297 }, { id: 'letter', w: 215.9, h: 279.4 }, { id: 'a5', w: 148, h: 210 },
  { id: 'a3', w: 297, h: 420 }, { id: 'p10x15', w: 101.6, h: 152.4 }, { id: 'p13x18', w: 127, h: 177.8 },
];

export const PHOTO_SIZES = [
  { id: 'passport', w: 35, h: 45 }, { id: 'us2x2', w: 50.8, h: 50.8 }, { id: 'id3x4', w: 30, h: 40 },
  { id: 'id4x6', w: 40, h: 60 }, { id: 'visa5x5', w: 50, h: 50 }, { id: 'wallet', w: 63.5, h: 88.9 },
  { id: 'p9x13', w: 89, h: 127 }, { id: 'p10x15', w: 101.6, h: 152.4 },
];

const MM_PT = 72 / 25.4;
const DEFAULTS = { mode: 'photo', paper: 'a4', orientation: 'portrait', photo: 'passport', count: 0, grid: 4, margin: 6, gap: 2, cut: true, cover: true, dpi: 300 };

/** Paper size in mm after orientation. */
function paperSize(o) {
  const p = PAPERS.find((x) => x.id === o.paper) || PAPERS[0];
  const land = o.orientation === 'landscape';
  return land ? { w: Math.max(p.w, p.h), h: Math.min(p.w, p.h) } : { w: Math.min(p.w, p.h), h: Math.max(p.w, p.h) };
}

function gridIn(uw, uh, cw, ch, gap) {
  const cols = Math.max(0, Math.floor((uw + gap) / (cw + gap)));
  const rows = Math.max(0, Math.floor((uh + gap) / (ch + gap)));
  return { cols, rows };
}

/** Pages of cells (all in mm): [{ cells: [{ x, y, w, h, src }] }]. */
export function layoutPages(o, sources) {
  const P = paperSize(o);
  const m = o.margin, g = o.gap;
  const uw = P.w - 2 * m, uh = P.h - 2 * m;
  const pages = [];
  if (!sources.length || uw <= 0 || uh <= 0) return { P, pages, perPage: 0 };

  if (o.mode === 'fit') {
    for (const s of sources) {
      const ar = s.width / s.height;
      let w = uw, hh = w / ar;
      if (hh > uh) { hh = uh; w = hh * ar; }
      pages.push({ cells: [{ x: (P.w - w) / 2, y: (P.h - hh) / 2, w, h: hh, src: s, contain: true }] });
    }
    return { P, pages, perPage: 1 };
  }

  let cw, ch, cols, rows;
  if (o.mode === 'photo') {
    const ps = PHOTO_SIZES.find((x) => x.id === o.photo) || PHOTO_SIZES[0];
    cw = ps.w; ch = ps.h;
    ({ cols, rows } = gridIn(uw, uh, cw, ch, g));
  } else {
    const n = o.grid;
    const best = [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2], [2, 4], [4, 2], [3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4]]
      .filter(([c, r]) => c * r === n)
      .sort((a, b) => Math.abs((uw / a[0]) / (uh / a[1]) - 1) - Math.abs((uw / b[0]) / (uh / b[1]) - 1))[0] || [2, Math.ceil(n / 2)];
    [cols, rows] = best;
    cw = (uw - g * (cols - 1)) / cols; ch = (uh - g * (rows - 1)) / rows;
  }
  const perPage = cols * rows;
  if (!perPage) return { P, pages, perPage: 0 };
  const gridW = cols * cw + (cols - 1) * g, gridH = rows * ch + (rows - 1) * g;
  const x0 = (P.w - gridW) / 2, y0 = (P.h - gridH) / 2;

  // The list of photos to place: each source fills a page (or `count` copies) in photo mode,
  // or appears once in grid mode.
  const items = [];
  if (o.mode === 'photo') for (const s of sources) for (let i = 0; i < (o.count || perPage); i++) items.push(s);
  else items.push(...sources);

  for (let i = 0; i < items.length; i += perPage) {
    const cells = items.slice(i, i + perPage).map((src, k) => ({
      x: x0 + (k % cols) * (cw + g), y: y0 + Math.floor(k / cols) * (ch + g), w: cw, h: ch, src,
    }));
    pages.push({ cells });
  }
  return { P, pages, perPage };
}

function drawCell(ctx, cell, k, cover) {
  const s = cell.src;
  const x = cell.x * k, y = cell.y * k, w = cell.w * k, hh = cell.h * k;
  const sw = s.width, sh = s.height;
  if (cell.contain || !cover) {
    const sc = Math.min(w / sw, hh / sh);
    const dw = sw * sc, dh = sh * sc;
    ctx.drawImage(s, 0, 0, sw, sh, x + (w - dw) / 2, y + (hh - dh) / 2, dw, dh);
    return;
  }
  const ar = w / hh;
  let cw = sw, ch = cw / ar;
  if (ch > sh) { ch = sh; cw = ch * ar; }
  ctx.drawImage(s, (sw - cw) / 2, (sh - ch) / 2, cw, ch, x, y, w, hh);
}

function cutLines(page) {
  const lines = [];
  for (const c of page.cells) {
    if (c.contain) continue;
    lines.push([c.x, c.y, c.x + c.w, c.y], [c.x + c.w, c.y, c.x + c.w, c.y + c.h], [c.x + c.w, c.y + c.h, c.x, c.y + c.h], [c.x, c.y + c.h, c.x, c.y]);
  }
  return lines;
}

/** Renders one page to a canvas at `dpi`. */
export function renderPage(P, page, o, dpi, { lines = true } = {}) {
  const k = dpi / 25.4;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(P.w * k)); c.height = Math.max(1, Math.round(P.h * k));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  for (const cell of page.cells) drawCell(ctx, cell, k, o.cover);
  if (lines && o.cut) {
    ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.lineWidth = Math.max(1, 0.15 * k);
    ctx.setLineDash([Math.max(2, 1.2 * k), Math.max(2, 1 * k)]);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of cutLines(page)) { ctx.moveTo(x1 * k, y1 * k); ctx.lineTo(x2 * k, y2 * k); }
    ctx.stroke();
  }
  return c;
}

export async function makePdf(o, sources, title) {
  const { P, pages } = layoutPages(o, sources);
  const out = [];
  for (const page of pages) {
    const c = renderPage(P, page, o, o.dpi, { lines: false });
    const jpeg = new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', 0.92)).arrayBuffer());
    out.push({
      w: P.w * MM_PT, h: P.h * MM_PT,
      images: [{ jpeg, pxW: c.width, pxH: c.height, x: 0, y: 0, w: P.w * MM_PT, h: P.h * MM_PT }],
      lines: o.cut ? cutLines(page).map((l) => l.map((v) => v * MM_PT)) : [],
      lineWidth: 0.3, lineGray: 0.55,
    });
    c.width = c.height = 0;
  }
  return buildPdf(out, { title });
}

async function printPages(o, sources) {
  const { P, pages } = layoutPages(o, sources);
  const urls = [];
  for (const page of pages) {
    const c = renderPage(P, page, o, Math.min(o.dpi, 300));
    urls.push(URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.92)));
    c.width = c.height = 0;
  }
  document.getElementById('print-root')?.remove();
  document.getElementById('print-page-style')?.remove();
  const root = h('div', { id: 'print-root' }, urls.map((u) => h('img', { src: u, alt: '', style: { width: P.w + 'mm', height: P.h + 'mm' } })));
  const style = h('style', { id: 'print-page-style' }, `@page { size: ${P.w}mm ${P.h}mm; margin: 0; }`);
  document.head.append(style);
  document.body.append(root);
  document.body.classList.add('printing');
  await Promise.all([...root.querySelectorAll('img')].map((im) => im.decode().catch(() => {})));
  const cleanup = () => {
    document.body.classList.remove('printing');
    root.remove(); style.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(() => { if (document.body.classList.contains('printing')) cleanup(); }, 60000);
}

/** Turns image files into drawable sources. */
export async function sourcesFromFiles(files) {
  const out = [];
  for (const f of files) {
    try {
      const bmp = await createImageBitmap(f);
      out.push(Object.assign(bmp, { label: f.name }));
    } catch (e) { console.warn('skip', f.name, e); }
  }
  return out;
}

/**
 * Opens the print studio. `sources` are canvases/bitmaps; `getMore` (optional)
 * lets the user add photos; `name` is used for file names.
 */
export async function openPrintStudio({ sources, name = 'print', defaultMode, getMore } = {}) {
  const o = { ...DEFAULTS, ...storageGet('psp.print', {}) };
  if (defaultMode) o.mode = defaultMode;
  const srcs = [...sources];
  const preview = h('canvas', { class: 'print-preview' });
  const info = h('p', { class: 'muted small print-info' });
  let pageIndex = 0;
  const pager = h('div', { class: 'print-pager' });

  const draw = () => {
    const { P, pages, perPage } = layoutPages(o, srcs);
    pageIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
    const dpi = Math.min(60, 420 / (P.h / 25.4), 420 / (P.w / 25.4));
    const c = pages.length ? renderPage(P, pages[pageIndex], o, dpi * (devicePixelRatio || 1)) : null;
    const k = dpi / 25.4;
    preview.width = c ? c.width : Math.round(P.w * k);
    preview.height = c ? c.height : Math.round(P.h * k);
    preview.style.width = Math.round(P.w * k) + 'px';
    preview.style.aspectRatio = `${P.w} / ${P.h}`;
    const ctx = preview.getContext('2d');
    if (c) ctx.drawImage(c, 0, 0); else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, preview.width, preview.height); }
    const photos = pages.reduce((n, p) => n + p.cells.length, 0);
    info.textContent = !srcs.length ? t('printNoPhotos') : perPage === 0 ? t('printTooBig')
      : t('printSummary', { pages: pages.length, photos, per: perPage, w: round1(P.w), h: round1(P.h) });
    pager.replaceChildren(...(pages.length > 1 ? [
      h('button', { class: 'icon-btn', 'aria-label': t('prevPage'), disabled: pageIndex === 0, onclick: () => { pageIndex--; draw(); } }, icon('up', 18)),
      h('span', { class: 'small' }, t('pageOf', { n: pageIndex + 1, total: pages.length })),
      h('button', { class: 'icon-btn', 'aria-label': t('nextPage'), disabled: pageIndex >= pages.length - 1, onclick: () => { pageIndex++; draw(); } }, icon('down', 18)),
    ] : []));
    storageSet('psp.print', o);
  };
  const set = (key, rebuild = false) => (v) => { o[key] = v; draw(); if (rebuild) renderControls(); };

  const controls = h('div', { class: 'print-controls' });
  const renderControls = () => {
    const b = new Binder();
    controls.replaceChildren(...[
      segmented(b, { label: t('printMode'), options: ['photo', 'fit', 'grid'].map((v) => ({ value: v, label: t('pmode_' + v) })), get: () => o.mode, set: set('mode', true) }),
      o.mode === 'photo' ? selectBox(b, { label: t('photoSize'), options: PHOTO_SIZES.map((p) => ({ value: p.id, label: `${t('psize_' + p.id)} (${round1(p.w / 10)}×${round1(p.h / 10)} cm)` })), get: () => o.photo, set: set('photo') }) : null,
      o.mode === 'photo' ? selectBox(b, { label: t('copiesPerPhoto'), options: [{ value: '0', label: t('fillPage') }, ...[1, 2, 4, 6, 8, 12].map((n) => ({ value: String(n), label: String(n) }))], get: () => String(o.count), set: (v) => set('count')(Number(v)) }) : null,
      o.mode === 'grid' ? selectBox(b, { label: t('photosPerPage'), options: [2, 4, 6, 8, 9, 12, 16, 20].map((n) => ({ value: String(n), label: String(n) })), get: () => String(o.grid), set: (v) => set('grid')(Number(v)) }) : null,
      selectBox(b, { label: t('paper'), options: PAPERS.map((p) => ({ value: p.id, label: `${t('paper_' + p.id)} (${round1(p.w / 10)}×${round1(p.h / 10)} cm)` })), get: () => o.paper, set: set('paper') }),
      segmented(b, { label: t('orientation'), options: [{ value: 'portrait', label: t('portrait') }, { value: 'landscape', label: t('landscape') }], get: () => o.orientation, set: set('orientation') }),
      slider(b, { label: t('marginMm'), min: 0, max: 30, def: 6, get: () => o.margin, set: set('margin') }),
      o.mode !== 'fit' ? slider(b, { label: t('gapMm'), min: 0, max: 20, step: 0.5, def: 2, get: () => o.gap, set: set('gap') }) : null,
      o.mode !== 'fit' ? toggle(b, { label: t('cutLines'), get: () => o.cut, set: set('cut') }) : null,
      o.mode !== 'fit' ? toggle(b, { label: t('cropToFill'), get: () => o.cover, set: set('cover') }) : null,
      selectBox(b, { label: t('printQuality'), options: [150, 200, 300, 600].map((d) => ({ value: String(d), label: `${d} DPI` })), get: () => String(o.dpi), set: (v) => { o.dpi = Number(v); storageSet('psp.print', o); } }),
      getMore ? h('button', { class: 'btn btn-sm', onclick: async () => { const more = await getMore(); if (more?.length) { srcs.push(...more); draw(); } } }, icon('plus', 16), h('span', null, t('addPhotos'))) : null,
    ].filter(Boolean));
  };
  renderControls();
  const body = h('div', { class: 'print-studio' },
    h('div', { class: 'print-stage' }, preview, pager, info),
    controls);
  setTimeout(draw, 0);

  const busy = async (fn) => {
    const tst = toast(t('preparingPrint'), { timeout: 0 });
    try { await fn(); } catch (e) { console.error(e); toast(t('printFailed') + ' ' + (e.message || ''), { type: 'error', timeout: 6000 }); } finally { tst.remove(); }
    return false; // keep the studio open
  };
  const base = sanitizeFileName(name) || 'print';
  await modal({
    title: t('printStudio'), body, wide: true, className: 'modal-print',
    actions: [
      { label: t('close'), value: true },
      { label: t('saveJpeg'), onClick: () => busy(async () => {
        const { P, pages } = layoutPages(o, srcs);
        for (let i = 0; i < pages.length; i++) {
          const c = renderPage(P, pages[i], o, o.dpi);
          let blob = await canvasToBlob(c, 'image/jpeg', 0.93);
          c.width = c.height = 0;
          try { blob = await setJpegDpi(blob, o.dpi); } catch { /* ignore */ }
          await saveBlob(blob, `${base}${pages.length > 1 ? '-' + (i + 1) : ''}.jpg`);
        }
      }) },
      { label: t('print'), onClick: () => busy(() => printPages(o, srcs)) },
      { label: t('downloadPdf'), primary: true, onClick: () => busy(async () => {
        if (!srcs.length) return;
        const blob = await makePdf(o, srcs, name);
        if (await saveBlob(blob, `${base}.pdf`)) toast(t('pdfSaved'), { type: 'success' });
      }) },
    ],
  });
}

const round1 = (v) => Math.round(v * 10) / 10;
