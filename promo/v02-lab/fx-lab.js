// fx-lab.js — v02「实验记录层」原语：网格纸、贴纸、金色马克笔（圈/箭头/下划线）、砸章、
// 结论卡、计分牌、铃波、扫码光束、飞线光点、故障条与设备剪影。全部由 t 决定，无状态。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';

export const GOLD = '#C9A45C';
export const GOLD_LIGHT = '#E8C97A';
export const INK = '#111827';
const wob = (i, seed, amp = 2.4, U = 1) => (hash(i, seed) - 0.5) * 2 * amp * U;

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

/** 8px 网格纸（放大为 48px 视觉网格）：细线 + 每 5 格一条稍重线。 */
export function paperGrid(ctx, W, H, alpha = 0.05) {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(17,24,39,${alpha})`;
  for (let x = 24; x <= W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 24; y <= H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = `rgba(17,24,39,${alpha * 1.7})`;
  for (let x = 24; x <= W; x += 240) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 24; y <= H; y += 240) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.restore();
}

/** 贴纸：白底金描边、±3° 倾斜、pop-in 弹入。k = spring 进度。 */
export function sticker(ctx, o) {
  const { text, x, y, k, U = 1, size = 30, rot = -0.03 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.font = `600 ${size * U}px Inter, NotoSansSC, sans-serif`;
  const w = ctx.measureText(text).width + 40 * U, h = size * 1.9 * U;
  ctx.translate(x, y);
  const s = 0.62 + 0.38 * k;
  ctx.rotate(rot * (0.4 + 0.6 * Math.min(1, k)));
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, k * 1.7);
  ctx.shadowColor = 'rgba(15,23,42,0.18)'; ctx.shadowBlur = 20 * U; ctx.shadowOffsetY = 8 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 14 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba(GOLD, 0.95); ctx.lineWidth = 2.2 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 14 * U); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
  rrP(ctx, -w / 2 + 4 * U, -h / 2 + 4 * U, w - 8 * U, h - 8 * U, 10 * U); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.05 * U);
  ctx.restore();
}

/** 手绘马克笔圈：两遍抖动描边，k 控制画出的弧度（0→1）。 */
export function markerCircle(ctx, o) {
  const { x, y, w, h, k, U = 1, seed = 7 } = o;
  if (k <= 0.002) return;
  const n = 30, pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU - 0.6;
    const rx = (w / 2 + 9 * U) * (1 + 0.03 * Math.sin(3 * a + seed));
    const ry = (h / 2 + 8 * U) * (1 + 0.04 * Math.sin(2 * a + seed * 2));
    pts.push([x + Math.cos(a) * rx + wob(i, seed, 2.1, U), y + Math.sin(a) * ry + wob(i, seed + 3, 2.1, U)]);
  }
  const count = Math.ceil(n * clamp(k));
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [pass, alpha, width] of [[0, 0.82, 3.2], [1, 0.3, 6]]) {
    ctx.strokeStyle = rgba(pass === 0 ? GOLD : GOLD_LIGHT, alpha);
    ctx.lineWidth = width * U;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const p = pts[Math.min(i, n)], dx = wob(i, seed + 11 + pass * 5, 2.6, U), dy = wob(i, seed + 19 + pass * 5, 2.6, U);
      i ? ctx.lineTo(p[0] + dx, p[1] + dy) : ctx.moveTo(p[0] + dx, p[1] + dy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 马克笔下划线：两遍细抖动横线，k 控制画出比例。 */
export function markerUnderline(ctx, o) {
  const { x, y, w, k, U = 1, seed = 5 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.lineCap = 'round';
  const ww = w * clamp(k);
  for (const [pass, alpha, width, yo] of [[0, 0.85, 3, 0], [1, 0.28, 5.5, 3]]) {
    ctx.strokeStyle = rgba(pass === 0 ? GOLD : GOLD_LIGHT, alpha);
    ctx.lineWidth = width * U;
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const px = x + (i / 12) * ww, py = y + yo * U + Math.sin(i * 0.9 + seed) * 2.2 * U;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 手绘箭头：二次曲线 + 箭头头部，k 控制画出比例。 */
export function markerArrow(ctx, o) {
  const { x1, y1, x2, y2, k, U = 1, bend = 0.25, seed = 9 } = o;
  if (k <= 0.002) return;
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
  const pt = u => [lerp(lerp(x1, mx, u), lerp(mx, x2, u), u), lerp(lerp(y1, my, u), lerp(my, y2, u), u)];
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(GOLD, 0.85); ctx.lineWidth = 3 * U;
  ctx.beginPath();
  const steps = 18, last = Math.max(1, Math.round(steps * clamp(k)));
  for (let i = 0; i <= last; i++) {
    const [px, py] = pt(i / steps), jx = wob(i, seed, 1.6, U), jy = wob(i, seed + 4, 1.6, U);
    i ? ctx.lineTo(px + jx, py + jy) : ctx.moveTo(px + jx, py + jy);
  }
  ctx.stroke();
  if (k > 0.82) {
    const [px, py] = pt(1), [qx, qy] = pt(0.9), ang = Math.atan2(py - qy, px - qx), a = 15 * U;
    ctx.fillStyle = rgba(GOLD, 0.9);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.cos(ang - 0.42) * a, py - Math.sin(ang - 0.42) * a);
    ctx.lineTo(px - Math.cos(ang + 0.42) * a, py - Math.sin(ang + 0.42) * a);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** 砸章：双线边框 + 主字/副字，spring 落定微抖。 */
export function chapterStamp(ctx, o) {
  const { x, y, k, U = 1, main, sub, rot = -0.045, big = false } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const s = 1.55 - 0.55 * k;
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.font = `600 ${(big ? 66 : 38) * U}px Inter, NotoSansSC, sans-serif`;
  const mw = ctx.measureText(main).width;
  const sw = sub ? (ctx.measureText(sub).width + sub.length * 6 * U) : 0;
  const w = Math.max(mw, sw) + 64 * U, h = (big ? 168 : 118) * U;
  ctx.strokeStyle = rgba(GOLD, 0.92); ctx.lineWidth = 4.5 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 16 * U); ctx.stroke();
  ctx.lineWidth = 1.6 * U;
  rrP(ctx, -w / 2 + 8 * U, -h / 2 + 8 * U, w - 16 * U, h - 16 * U, 10 * U); ctx.stroke();
  ctx.fillStyle = rgba(GOLD, 0.96); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(main, 0, sub ? -12 * U : 2 * U);
  if (sub) {
    ctx.font = `600 ${(big ? 24 : 19) * U}px Inter, NotoSansSC, sans-serif`;
    ctx.letterSpacing = `${6 * U}px`;
    ctx.fillStyle = rgba(GOLD, 0.85);
    ctx.fillText(sub, 3 * U, 38 * U);
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
}

/** 结论卡：白底圆角 + 金色左条 + 对勾圆徽 + 墨色文字，上滑落定。 */
export function conclCard(ctx, o) {
  const { x, y, k, U = 1, text } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.font = `600 ${27 * U}px Inter, NotoSansSC, sans-serif`;
  const tw = ctx.measureText(text).width;
  const w = tw + 118 * U, h = 64 * U;
  ctx.translate(x, y + (1 - k) * 22 * U);
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 18 * U; ctx.shadowOffsetY = 7 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 14 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.08)'; ctx.lineWidth = 1; rrP(ctx, -w / 2, -h / 2, w, h, 14 * U); ctx.stroke();
  ctx.fillStyle = rgba(GOLD, 0.9);
  rrP(ctx, -w / 2 + 5 * U, -h / 2 + 12 * U, 4 * U, h - 24 * U, 2 * U); ctx.fill();
  // 金色对勾圆徽
  const cx = -w / 2 + 42 * U;
  ctx.fillStyle = rgba(GOLD, 0.16);
  ctx.beginPath(); ctx.arc(cx, 0, 17 * U, 0, TAU); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.2 * U; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 7 * U, 0.5 * U); ctx.lineTo(cx - 1 * U, 7 * U); ctx.lineTo(cx + 8 * U, -6 * U); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx + 30 * U, 1 * U);
  ctx.restore();
}

/** 进度计分牌：白底药丸 + 「label N / 7」+ 十位进度点。kick 用于得分脉冲。 */
export function counterBoard(ctx, o) {
  const { done, total, x, y, U = 1, appear = 1, kick = 0, label = '实验进度' } = o;
  if (appear <= 0.002) return;
  ctx.save();
  ctx.translate(x, y);
  const s = 0.85 + 0.15 * appear + 0.06 * Math.min(1.4, kick);
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, appear * 1.4);
  const w = 250 * U, h = 58 * U;
  ctx.shadowColor = 'rgba(15,23,42,0.14)'; ctx.shadowBlur = 16 * U; ctx.shadowOffsetY = 6 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 29 * U); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba(GOLD, 0.55); ctx.lineWidth = 1.6 * U; rrP(ctx, -w / 2, -h / 2, w, h, 29 * U); ctx.stroke();
  ctx.font = `600 ${22 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillStyle = 'rgba(107,114,128,1)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, -w / 2 + 22 * U, 2 * U);
  ctx.font = `600 ${26 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillStyle = INK;
  ctx.fillText(`${done} / ${total}`, -w / 2 + 116 * U, 2 * U);
  for (let i = 0; i < total; i++) {
    const px = -w / 2 + 172 * U + i * 10 * U;
    ctx.fillStyle = i < done ? rgba(GOLD, 0.95) : 'rgba(17,24,39,0.12)';
    ctx.beginPath(); ctx.arc(px, 0, 3.2 * U, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** 铃波：金色双圈扩散。 */
export function bellRipple(ctx, o) {
  const { x, y, t, at, U = 1 } = o;
  for (const [i, delay] of [[0, 0], [1, 0.16]]) {
    const k = seg(t, at + delay, at + delay + 0.9);
    if (k <= 0 || k >= 1) continue;
    ctx.save();
    ctx.strokeStyle = rgba(i ? GOLD_LIGHT : GOLD, 0.5 * (1 - k));
    ctx.lineWidth = 3 * U * (1 - k * 0.5);
    ctx.beginPath(); ctx.arc(x, y, lerp(26 * U, 240 * U, ease.outCubic(k)), 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

/** 金色扫描光束：在矩形内自上而下扫过（手机扫码意象）。 */
export function scanBeamGold(ctx, rect, t, at, U = 1) {
  const k = seg(t, at, at + 0.9);
  if (k <= 0 || k >= 1) return;
  const { x, y, w, h } = rect, by = y + ease.inOutSine(k) * h, tail = 46 * U;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const g = ctx.createLinearGradient(0, by - tail, 0, by);
  g.addColorStop(0, rgba(GOLD, 0));
  g.addColorStop(0.75, rgba(GOLD_LIGHT, 0.28));
  g.addColorStop(1, rgba(GOLD_LIGHT, 0.6));
  ctx.fillStyle = g; ctx.fillRect(x, by - tail, w, tail);
  ctx.fillStyle = rgba('#FFF7E0', 0.8);
  ctx.fillRect(x, by - Math.max(1, 1.2 * U), w, Math.max(1, 1.2 * U));
  ctx.restore();
}

/** 飞线光点：A→B 二次贝塞尔的点流（手机→桌面意象），可选淡引导线。 */
export function flowDots(ctx, o) {
  const { from, to, t, at, U = 1, dur = 2.6, dots = 6, bend = -0.22, seed = 3, guide = false } = o;
  if (t < at) return;
  const mx = (from[0] + to[0]) / 2 + (to[1] - from[1]) * bend;
  const my = (from[1] + to[1]) / 2 - (to[0] - from[0]) * bend;
  const pt = u => [lerp(lerp(from[0], mx, u), lerp(mx, to[0], u), u), lerp(lerp(from[1], my, u), lerp(my, to[1], u), u)];
  ctx.save();
  if (guide) {
    ctx.strokeStyle = rgba(GOLD, 0.18); ctx.lineWidth = 1.6 * U;
    ctx.setLineDash([5 * U, 9 * U]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const [px, py] = pt(i / 24); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (let i = 0; i < dots; i++) {
    const phase = ((t - at) / dur + i / dots) % 1;
    const [px, py] = pt(phase);
    const a = Math.sin(Math.PI * phase) * 0.9;
    ctx.fillStyle = rgba(i % 2 ? GOLD : '#3B82F6', a);
    ctx.beginPath(); ctx.arc(px + wob(i, seed, 1.5, U), py + wob(i, seed + 2, 1.5, U), (3.4 + 1.6 * Math.sin(phase * 9 + i)) * U, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** 故障闪断条：短暂横向错位条（痛点的「工具切换」意象）。 */
export function glitchBars(ctx, W, H, t, at, U = 1) {
  const p = pulse(t, at, 0.16, 0.001);
  if (p < 0.05) return;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const y = H * (0.18 + 0.62 * hash(i, 21));
    const hh = (10 + 26 * hash(i, 33)) * U;
    const off = (hash(i, 45) - 0.5) * 70 * U * Math.min(1, p);
    ctx.fillStyle = i % 2 ? rgba('#2563EB', 0.07 * p) : 'rgba(17,24,39,0.06)';
    ctx.fillRect(off, y, W, hh);
  }
  ctx.restore();
}

/** 手绘大问号：双层错位金色笔画。 */
export function handQuestion(ctx, o) {
  const { x, y, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06 + 0.03 * Math.sin(k * 6));
  const s = 0.7 + 0.3 * spring(k, { freq: 2.2, damp: 0.6 });
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.font = `600 ${260 * U}px NotoSansSC, Inter, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(GOLD_LIGHT, 0.3);
  ctx.fillText('？', 5 * U, 6 * U);
  ctx.fillStyle = rgba(GOLD, 0.9);
  ctx.fillText('？', 0, 0);
  ctx.restore();
}
