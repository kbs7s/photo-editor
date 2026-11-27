// Vector shape rendering. Shapes are drawn inside their (w × h) box centred at the origin.
import { hexToRgba, linearGradient, roundRectPath } from './text-engine.js';

export function shapePath(ctx, l) {
  const w = l.w, h = l.h, hw = w / 2, hh = h / 2;
  ctx.beginPath();
  switch (l.shape) {
    case 'rect':
    case 'roundrect':
      roundRectPath(ctx, -hw, -hh, w, h, l.radius || 0);
      break;
    case 'ellipse':
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(0, -hh); ctx.lineTo(hw, hh); ctx.lineTo(-hw, hh); ctx.closePath();
      break;
    case 'star': {
      const n = Math.max(3, Math.round(l.points || 5));
      const ir = Math.max(0.05, Math.min(0.95, l.innerRatio ?? 0.45));
      for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / n;
        const r = i % 2 ? ir : 1;
        const x = Math.cos(a) * hw * r, y = Math.sin(a) * hh * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'polygon': {
      const n = Math.max(3, Math.round(l.sides || 6));
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const x = Math.cos(a) * hw, y = Math.sin(a) * hh;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      ctx.moveTo(0, hh);
      ctx.bezierCurveTo(-hw * 0.2, hh * 0.65, -hw, hh * 0.25, -hw, -hh * 0.3);
      ctx.bezierCurveTo(-hw, -hh * 0.85, -hw * 0.35, -hh * 1.05, 0, -hh * 0.55);
      ctx.bezierCurveTo(hw * 0.35, -hh * 1.05, hw, -hh * 0.85, hw, -hh * 0.3);
      ctx.bezierCurveTo(hw, hh * 0.25, hw * 0.2, hh * 0.65, 0, hh);
      ctx.closePath();
      break;
    }
    case 'arrow': {
      const head = Math.min(w * 0.45, h);
      const shaft = h * 0.36;
      ctx.moveTo(-hw, -shaft / 2); ctx.lineTo(hw - head, -shaft / 2); ctx.lineTo(hw - head, -hh);
      ctx.lineTo(hw, 0); ctx.lineTo(hw - head, hh); ctx.lineTo(hw - head, shaft / 2); ctx.lineTo(-hw, shaft / 2);
      ctx.closePath();
      break;
    }
    case 'line':
      ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0);
      break;
    default:
      ctx.rect(-hw, -hh, w, h);
  }
}

export function drawShape(ctx, l) {
  ctx.save();
  const m = ctx.getTransform();
  const sc = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  const s = l.shadow;
  const setShadow = () => {
    if (s?.enabled) {
      ctx.shadowColor = hexToRgba(s.color, s.opacity ?? 0.5);
      ctx.shadowBlur = s.blur * sc; ctx.shadowOffsetX = s.x * sc; ctx.shadowOffsetY = s.y * sc;
    }
  };
  const clear = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };
  shapePath(ctx, l);
  const isLine = l.shape === 'line';
  let shadowUsed = false;
  if (!isLine && l.fillMode !== 'none') {
    setShadow(); shadowUsed = true;
    ctx.fillStyle = l.fillMode === 'gradient' ? linearGradient(ctx, l.w, l.h, l.gradient) : l.fill;
    ctx.fill();
  }
  const sw = l.stroke?.width || 0;
  if (sw > 0) {
    if (shadowUsed) clear(); else setShadow();
    ctx.lineWidth = sw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = l.stroke.color;
    ctx.stroke();
  }
  ctx.restore();
}
