// Minimal PDF writer (no libraries): pages with JPEG images and thin vector lines.
// Coordinates are given in points (1/72 inch) from the top-left of the page.

const enc = new TextEncoder();

/**
 * pages: [{ w, h, images: [{ jpeg: Uint8Array, pxW, pxH, x, y, w, h }], lines: [[x1, y1, x2, y2]], lineGray, lineWidth }]
 * Returns a Blob of type application/pdf.
 */
export function buildPdf(pages, { title = 'Photo Studio Pro' } = {}) {
  const chunks = [];
  let size = 0;
  const offsets = [];
  const push = (data) => { const b = typeof data === 'string' ? enc.encode(data) : data; chunks.push(b); size += b.length; };
  const f = (n) => (Math.round(n * 1000) / 1000).toString();

  // Object numbers: 1 catalog, 2 pages, 3 info, then per page: page, content, images…
  let next = 4;
  const plan = pages.map((p) => {
    const page = next++, content = next++;
    const imgs = p.images.map(() => next++);
    return { page, content, imgs };
  });
  const total = next;

  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // binary marker comment

  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${plan.map((x) => `${x.page} 0 R`).join(' ')}] >>`));
  obj(3, () => push(`<< /Producer (Photo Studio Pro) /Title ${pdfString(title)} >>`));

  pages.forEach((p, i) => {
    const pl = plan[i];
    const xobj = pl.imgs.map((n, k) => `/Im${k} ${n} 0 R`).join(' ');
    obj(pl.page, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(p.w)} ${f(p.h)}] /Resources << /XObject << ${xobj} >> >> /Contents ${pl.content} 0 R >>`));
    let s = '';
    p.images.forEach((im, k) => {
      s += `q ${f(im.w)} 0 0 ${f(im.h)} ${f(im.x)} ${f(p.h - im.y - im.h)} cm /Im${k} Do Q\n`;
    });
    if (p.lines?.length) {
      s += `q ${f(p.lineWidth ?? 0.25)} w ${f(p.lineGray ?? 0.6)} G\n`;
      for (const [x1, y1, x2, y2] of p.lines) s += `${f(x1)} ${f(p.h - y1)} m ${f(x2)} ${f(p.h - y2)} l S\n`;
      s += 'Q\n';
    }
    const data = enc.encode(s);
    obj(pl.content, () => { push(`<< /Length ${data.length} >>\nstream\n`); push(data); push('\nendstream'); });
    p.images.forEach((im, k) => {
      obj(pl.imgs[k], () => {
        push(`<< /Type /XObject /Subtype /Image /Width ${im.pxW} /Height ${im.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n`);
        push(im.jpeg);
        push('\nendstream');
      });
    });
  });

  const xref = size;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) x += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

/** PDF text string: literal for ASCII, UTF-16BE hex otherwise so Arabic names survive. */
function pdfString(s) {
  if (/^[\x20-\x7e]*$/.test(s)) return '(' + s.replace(/[()\\]/g, (c) => '\\' + c) + ')';
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return '<' + hex + '>';
}
