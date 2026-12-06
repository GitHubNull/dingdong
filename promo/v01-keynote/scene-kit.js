// scene-kit.js — 背景、玻璃卡片、高亮环、玻璃面板与关键词芯片。焦点放大/光标/编辑带由 interactions.js 承载。
import { CUES } from './timeline.js';
import { seg, lerp, ease, pulse, noise1, rng, rgba, TAU } from './motion.js';
import { worldToScreen, cardCameraAt } from './scene-motion.js';
import { focusAt, drawPointer, drawBand, drawMarkers } from './interactions.js';

export const FONT = (w, s) => `${w} ${s}px Inter, NotoSansSC, sans-serif`;
export const COLORS = { blue: '#2563EB', ink: '#111827', body: '#374151', mute: '#6B7280' };
const SWEEPS = [0.8, 5.0, 12.8, 18.2, 29.0, 39.2, 42.5];
const ringTime = id => (CUES.find(c => c.ring === id) || {}).t ?? 0;

let frostCv = null;
export function frostTexture(ctx) {
  if (!frostCv) { frostCv = document.createElement('canvas'); frostCv.width = 480; frostCv.height = 270; }
  const f = frostCv.getContext('2d');
  f.setTransform(1, 0, 0, 1, 0, 0);
  f.clearRect(0, 0, 480, 270);
  f.filter = 'blur(2.5px)';
  f.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, 0, 0, 480, 270);
  f.filter = 'none';
  return frostCv;
}

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

