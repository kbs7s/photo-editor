// Original line icons (24×24, stroke based).
const P = {
  select: 'M5 3l13 7.5-5.5 1.6L10.8 18z',
  image: 'M3 5h18v14H3z M7 9.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0 M21 15l-5-5-9 9',
  text: 'M5 7V5h14v2 M12 5v14 M9 19h6',
  shapes: 'M3 13h8v8H3z M17 3l4.5 8h-9z M17 21a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  adjust: 'M4 6h9 M17 6h3 M4 12h3 M11 12h9 M4 18h11 M19 18h1 M15 4v4 M9 10v4 M17 16v4',
  looks: 'M3.5 9.5a5 5 0 1 0 10 0a5 5 0 1 0-10 0 M10.5 9.5a5 5 0 1 0 10 0a5 5 0 1 0-10 0 M7 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  crop: 'M6 2v14a2 2 0 0 0 2 2h14 M2 6h14a2 2 0 0 1 2 2v14',
  canvas: 'M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4 M8 8h8v8H8z',
  layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5 M3 17.5l9 5 9-5',
  undo: 'M9 15L4 10l5-5 M4 10h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 15l5-5-5-5 M20 10H9.5a5.5 5.5 0 0 0 0 11H13',
  export: 'M12 3v12 M7 10l5 5 5-5 M4 19v2h16v-2',
  share: 'M12 3v12 M8 7l4-4 4 4 M5 12v8h14v-8',
  home: 'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M2 12s3.6-7 10-7c2 0 3.7.7 5.1 1.6 M22 12s-3.6 7-10 7c-2 0-3.7-.7-5.1-1.6 M3 3l18 18 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 7.7-1.5',
  trash: 'M3 6h18 M8 6V4h8v2 M6 6l1 15h10l1-15 M10 11v6 M14 11v6',
  copy: 'M8 8h13v13H8z M4 16H3V3h13v1',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12 M18 6L6 18',
  check: 'M4 12l5 5L20 6',
  flipH: 'M12 3v18 M9 7L3 17h6z M15 7l6 10h-6z',
  flipV: 'M3 12h18 M7 9l10-6v6z M7 15l10 6v-6z',
  rotL: 'M3 3v6h6 M3.5 9a9 9 0 1 1 1.4 9.4',
  rotR: 'M21 3v6h-6 M20.5 9a9 9 0 1 0-1.4 9.4',
  up: 'M12 19V5 M5 12l7-7 7 7',
  down: 'M12 5v14 M19 12l-7 7-7-7',
  top: 'M5 4h14 M12 20V8 M6 14l6-6 6 6',
  bottom: 'M5 20h14 M12 4v12 M18 10l-6 6-6-6',
  save: 'M5 3h11l3 3v15H5z M8 3v5h7V3 M8 21v-7h8v7',
  camera: 'M3 8h4l2-3h6l2 3h4v12H3z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  folder: 'M3 6h6l2 2h10v11H3z',
  file: 'M6 2h9l5 5v15H6z M14 2v6h6',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15 15 0 0 1 0 20 M12 2a15 15 0 0 0 0 20',
  compare: 'M12 3v18 M4 5h16v14H4z M12 5l8 14',
  fit: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  more: 'M12 6h.01 M12 12h.01 M12 18h.01',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  grip: 'M9 6h.01 M15 6h.01 M9 12h.01 M15 12h.01 M9 18h.01 M15 18h.01',
  chevDown: 'M6 9l6 6 6-6',
  chevUp: 'M6 15l6-6 6 6',
  reset: 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5',
  alignL: 'M4 3v18 M8 7h12v4H8z M8 14h7v4H8z',
  alignCH: 'M12 3v18 M6 7h12v4H6z M8 14h8v4H8z',
  alignR: 'M20 3v18 M4 7h12v4H4z M9 14h7v4H9z',
  alignT: 'M3 4h18 M7 8h4v12H7z M14 8h4v7h-4z',
  alignCV: 'M3 12h18 M7 6h4v12H7z M14 8h4v8h-4z',
  alignB: 'M3 20h18 M7 4h4v12H7z M14 9h4v7h-4z',
  textL: 'M4 6h16 M4 10h10 M4 14h16 M4 18h10',
  textC: 'M4 6h16 M7 10h10 M4 14h16 M7 18h10',
  textR: 'M4 6h16 M10 10h10 M4 14h16 M10 18h10',
  font: 'M4 20l6-16h1l6 16 M6.5 14h8',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  wifiOff: 'M2 2l20 20 M8.5 16.5a5 5 0 0 1 7 0 M5 12.9a10 10 0 0 1 5.2-2.8 M19 12.9a10 10 0 0 0-2.2-1.6 M2 8.8a15 15 0 0 1 4.2-2.7 M22 8.8A15 15 0 0 0 10.7 5 M12 20h.01',
  upload: 'M12 21V9 M7 14l5-5 5 5 M4 5V3h16v2',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 19v2h16v-2',
  hand: 'M18 11V6a2 2 0 0 0-4 0v5 M14 10V4a2 2 0 0 0-4 0v6 M10 10.5V6a2 2 0 0 0-4 0v8 M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15',
  effects: 'M4 20L14 10 M12 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1z M18 12l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z M5 5l.5 1.5L7 7l-1.5.5L5 9l-.5-1.5L3 7l1.5-.5z',
  sticker: 'M4 4h16v9l-7 7H4z M13 20v-5a2 2 0 0 1 2-2h5 M9 10h.01 M15 10h.01 M9 14.5c1.5 1 3.5 1 5 0',
  brush: 'M18.4 3.6a2 2 0 0 1 2.8 2.8L12 15.6 8.4 12z M8.4 12C5 12 4 14.5 4 16.5S3 20 2 20c3 1 7.5 1 8.5-2.5.4-1.3 0-2.6-.5-3',
  pencil: 'M16 3l5 5L8 21H3v-5z M13.5 5.5l5 5',
  marker: 'M15 3l6 6-9 9H6v-6z M6 18l-3 3h6 M12.5 5.5l6 6',
  spray: 'M8 9h6v12H8z M9 9V6h4v3 M11 3v3 M17 5h.01 M19 3h.01 M19 7h.01 M21 5h.01',
  lineTool: 'M5 19L19 5 M4 18a1.5 1.5 0 1 0 2 2 1.5 1.5 0 0 0-2-2z M18 4a1.5 1.5 0 1 0 2 2 1.5 1.5 0 0 0-2-2z',
  eraser: 'M8 20h12 M3.5 14.5l9-9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 18H7z M9 9l6 6',
  dropper: 'M19 3a2 2 0 0 1 2 2c0 .8-.4 1.3-1 1.9L17.5 9.5 14.5 6.5 17 4c.6-.6 1.2-1 2-1z M15.5 8.5L6 18l-3 3 M13 7l4 4 M6 18l-1 3 3-1',
  collage: 'M3 3h8v11H3z M13 3h8v6h-8z M13 11h8v10h-8z M3 16h8v5H3z',
  print: 'M6 9V3h12v6 M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2 M6 14h12v7H6z',
  template: 'M3 3h18v18H3z M3 9h18 M9 9v12',
  select2: 'M4 4h3 M10 4h4 M17 4h3v3 M20 10v4 M20 17v3h-3 M14 20h-4 M7 20H4v-3 M4 14v-4 M4 7V4',
  heal: 'M10.5 3.5l10 10a3.5 3.5 0 0 1-5 5l-10-10a3.5 3.5 0 0 1 5-5z M8 13l5-5 M12 12h.01 M10 10h.01 M14 14h.01',
  center: 'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};

export function icon(name, size = 20) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', P[name] || P.sparkle);
  svg.append(path);
  return svg;
}
