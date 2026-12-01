// Ready-made design templates (original layouts). Each template is a small
// recipe in relative units that is turned into an ordinary editable project.
// Text comes in Arabic and English; the interface language picks one.
import { createDoc, createTextLayer, createShapeLayer, createImageLayer, addLayer } from './layer-manager.js';
import { applyTextStyle, TEXT_PRESETS, syncTextBox } from './text-engine.js';
import { assets, addAssetFromBlob, addAssetFromCanvas } from './asset-store.js';
import { STICKER_SETS, stickerSvg, svgBlob } from './stickers.js';
import { uid } from './utils.js';

export const TEMPLATE_CATS = ['all', 'social', 'story', 'occasion', 'business', 'print'];

const AR = { title: 'Lalezar', body: 'Cairo', elegant: 'Amiri', script: 'Aref Ruqaa', kufi: 'Reem Kufi' };
const EN = { title: 'Bebas Neue', body: 'Montserrat', elegant: 'Playfair Display', script: 'Pacifico', kufi: 'Montserrat' };

// Text item: { t:'text', en, ar, font: key of AR/EN, size (× width), x, y (0–1), color, preset, weight, ...layer props }
// Shape: { t:'shape', shape, x, y, w, h (0–1 of width/height), fill, gradient, radius (× width), stroke, opacity }
// Photo placeholder: { t:'photo', x, y, w, h, radius (× width), border }
// Sticker: { t:'sticker', ref:'set:id', x, y, w (× width), c, d }
export const TEMPLATES = [
  {
    id: 'sale', cat: 'social', w: 1080, h: 1080,
    bg: { type: 'gradient', gradient: { kind: 'linear', from: '#ff512f', to: '#dd2476', angle: 135 } },
    items: [
      { t: 'photo', x: 0.5, y: 0.6, w: 0.62, h: 0.46, radius: 0.04, border: { width: 0.012, color: '#ffffff' } },
      { t: 'text', en: 'BIG SALE', ar: 'تخفيضات كبرى', font: 'title', size: 0.15, x: 0.5, y: 0.17, preset: 'retro3d' },
      { t: 'sticker', ref: 'badges:seal', x: 0.8, y: 0.37, w: 0.25, c: '#ffd23f', d: '#7a1200' },
      { t: 'text', en: '-50%', ar: '‎-50%', font: 'title', size: 0.07, x: 0.8, y: 0.37, color: '#7a1200', shadow: { enabled: false } },
      { t: 'text', en: 'This weekend only', ar: 'نهاية هذا الأسبوع فقط', font: 'body', size: 0.042, x: 0.5, y: 0.9, preset: 'label' },
    ],
  },
  {
    id: 'quote', cat: 'social', w: 1080, h: 1080,
    bg: { type: 'pattern', pattern: { kind: 'dots', color1: '#e9e3d6', color2: '#f7f3ea', size: 36 } },
    items: [
      { t: 'shape', shape: 'roundrect', x: 0.5, y: 0.5, w: 0.82, h: 0.66, fill: '#ffffff', radius: 0.04, shadow: { enabled: true, color: '#000000', opacity: 0.12, blur: 40, x: 0, y: 14 } },
      { t: 'text', en: '“', ar: '“', font: 'elegant', size: 0.2, x: 0.5, y: 0.26, color: '#c08a1e', shadow: { enabled: false } },
      { t: 'text', en: 'Small steps every day\nlead to big results', ar: 'خطوات صغيرة كل يوم\nتصنع نتائج كبيرة', font: 'elegant', size: 0.06, x: 0.5, y: 0.5, color: '#1f2430', lineHeight: 1.5, shadow: { enabled: false } },
      { t: 'shape', shape: 'line', x: 0.5, y: 0.66, w: 0.12, h: 0.004, stroke: { width: 4, color: '#c08a1e' } },
      { t: 'text', en: 'YOUR NAME', ar: 'اسمك هنا', font: 'body', size: 0.032, x: 0.5, y: 0.72, color: '#6b7280', letterSpacing: 4, shadow: { enabled: false } },
    ],
  },
  {
    id: 'product', cat: 'social', w: 1080, h: 1350,
    bg: { type: 'color', color: '#111318' },
    items: [
      { t: 'photo', x: 0.5, y: 0.36, w: 1, h: 0.72 },
      { t: 'shape', shape: 'rect', x: 0.5, y: 0.86, w: 1, h: 0.28, fill: '#111318' },
      { t: 'text', en: 'NEW ARRIVAL', ar: 'وصل حديثًا', font: 'title', size: 0.1, x: 0.5, y: 0.8, preset: 'gold' },
      { t: 'text', en: 'Order now • Free delivery', ar: 'اطلب الآن • توصيل مجاني', font: 'body', size: 0.038, x: 0.5, y: 0.9, color: '#e5e7eb', shadow: { enabled: false } },
    ],
  },
  {
    id: 'eid', cat: 'occasion', w: 1080, h: 1080,
    bg: { type: 'gradient', gradient: { kind: 'radial', from: '#1d3b6e', to: '#070f22', angle: 0 } },
    items: [
      { t: 'sticker', ref: 'celebration:moonStar', x: 0.5, y: 0.3, w: 0.3, c: '#f3c969', d: '#fff1b8' },
      { t: 'text', en: 'Eid Mubarak', ar: 'عيد مبارك', font: 'script', size: 0.14, x: 0.5, y: 0.58, preset: 'gold' },
      { t: 'text', en: 'Wishing you joy and peace', ar: 'كل عام وأنتم بخير', font: 'body', size: 0.045, x: 0.5, y: 0.74, color: '#dbe4ff', shadow: { enabled: false } },
      { t: 'sticker', ref: 'decor:divider', x: 0.5, y: 0.84, w: 0.4, c: '#f3c969', d: '#f3c969' },
    ],
  },
  {
    id: 'ramadan', cat: 'story', w: 1080, h: 1920,
    bg: { type: 'gradient', gradient: { kind: 'linear', from: '#2a0845', to: '#6441a5', angle: 180 } },
    items: [
      { t: 'sticker', ref: 'celebration:lantern', x: 0.27, y: 0.2, w: 0.2, c: '#f7c548', d: '#f7c548' },
      { t: 'sticker', ref: 'celebration:lantern', x: 0.73, y: 0.16, w: 0.15, c: '#f7c548', d: '#f7c548' },
      { t: 'sticker', ref: 'celebration:moonStar', x: 0.5, y: 0.4, w: 0.32, c: '#f7c548', d: '#ffffff' },
      { t: 'text', en: 'Ramadan Kareem', ar: 'رمضان كريم', font: 'script', size: 0.11, x: 0.5, y: 0.58, preset: 'gold' },
      { t: 'text', en: 'May this month bring you peace', ar: 'أعاده الله علينا وعليكم بالخير', font: 'body', size: 0.045, x: 0.5, y: 0.68, color: '#efe7ff', shadow: { enabled: false } },
    ],
  },
  {
    id: 'birthday', cat: 'story', w: 1080, h: 1920,
    bg: { type: 'gradient', gradient: { kind: 'linear', from: '#ffd1dc', to: '#ff6f91', angle: 160 } },
    items: [
      { t: 'sticker', ref: 'celebration:confetti', x: 0.5, y: 0.12, w: 0.9, c: '#ffffff', d: '#ffd23f' },
      { t: 'photo', x: 0.5, y: 0.38, w: 0.62, h: 0.35, radius: 0.31, border: { width: 0.02, color: '#ffffff' } },
      { t: 'text', en: 'Happy\nBirthday', ar: 'عيد ميلاد\nسعيد', font: 'script', size: 0.14, x: 0.5, y: 0.66, color: '#ffffff', lineHeight: 1.1, preset: 'double' },
      { t: 'sticker', ref: 'celebration:balloon', x: 0.15, y: 0.84, w: 0.16, c: '#ff3d77', d: '#ffffff' },
      { t: 'sticker', ref: 'celebration:balloon', x: 0.85, y: 0.82, w: 0.16, c: '#7b2ff7', d: '#ffffff' },
      { t: 'text', en: 'Your Name', ar: 'الاسم', font: 'body', size: 0.05, x: 0.5, y: 0.86, color: '#5a1030', shadow: { enabled: false } },
    ],
  },
  {
    id: 'wedding', cat: 'print', w: 1200, h: 1800,
    bg: { type: 'color', color: '#f8f3ea' },
    items: [
      { t: 'sticker', ref: 'frames:frameOrnate', x: 0.5, y: 0.5, w: 0.92, c: '#b28a3c', d: '#b28a3c', h: 0.95 },
      { t: 'sticker', ref: 'decor:laurel', x: 0.5, y: 0.25, w: 0.4, c: '#8a9a5b', d: '#b28a3c' },
      { t: 'text', en: 'Together with their families', ar: 'بكل الحب ندعوكم لحضور حفل زفاف', font: 'body', size: 0.035, x: 0.5, y: 0.37, color: '#6b5a3a', shadow: { enabled: false } },
      { t: 'text', en: 'Ahmed & Sara', ar: 'أحمد وسارة', font: 'elegant', size: 0.1, x: 0.5, y: 0.48, preset: 'luxury' },
      { t: 'text', en: 'SATURDAY · 12 JUNE · 8 PM', ar: 'السبت · 12 حزيران · 8 مساءً', font: 'body', size: 0.034, x: 0.5, y: 0.6, color: '#3d3322', letterSpacing: 2, shadow: { enabled: false } },
      { t: 'text', en: 'Venue name, City', ar: 'اسم القاعة، المدينة', font: 'body', size: 0.032, x: 0.5, y: 0.66, color: '#6b5a3a', shadow: { enabled: false } },
      { t: 'sticker', ref: 'decor:divider', x: 0.5, y: 0.74, w: 0.36, c: '#b28a3c', d: '#b28a3c' },
    ],
  },
  {
    id: 'youtube', cat: 'social', w: 1280, h: 720,
    bg: { type: 'gradient', gradient: { kind: 'linear', from: '#0f2027', to: '#2c5364', angle: 90 } },
    items: [
      { t: 'photo', x: 0.73, y: 0.5, w: 0.54, h: 1 },
      { t: 'text', en: 'TOP 10\nTIPS', ar: 'أفضل 10\nنصائح', font: 'title', size: 0.12, x: 0.26, y: 0.45, preset: 'double', lineHeight: 1.05 },
      { t: 'sticker', ref: 'arrows:arrowCurve', x: 0.46, y: 0.78, w: 0.14, c: '#ffd23f', d: '#ffd23f' },
    ],
  },
  {
    id: 'opening', cat: 'business', w: 1080, h: 1080,
    bg: { type: 'gradient', gradient: { kind: 'radial', from: '#2b2b2b', to: '#0a0a0a', angle: 0 } },
    items: [
      { t: 'sticker', ref: 'decor:sparkles', x: 0.2, y: 0.18, w: 0.16, c: '#f6d365', d: '#ffffff' },
      { t: 'text', en: 'GRAND\nOPENING', ar: 'الافتتاح\nالكبير', font: 'title', size: 0.15, x: 0.5, y: 0.38, preset: 'gold', lineHeight: 1.05 },
      { t: 'sticker', ref: 'badges:ribbon', x: 0.5, y: 0.66, w: 0.72, c: '#c62828', d: '#8e1b1b' },
      { t: 'text', en: 'JOIN US · 1 MAY', ar: 'انضموا إلينا · 1 أيار', font: 'body', size: 0.045, x: 0.5, y: 0.655, color: '#ffffff', shadow: { enabled: false } },
      { t: 'text', en: 'Store name · Address', ar: 'اسم المتجر · العنوان', font: 'body', size: 0.036, x: 0.5, y: 0.86, color: '#d1d5db', shadow: { enabled: false } },
    ],
  },
  {
    id: 'hiring', cat: 'business', w: 1080, h: 1080,
    bg: { type: 'color', color: '#0e4f88' },
    items: [
      { t: 'shape', shape: 'ellipse', x: 0.92, y: 0.08, w: 0.6, h: 0.6, fill: '#1a6fbf', opacity: 0.8 },
      { t: 'shape', shape: 'ellipse', x: 0.05, y: 0.98, w: 0.5, h: 0.5, fill: '#ffb703', opacity: 0.9 },
      { t: 'text', en: "WE'RE\nHIRING!", ar: 'نحن\nنوظّف!', font: 'title', size: 0.15, x: 0.5, y: 0.32, color: '#ffffff', lineHeight: 1.05 },
      { t: 'text', en: 'Graphic Designer', ar: 'مصمم جرافيك', font: 'body', size: 0.06, x: 0.5, y: 0.58, preset: 'label', bg: { enabled: true, color: '#ffb703', opacity: 1, padding: 0.35, radius: 0.3 }, color: '#0e2a47' },
      { t: 'text', en: 'Send your CV: jobs@example.com', ar: 'أرسل سيرتك الذاتية: jobs@example.com', font: 'body', size: 0.035, x: 0.5, y: 0.76, color: '#e0ecff', shadow: { enabled: false } },
    ],
  },
  {
    id: 'businessCard', cat: 'print', w: 1050, h: 600,
    bg: { type: 'color', color: '#ffffff' },
    items: [
      { t: 'shape', shape: 'rect', x: 0.16, y: 0.5, w: 0.32, h: 1, fill: '#1f2a44' },
      { t: 'sticker', ref: 'decor:sparkle', x: 0.16, y: 0.42, w: 0.13, c: '#f3c969', d: '#f3c969' },
      { t: 'text', en: 'BRAND', ar: 'العلامة', font: 'title', size: 0.06, x: 0.16, y: 0.66, color: '#ffffff', shadow: { enabled: false } },
      { t: 'text', en: 'Your Name', ar: 'الاسم الكامل', font: 'elegant', size: 0.07, x: 0.66, y: 0.3, color: '#1f2a44', shadow: { enabled: false } },
      { t: 'text', en: 'Job Title', ar: 'المسمى الوظيفي', font: 'body', size: 0.035, x: 0.66, y: 0.44, color: '#b28a3c', shadow: { enabled: false } },
      { t: 'text', en: '+964 000 000 0000\nname@example.com\nwww.example.com', ar: '‎+964 000 000 0000\nname@example.com\nwww.example.com', font: 'body', size: 0.03, x: 0.66, y: 0.7, color: '#374151', lineHeight: 1.6, fontWeight: 400, shadow: { enabled: false } },
    ],
  },
  {
    id: 'flyer', cat: 'print', w: 1240, h: 1754,
    bg: { type: 'color', color: '#ffffff' },
    items: [
      { t: 'photo', x: 0.5, y: 0.22, w: 1, h: 0.44 },
      { t: 'shape', shape: 'rect', x: 0.5, y: 0.47, w: 1, h: 0.08, fill: '#ff6b4a' },
      { t: 'text', en: 'EVENT TITLE', ar: 'عنوان الفعالية', font: 'title', size: 0.08, x: 0.5, y: 0.47, color: '#ffffff', shadow: { enabled: false } },
      { t: 'text', en: '• Point one about the event\n• Point two about the event\n• Point three about the event', ar: '• النقطة الأولى عن الفعالية\n• النقطة الثانية عن الفعالية\n• النقطة الثالثة عن الفعالية', font: 'body', size: 0.036, x: 0.5, y: 0.64, color: '#1f2937', lineHeight: 1.8, fontWeight: 400, shadow: { enabled: false } },
      { t: 'shape', shape: 'rect', x: 0.5, y: 0.93, w: 1, h: 0.14, fill: '#1f2937' },
      { t: 'text', en: 'Date · Time · Place · Phone', ar: 'التاريخ · الوقت · المكان · الهاتف', font: 'body', size: 0.034, x: 0.5, y: 0.93, color: '#ffffff', shadow: { enabled: false } },
    ],
  },
  {
    id: 'certificate', cat: 'print', w: 1754, h: 1240,
    bg: { type: 'color', color: '#fffdf7' },
    items: [
      { t: 'sticker', ref: 'frames:frameOrnate', x: 0.5, y: 0.5, w: 0.96, h: 0.94, c: '#1f3b63', d: '#b28a3c' },
      { t: 'text', en: 'CERTIFICATE OF ACHIEVEMENT', ar: 'شهادة تقدير', font: 'elegant', size: 0.045, x: 0.5, y: 0.24, color: '#1f3b63', letterSpacing: 4, shadow: { enabled: false } },
      { t: 'text', en: 'This certificate is presented to', ar: 'تُمنح هذه الشهادة إلى', font: 'body', size: 0.02, x: 0.5, y: 0.36, color: '#6b7280', fontWeight: 400, shadow: { enabled: false } },
      { t: 'text', en: 'Recipient Name', ar: 'اسم المكرَّم', font: 'script', size: 0.055, x: 0.5, y: 0.48, preset: 'luxury' },
      { t: 'shape', shape: 'line', x: 0.5, y: 0.57, w: 0.4, h: 0.003, stroke: { width: 3, color: '#b28a3c' } },
      { t: 'text', en: 'For outstanding work and dedication', ar: 'تقديرًا لجهوده المتميزة وتفانيه', font: 'body', size: 0.02, x: 0.5, y: 0.63, color: '#374151', fontWeight: 400, shadow: { enabled: false } },
      { t: 'sticker', ref: 'badges:seal', x: 0.5, y: 0.8, w: 0.1, c: '#b28a3c', d: '#fff1b8' },
      { t: 'text', en: 'Signature', ar: 'التوقيع', font: 'body', size: 0.016, x: 0.24, y: 0.84, color: '#6b7280', fontWeight: 400, shadow: { enabled: false } },
      { t: 'text', en: 'Date', ar: 'التاريخ', font: 'body', size: 0.016, x: 0.76, y: 0.84, color: '#6b7280', fontWeight: 400, shadow: { enabled: false } },
      { t: 'shape', shape: 'line', x: 0.24, y: 0.8, w: 0.18, h: 0.002, stroke: { width: 2, color: '#9ca3af' } },
      { t: 'shape', shape: 'line', x: 0.76, y: 0.8, w: 0.18, h: 0.002, stroke: { width: 2, color: '#9ca3af' } },
    ],
  },
  {
    id: 'thanks', cat: 'occasion', w: 1080, h: 1080,
    bg: { type: 'pattern', pattern: { kind: 'diagonal', color1: '#ffe0e9', color2: '#fff5f8', size: 48 } },
    items: [
      { t: 'sticker', ref: 'decor:heart', x: 0.5, y: 0.3, w: 0.22, c: '#ff4d7d', d: '#ffffff' },
      { t: 'text', en: 'Thank You', ar: 'شكرًا لكم', font: 'script', size: 0.13, x: 0.5, y: 0.52, color: '#c2185b', shadow: { enabled: false } },
      { t: 'text', en: 'for being part of our story', ar: 'لأنكم جزء من حكايتنا', font: 'body', size: 0.045, x: 0.5, y: 0.66, color: '#6d4c5a', shadow: { enabled: false } },
    ],
  },
];

