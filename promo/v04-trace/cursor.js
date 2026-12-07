// cursor.js — 设计空间光标、点击涟漪与按压反馈。由 t 决定，无状态。
import { seg, lerp, ease, pulse, noise1, rgba, TAU } from './motion.js';

export function drawCursor(ctx, o) {
  const { x, y, a = 1, press = 0, U = 1 } = o;
  if (a <= 0.002) return;
  const jx = (noise1(x * 0.02 + y * 0.01, 5) - 0.5) * 2;
  const jy = (noise1(y * 0.02 + 7, 9) - 0.5) * 2;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x + jx, y + jy);
  const s = 1 - 0.15 * Math.min(1, press);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10 * U; ctx.shadowOffsetY = 3 * U;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(10,14,20,0.75)';
  ctx.lineWidth = 1.4 * U; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 26 * U);
  ctx.lineTo(6.3 * U, 20.2 * U);
  ctx.lineTo(10.2 * U, 28.8 * U);
  ctx.lineTo(14.0 * U, 27.1 * U);
  ctx.lineTo(10.3 * U, 18.7 * U);
  ctx.lineTo(18.4 * U, 18.5 * U);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function clickRipple(ctx, o) {
  const { x, y, t, at, U = 1 } = o;
  const k = seg(t, at, at + 0.5);
  if (k <= 0 || k >= 1) return;
  ctx.save();
  ctx.strokeStyle = rgba('#60A5FA', 0.55 * (1 - k));
  ctx.lineWidth = 2.4 * U * (1 - k * 0.4);
  ctx.beginPath(); ctx.arc(x, y, lerp(6, 40, ease.outCubic(k)) * U, 0, TAU); ctx.stroke();
  const p = pulse(t, at, 0.14, 0.004);
  if (p > 0.01) {
    ctx.fillStyle = rgba('#60A5FA', 0.22 * Math.min(1, p));
    ctx.beginPath(); ctx.arc(x, y, 22 * U, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
