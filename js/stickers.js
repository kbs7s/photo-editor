// Built-in sticker library (original vector artwork) and the user's own stickers.
// Vector stickers use {c} (main colour) and {d} (accent) so they can be recoloured.
import { db } from './storage-manager.js';
import { uid } from './utils.js';

const S = (vb, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`;

export const STICKER_SETS = [
  {
    id: 'decor', items: {
      sparkle: S('0 0 100 100', '<path fill="{c}" d="M50 4c4 26 20 42 46 46-26 4-42 20-46 46-4-26-20-42-46-46 26-4 42-20 46-46z"/>'),
      sparkles: S('0 0 120 100', '<path fill="{c}" d="M45 10c3 20 15 32 35 35-20 3-32 15-35 35-3-20-15-32-35-35 20-3 32-15 35-35z"/><path fill="{d}" d="M95 50c2 11 8 17 19 19-11 2-17 8-19 19-2-11-8-17-19-19 11-2 17-8 19-19z"/>'),
      heart: S('0 0 100 90', '<path fill="{c}" d="M50 88S4 60 4 28C4 12 16 2 29 2c10 0 17 6 21 13C54 8 61 2 71 2c13 0 25 10 25 26 0 32-46 60-46 60z"/>'),
      burst: S('0 0 100 100', `<path fill="{c}" d="${starPath(50, 50, 48, 36, 16)}"/>`),
      flourish: S('0 0 200 60', '<path fill="none" stroke="{c}" stroke-width="4" stroke-linecap="round" d="M10 30h60c10 0 14-14 4-18s-16 8-8 14c10 8 24-6 34-6s24 14 34 6c8-6 2-18-8-14s-6 18 4 18h60"/><circle cx="100" cy="30" r="5" fill="{d}"/>'),
      laurel: S('0 0 200 120', laurel()),
      divider: S('0 0 240 30', '<path stroke="{c}" stroke-width="3" d="M4 15h90M146 15h90"/><path fill="{d}" d="M120 3l12 12-12 12-12-12z"/><circle cx="100" cy="15" r="3" fill="{c}"/><circle cx="140" cy="15" r="3" fill="{c}"/>'),
      crown: S('0 0 120 90', '<path fill="{c}" d="M8 28l26 22 26-40 26 40 26-22-10 52H18z"/><rect x="18" y="80" width="84" height="8" rx="3" fill="{d}"/><circle cx="8" cy="26" r="6" fill="{d}"/><circle cx="60" cy="8" r="6" fill="{d}"/><circle cx="112" cy="26" r="6" fill="{d}"/>'),
    },
  },
  {
    id: 'badges', items: {
      seal: S('0 0 120 120', `<path fill="{c}" d="${starPath(60, 60, 58, 50, 24)}"/><circle cx="60" cy="60" r="40" fill="none" stroke="{d}" stroke-width="3" stroke-dasharray="4 4"/>`),
      ribbon: S('0 0 240 80', '<path fill="{d}" d="M4 22h40v40H4l12-20z"/><path fill="{d}" d="M236 22h-40v40h40l-12-20z"/><rect x="26" y="10" width="188" height="48" rx="4" fill="{c}"/>'),
      tag: S('0 0 160 90', '<path fill="{c}" d="M40 6h112a4 4 0 0 1 4 4v70a4 4 0 0 1-4 4H40L4 45z"/><circle cx="30" cy="45" r="7" fill="{d}"/>'),
      circle: S('0 0 120 120', '<circle cx="60" cy="60" r="56" fill="{c}"/><circle cx="60" cy="60" r="46" fill="none" stroke="{d}" stroke-width="4"/>'),
      shield: S('0 0 100 120', '<path fill="{c}" d="M50 4l42 14v34c0 32-20 54-42 64C28 106 8 84 8 52V18z"/><path fill="none" stroke="{d}" stroke-width="4" d="M50 16l30 10v26c0 24-14 40-30 48-16-8-30-24-30-48V26z"/>'),
      banner: S('0 0 260 70', '<path fill="{c}" d="M4 8h252l-16 27 16 27H4l16-27z"/>'),
    },
  },
  {
    id: 'frames', items: {
      frameSimple: S('0 0 200 200', '<rect x="6" y="6" width="188" height="188" fill="none" stroke="{c}" stroke-width="12"/><rect x="22" y="22" width="156" height="156" fill="none" stroke="{d}" stroke-width="3"/>'),
      frameRound: S('0 0 200 200', '<rect x="8" y="8" width="184" height="184" rx="34" fill="none" stroke="{c}" stroke-width="14"/>'),
      frameCircle: S('0 0 200 200', '<circle cx="100" cy="100" r="90" fill="none" stroke="{c}" stroke-width="14"/><circle cx="100" cy="100" r="74" fill="none" stroke="{d}" stroke-width="3" stroke-dasharray="6 6"/>'),
      frameCorners: S('0 0 200 200', '<g fill="none" stroke="{c}" stroke-width="8" stroke-linecap="round"><path d="M8 60V8h52M140 8h52v52M192 140v52h-52M60 192H8v-52"/></g><g fill="{d}"><circle cx="8" cy="8" r="7"/><circle cx="192" cy="8" r="7"/><circle cx="192" cy="192" r="7"/><circle cx="8" cy="192" r="7"/></g>'),
      frameOrnate: S('0 0 200 200', '<rect x="16" y="16" width="168" height="168" fill="none" stroke="{c}" stroke-width="6"/><g fill="{c}">' + [[16, 16], [184, 16], [184, 184], [16, 184]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12"/>`).join('') + '</g><g fill="{d}">' + [[16, 16], [184, 16], [184, 184], [16, 184]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join('') + '</g><path fill="none" stroke="{d}" stroke-width="2" d="M28 28h144v144H28z"/>'),
      framePolaroid: S('0 0 180 210', '<path fill="{c}" fill-rule="evenodd" d="M0 0h180v210H0zM14 14v150h152V14z"/>'),
    },
  },
  {
    id: 'arrows', items: {
      arrowCurve: S('0 0 160 120', '<path fill="none" stroke="{c}" stroke-width="8" stroke-linecap="round" d="M14 100C30 40 80 20 130 30"/><path fill="{c}" d="M150 32l-30 18 6-20-14-16z"/>'),
      arrowHand: S('0 0 200 80', '<path fill="none" stroke="{c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" d="M8 46c30-10 60 8 90-2s50-14 84-6M160 18l24 20-26 16"/>'),
      arrowDouble: S('0 0 200 60', '<path fill="{c}" d="M4 30l36-26v16h120V4l36 26-36 26V40H40v16z"/>'),
      arrowCircle: S('0 0 120 120', '<path fill="none" stroke="{c}" stroke-width="10" stroke-linecap="round" d="M96 60a36 36 0 1 1-12-27"/><path fill="{c}" d="M98 16v34H64z"/>'),
      chevrons: S('0 0 180 70', '<g fill="none" stroke="{c}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"><path d="M14 10l26 25-26 25M74 10l26 25-26 25M134 10l26 25-26 25"/></g>'),
    },
  },
  {
    id: 'bubbles', items: {
      speech: S('0 0 160 130', '<path fill="{c}" d="M20 6h120a14 14 0 0 1 14 14v62a14 14 0 0 1-14 14H64l-34 28 6-28H20A14 14 0 0 1 6 82V20A14 14 0 0 1 20 6z"/>'),
      thought: S('0 0 160 140', '<ellipse cx="82" cy="56" rx="72" ry="48" fill="{c}"/><circle cx="34" cy="112" r="12" fill="{c}"/><circle cx="16" cy="130" r="7" fill="{c}"/>'),
      shout: S('0 0 160 140', `<path fill="{c}" d="${starPath(80, 66, 74, 52, 14)}"/>`),
      roundBubble: S('0 0 140 140', '<path fill="{c}" d="M70 6a62 58 0 1 1-30 109L8 128l12-30A62 58 0 0 1 70 6z"/>'),
    },
  },
  {
    id: 'icons', items: {
      like: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="{d}" d="M50 74S24 58 24 40c0-9 7-15 14-15 6 0 10 3 12 8 2-5 6-8 12-8 7 0 14 6 14 15 0 18-26 34-26 34z"/>'),
      chat: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="{d}" d="M28 30h44a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H48l-14 10 2-10h-8a6 6 0 0 1-6-6V36a6 6 0 0 1 6-6z"/>'),
      pin: S('0 0 80 110', '<path fill="{c}" d="M40 4C20 4 6 18 6 38c0 26 34 66 34 66s34-40 34-66C74 18 60 4 40 4z"/><circle cx="40" cy="38" r="13" fill="{d}"/>'),
      phone: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="{d}" d="M34 24l10 2 5 14-7 6c4 8 9 13 17 17l6-7 14 5 2 10c-2 6-8 9-14 8-24-4-40-20-44-44-1-6 2-11 11-11z"/>'),
      mail: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><rect x="24" y="32" width="52" height="36" rx="4" fill="{d}"/><path fill="none" stroke="{c}" stroke-width="4" d="M26 36l24 18 24-18"/>'),
      play: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="{d}" d="M40 30l30 20-30 20z"/>'),
      cart: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="none" stroke="{d}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" d="M24 30h8l8 30h28l6-22H36"/><circle cx="44" cy="70" r="4" fill="{d}"/><circle cx="66" cy="70" r="4" fill="{d}"/>'),
      check: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><path fill="none" stroke="{d}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" d="M28 52l14 14 30-32"/>'),
      stars5: S('0 0 260 52', [0, 1, 2, 3, 4].map((i) => `<path fill="{c}" d="${starPath(26 + i * 52, 27, 24, 10, 5)}"/>`).join('')),
      camera: S('0 0 100 100', '<circle cx="50" cy="50" r="48" fill="{c}"/><rect x="22" y="34" width="56" height="38" rx="6" fill="{d}"/><rect x="40" y="27" width="20" height="10" rx="3" fill="{d}"/><circle cx="50" cy="53" r="11" fill="{c}"/>'),
    },
  },
  {
    id: 'celebration', items: {
      rings: S('0 0 140 100', '<circle cx="52" cy="58" r="34" fill="none" stroke="{c}" stroke-width="9"/><circle cx="88" cy="58" r="34" fill="none" stroke="{d}" stroke-width="9"/><path fill="{d}" d="M52 14l8 8-8 8-8-8z"/>'),
      balloon: S('0 0 80 140', '<ellipse cx="40" cy="44" rx="34" ry="40" fill="{c}"/><path fill="{c}" d="M34 84h12l-6 8z"/><path fill="none" stroke="{d}" stroke-width="2" d="M40 92c-10 14 10 22 0 44"/><ellipse cx="28" cy="30" rx="7" ry="11" fill="#ffffff" opacity=".35"/>'),
      gift: S('0 0 120 120', '<rect x="12" y="46" width="96" height="66" rx="4" fill="{c}"/><rect x="6" y="32" width="108" height="20" rx="4" fill="{c}"/><rect x="52" y="32" width="16" height="80" fill="{d}"/><path fill="none" stroke="{d}" stroke-width="7" d="M60 32c-8-22-34-24-30-8 3 10 30 8 30 8 0 0 27 2 30-8 4-16-22-14-30 8z"/>'),
      confetti: S('0 0 160 120', [[20, 20, 0], [60, 10, 40], [110, 24, -30], [140, 60, 20], [30, 70, 60], [80, 60, -20], [120, 100, 45], [50, 104, 10], [96, 30, 70]].map(([x, y, r], i) => `<rect x="${x}" y="${y}" width="16" height="7" rx="2" fill="${i % 2 ? '{c}' : '{d}'}" transform="rotate(${r} ${x + 8} ${y + 3})"/>`).join('')),
      moonStar: S('0 0 120 120', '<path fill="{c}" d="M70 10a50 50 0 1 0 40 72A44 44 0 0 1 70 10z"/><path fill="{d}" d="M88 24l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/>'),
      lantern: S('0 0 80 150', '<path fill="none" stroke="{d}" stroke-width="3" d="M40 2v14"/><path fill="{d}" d="M26 16h28l-4 12H30z"/><path fill="{c}" d="M22 28h36l10 30-10 52H22L12 58z"/><path fill="{d}" d="M28 110h24l-4 12H32z"/><path fill="#ffffff" opacity=".5" d="M40 44l8 18-8 22-8-22z"/>'),
    },
  },
];