/** Grey placeholder image that invites the user to replace it. */
function placeholderCanvas(w, h) {
  const c = document.createElement('canvas');
  const k = Math.min(1, 800 / Math.max(w, h));
  c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k));
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, '#9aa3b2'); g.addColorStop(1, '#6b7385');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  const s = Math.min(c.width, c.height) * 0.22;
  x.translate(c.width / 2, c.height / 2);
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = Math.max(2, s * 0.07); x.lineJoin = 'round';
  x.strokeRect(-s, -s * 0.75, s * 2, s * 1.5);
  x.beginPath(); x.arc(-s * 0.4, -s * 0.25, s * 0.2, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(-s, s * 0.6); x.lineTo(-s * 0.2, -s * 0.05); x.lineTo(s * 0.3, s * 0.4); x.lineTo(s * 0.6, s * 0.15); x.lineTo(s, s * 0.55); x.stroke();
  return c;
}

function tempAsset(source) {
  const id = 'tmp-' + uid();
  const a = { id, source, width: source.width, height: source.height, temp: true };
  assets.set(id, a);
  return a;
}

async function svgToCanvas(svg, size) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const k = size / Math.max(img.naturalWidth || 100, img.naturalHeight || 100);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((img.naturalWidth || 100) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || 100) * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export const templateFonts = (lang) => Object.values(lang === 'ar' ? AR : EN);