export function background(ctx, W, H, t, whip) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.55, '#F8FAFC'); g.addColorStop(1, '#EDF1F6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const b of [{ seed: 3, bx: 0.2, by: 0.3, col: '#DBEAFE', a: 0.5 }, { seed: 9, bx: 0.82, by: 0.72, col: '#E8F3FF', a: 0.6 }]) {
    const cx = W * (b.bx + 0.07 * (noise1(t * 0.05 + b.seed, b.seed) - 0.5)) + whip.dx * 0.5;
    const cy = H * (b.by + 0.06 * (noise1(t * 0.04 + b.seed + 9, b.seed) - 0.5));
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.46);
    rg.addColorStop(0, rgba(b.col, b.a)); rg.addColorStop(1, rgba(b.col, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  const R = rng(7);
  for (let i = 0; i < 42; i++) {
    const x0 = R() * W, y0 = R() * H, s = 1 + 1.6 * R(), a = 0.1 + 0.12 * R(), ph = R() * TAU;
    const y = (((y0 - 9 * t + 14 * noise1(t * 0.3 + i, i)) % H) + H) % H;
    ctx.fillStyle = rgba('#93C5FD', a);
    ctx.beginPath(); ctx.arc(x0 + 10 * Math.sin(t * 0.22 + ph) + whip.dx * 0.8, y, s, 0, TAU); ctx.fill();
  }
  for (const st of SWEEPS) {
    const k = seg(t, st, st + 1.2);
    if (k <= 0 || k >= 1) continue;
    const x = lerp(-W * 0.35, W * 1.35, ease.inOutSine(k));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sg = ctx.createLinearGradient(x - W * 0.16, 0, x + W * 0.16, H * 0.4);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(226,240,255,0.55)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function drawRings(ctx, rings, crop, ix, iy, iw, ih, t, U) {
  const kx = iw / crop[2], ky = ih / crop[3];
  for (const [key, rect] of Object.entries(rings)) {
    const ct = ringTime(key);
    if (t < ct) continue;
    const p = pulse(t, ct, 0.5, 0.012);
    const x = ix + (rect[0] - crop[0]) * kx, y = iy + (rect[1] - crop[1]) * ky;
    const w = rect[2] * kx, h = rect[3] * ky;
    if (x + w < ix + 4 || y + h < iy + 4 || x > ix + iw - 4 || y > iy + ih - 4) continue;
    ctx.save();
    ctx.strokeStyle = rgba(COLORS.blue, 0.32 + 0.55 * Math.min(1, p));
    ctx.lineWidth = Math.max(1.5, 3 * U);
    ctx.shadowColor = 'rgba(37,99,235,0.55)';
    ctx.shadowBlur = 14 * U * Math.min(1, p + 0.35);
    rr(ctx, x - 3 * U, y - 3 * U, w + 6 * U, h + 6 * U, 8 * U);
    ctx.stroke();
    ctx.restore();
  }
}

export function shotCard(ctx, o) {
  const { img, crop, cx, cy, w, t, cam, W, H, frost, audit, U, id } = o;
  const ch = (w * crop[3]) / crop[2];
  const x = cx - w / 2, y = cy - ch / 2, r = 26 * U;
  const s0 = worldToScreen({ x, y }, cam, W, H), s1 = worldToScreen({ x: x + w, y: y + ch }, cam, W, H);
  // 高速段的玻璃残影（SpeedBlur 思路的简化：沿相机速度反向的两层柔白剪影）
  const prev = worldToScreen({ x, y }, cardCameraAt(t - 1 / 60, W, H), W, H);
  const vx = s0.x - prev.x, vy = s0.y - prev.y;
  if (Math.abs(vx) > 10 || Math.abs(vy) > 10) {
    for (const [df, a] of [[0.5, 0.05], [1, 0.028]]) {
      ctx.fillStyle = rgba('#DBEAFE', a);
      rr(ctx, x - vx * df, y - vy * df, w, ch, r);
      ctx.fill();
    }
  }
  const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.72);
  aura.addColorStop(0, 'rgba(219,234,254,0.5)'); aura.addColorStop(1, 'rgba(219,234,254,0)');
  ctx.fillStyle = aura; ctx.fillRect(cx - w, cy - w, w * 2, w * 2);
  ctx.save();
  rr(ctx, x, y, w, ch, r);
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 36 * U; ctx.shadowOffsetY = 22 * U;
  ctx.fillStyle = 'rgba(255,255,255,0.74)'; ctx.fill();
  ctx.restore();
  ctx.save();
  rr(ctx, x, y, w, ch, r); ctx.clip();
  ctx.drawImage(frost, s0.x / 4, s0.y / 4, (s1.x - s0.x) / 4, (s1.y - s0.y) / 4, x, y, w, ch);
  const pad = (o.pad ?? 13) * U;
  const ix = x + pad, iy = y + pad, iw = w - pad * 2, ih = ch - pad * 2, ir = 14 * U;
  const kx = iw / crop[2], ky = ih / crop[3];
  const map = (sx, sy) => [ix + (sx - crop[0]) * kx, iy + (sy - crop[1]) * ky];
  ctx.save();
  rr(ctx, ix, iy, iw, ih, ir); ctx.clip();
  const focus = id ? focusAt(id, t) : null;
  ctx.save();
  if (focus && focus.m > 1.001) {
    const [fx, fy] = map(focus.at[0], focus.at[1]);
    ctx.translate(fx, fy); ctx.scale(focus.m, focus.m); ctx.translate(-fx, -fy);
  }
  ctx.drawImage(img, crop[0], crop[1], crop[2], crop[3], ix, iy, iw, ih);
  if (o.rings) drawRings(ctx, o.rings, crop, ix, iy, iw, ih, t, U);
  if (id) drawMarkers(ctx, id, t, map, U);
  ctx.restore();
  const fh = ih * 0.14;
  const fg = ctx.createLinearGradient(0, iy, 0, iy + fh);
  fg.addColorStop(0, 'rgba(255,255,255,0.8)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fg; ctx.fillRect(ix, iy, iw, fh);
  if (id) drawBand(ctx, id, t, map, kx, U);
  ctx.restore();
  ctx.strokeStyle = 'rgba(15,23,42,0.10)'; ctx.lineWidth = Math.max(1, 1.2 * U);
  rr(ctx, ix, iy, iw, ih, ir); ctx.stroke();
  const sh = ctx.createLinearGradient(x, y, x + w, y + ch);
  sh.addColorStop(0, 'rgba(255,255,255,0.32)');
  sh.addColorStop(0.45, 'rgba(255,255,255,0.05)');
  sh.addColorStop(1, 'rgba(255,255,255,0.14)');
  ctx.fillStyle = sh; rr(ctx, x, y, w, ch, r); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, 1.3 * U);
  rr(ctx, x, y, w, ch, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.07)'; ctx.lineWidth = 1;
  rr(ctx, x - 0.5, y - 0.5, w + 1, ch + 1, r + 0.5); ctx.stroke();
  if (id) drawPointer(ctx, id, t, map, U);
  if (audit) audit.push({ x: s0.x, y: s0.y, w: s1.x - s0.x, h: s1.y - s0.y });
}

export function glassPanel(ctx, cx, cy, w, h, U, frost, cam, W, H) {
  const x = cx - w / 2, y = cy - h / 2, r = 26 * U;
  const s0 = worldToScreen({ x, y }, cam, W, H), s1 = worldToScreen({ x: x + w, y: y + h }, cam, W, H);
  const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.7);
  aura.addColorStop(0, 'rgba(219,234,254,0.5)'); aura.addColorStop(1, 'rgba(219,234,254,0)');
  ctx.fillStyle = aura; ctx.fillRect(cx - w, cy - w, w * 2, w * 2);
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.shadowColor = 'rgba(15,23,42,0.15)'; ctx.shadowBlur = 36 * U; ctx.shadowOffsetY = 20 * U;
  ctx.fillStyle = 'rgba(255,255,255,0.74)'; ctx.fill();
  ctx.restore();
  ctx.save();
  rr(ctx, x, y, w, h, r); ctx.clip();
  ctx.drawImage(frost, s0.x / 4, s0.y / 4, (s1.x - s0.x) / 4, (s1.y - s0.y) / 4, x, y, w, h);
  const sh = ctx.createLinearGradient(x, y, x + w, y + h);
  sh.addColorStop(0, 'rgba(255,255,255,0.4)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  sh.addColorStop(1, 'rgba(255,255,255,0.2)');
  ctx.fillStyle = sh; ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, 1.3 * U);
  rr(ctx, x, y, w, h, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.07)'; ctx.lineWidth = 1;
  rr(ctx, x - 0.5, y - 0.5, w + 1, h + 1, r + 0.5); ctx.stroke();
  return { x, y, w, h };
}

export function chip(ctx, cx, cy, w, h, label, alpha, U, frost, cam, W, H) {
  if (alpha <= 0.002) return;
  const x = cx - w / 2, y = cy - h / 2, r = 30 * U;
  const s0 = worldToScreen({ x, y }, cam, W, H), s1 = worldToScreen({ x: x + w, y: y + h }, cam, W, H);
  ctx.save(); ctx.globalAlpha = alpha;
  rr(ctx, x, y, w, h, r);
  ctx.shadowColor = 'rgba(15,23,42,0.12)'; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 16 * U;
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  ctx.restore();
  ctx.save(); ctx.globalAlpha = alpha;
  rr(ctx, x, y, w, h, r); ctx.clip();
  ctx.drawImage(frost, s0.x / 4, s0.y / 4, (s1.x - s0.x) / 4, (s1.y - s0.y) / 4, x, y, w, h);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1, 1.3 * U);
  rr(ctx, x, y, w, h, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.07)'; ctx.lineWidth = 1;
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r); ctx.stroke();
  ctx.font = FONT(600, 42 * U); ctx.fillStyle = COLORS.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 3 * U);
  ctx.fillStyle = rgba('#3B82F6', 0.9);
  ctx.beginPath(); ctx.arc(x + 32 * U, y + 32 * U, 5.5 * U, 0, TAU); ctx.fill();
  ctx.restore();
}