export const EMOJI = ['😀', '😂', '😍', '🥰', '😎', '🤩', '😢', '😡', '👍', '👏', '🙏', '💪', '❤️', '💙', '💚', '💛', '🔥', '⭐', '✨', '🎉', '🎂', '🎁', '🎈', '💐', '🌹', '🌸', '🌙', '☀️', '⚡', '💯', '✅', '❌', '📍', '📞', '📷', '🛒', '💰', '🏆', '👑', '💍', '🕌', '🕋', '☕', '🍰', '⚽', '🚗', '✈️', '🎵'];

function starPath(cx, cy, ro, ri, n) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 ? ri : ro;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  }
  return d + 'Z';
}

function laurel() {
  let out = '';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const a = (-80 + i * 22) * (Math.PI / 180);
      const x = 100 + side * Math.cos(a) * 70, y = 70 + Math.sin(a) * 50 + 10;
      const rot = side * (i * 22 - 60);
      out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="18" fill="{c}" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    }
  }
  return out + '<path fill="none" stroke="{d}" stroke-width="4" d="M40 100q60 30 120 0"/>';
}

export function stickerSvg(svg, color, accent) {
  return svg.replace(/\{c\}/g, color).replace(/\{d\}/g, accent);
}

export function svgBlob(svg) {
  return new Blob([svg], { type: 'image/svg+xml' });
}

// ---- user stickers (IndexedDB) ----
export async function listUserStickers() {
  try { return (await db.getAll('stickers')).sort((a, b) => b.created - a.created); } catch { return []; }
}
export async function addUserStickers(files) {
  const out = [];
  for (const f of files) {
    if (!/^image\/(png|webp|svg\+xml|gif|jpeg)$/.test(f.type) && !/\.(png|webp|svg)$/i.test(f.name)) continue;
    const rec = { id: uid(), name: f.name.replace(/\.[^.]+$/, ''), blob: f, created: Date.now() };
    await db.put('stickers', rec);
    out.push(rec);
  }
  return out;
}
export async function deleteUserSticker(id) { await db.delete('stickers', id); }

export function recentStickers() {
  try { return JSON.parse(localStorage.getItem('psp.recentStickers')) || []; } catch { return []; }
}
export function pushRecentSticker(ref) {
  const list = [ref, ...recentStickers().filter((r) => r !== ref)].slice(0, 12);
  try { localStorage.setItem('psp.recentStickers', JSON.stringify(list)); } catch { /* ignore */ }
}