/**
 * Builds a document from a template. With `preview`, images stay in memory only
 * (for thumbnails); otherwise they are stored like any other asset.
 */
export async function buildTemplateDoc(tp, lang, { preview = false } = {}) {
  const W = tp.w, H = tp.h;
  const doc = createDoc(W, H, '#ffffff');
  doc.background = JSON.parse(JSON.stringify({ color: '#ffffff', ...tp.bg }));
  const fonts = lang === 'ar' ? AR : EN;
  for (const it of tp.items) {
    if (it.t === 'text') {
      const { t: _t, en, ar, font, size, x, y, preset, ...rest } = it;
      const fontSize = Math.round(size * W);
      const l = createTextLayer(doc, { text: lang === 'ar' ? ar : en, fontFamily: fonts[font] || fonts.body, fontSize, x: x * W, y: y * H });
      if (preset) applyTextStyle(l, TEXT_PRESETS.find((p) => p.id === preset)?.style || {});
      if (!preset) l.shadow = { ...l.shadow, enabled: false };
      for (const [k, v] of Object.entries(rest)) {
        if (k === 'bg' && v.enabled) l.bg = { ...l.bg, ...v, padding: v.padding * fontSize, radius: v.radius * fontSize };
        else if (k === 'shadow') l.shadow = { ...l.shadow, ...v };
        else l[k] = v;
      }
      if (lang === 'ar') l.direction = 'auto';
      syncTextBox(l);
      addLayer(doc, l);
    } else if (it.t === 'shape') {
      const l = createShapeLayer(doc, it.shape);
      Object.assign(l, {
        x: it.x * W, y: it.y * H, w: it.w * W, h: it.h * H,
        fill: it.fill || l.fill, opacity: it.opacity ?? 1,
        radius: (it.radius || 0) * W,
      });
      if (it.gradient) { l.fillMode = 'gradient'; l.gradient = it.gradient; }
      if (it.stroke) l.stroke = { ...it.stroke };
      if (it.shadow) l.shadow = { ...l.shadow, ...it.shadow };
      if (it.shape === 'line') l.fillMode = 'none';
      addLayer(doc, l);
    } else if (it.t === 'photo') {
      const w = it.w * W, hh = it.h * H;
      const c = placeholderCanvas(w, hh);
      const a = preview ? tempAsset(c) : addAssetFromCanvas(c, 'photo');
      const l = createImageLayer(a, doc, { fit: false });
      Object.assign(l, { x: it.x * W, y: it.y * H, w, h: hh, radius: (it.radius || 0) * W, placeholder: true });
      if (it.border) l.border = { width: it.border.width * W, color: it.border.color };
      addLayer(doc, l);
    } else if (it.t === 'sticker') {
      const [setId, id] = it.ref.split(':');
      const svg = STICKER_SETS.find((s) => s.id === setId)?.items[id];
      if (!svg) continue;
      const colored = stickerSvg(svg, it.c, it.d);
      const w = it.w * W;
      const a = preview ? tempAsset(await svgToCanvas(colored, Math.min(400, w))) : await addAssetFromBlob(svgBlob(colored), id);
      const l = createImageLayer(a, doc, { fit: false });
      l.w = w;
      l.h = it.h ? it.h * H : (w * a.height) / a.width;
      Object.assign(l, { x: it.x * W, y: it.y * H, sticker: { ref: `set:${setId}:${id}`, color: it.c, accent: it.d } });
      addLayer(doc, l);
    }
  }
  return doc;
}
