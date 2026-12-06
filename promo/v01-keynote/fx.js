// fx.js — 借鉴 video-shotcraft 镜头配方（Apache-2.0）的白场化再实现：
// 逐字标题（type/letterspace 系）、字距收敛眉标、速度线（SpeedBlur 思路的屏幕层表达）、
// 四角取景括号与扫描带（scan-bracket-sweep）、落版品牌逐字 + 下划线（marker-underline 系）。
import { seg, lerp, clamp, ease, glide, spring, hash, rgba, TAU } from './motion.js';

const BLUE = '#2563EB', INK = '#111827';

/** 逐字标题：每字 spring 上升 + 淡入 + 微旋转（确定性 hash），可选字距。返回整行宽度。 */
export function charTitle(ctx, text, t, t0, o) {
  const { x, baseline, size, color = INK, spacing = 0, stagger = 0.024, riseK = 0.55 } = o;
  ctx.save();
  ctx.font = `600 ${size}px Inter, NotoSansSC, sans-serif`;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const chars = Array.from(text);
  const widths = chars.map(c => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = o.align === 'center' ? x - total / 2 : x;
  chars.forEach((c, i) => {
    const k = spring(t - (t0 + i * stagger), { freq: 2.6, damp: 0.72 });
    const a = clamp(k * 2.2);
    if (a > 0.003) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(cx + widths[i] / 2, baseline + (1 - k) * size * riseK);
      ctx.rotate((hash(i, 7) - 0.5) * 0.05 * (1 - k));
      ctx.fillStyle = color;
      ctx.fillText(c, -widths[i] / 2, 0);
      ctx.restore();
    }
    cx += widths[i] + spacing;
  });
  ctx.restore();
  return total;
}

/** 眉标：字距从 10px 收敛到 3px + 淡入上浮。 */
export function eyebrow(ctx, text, t, t0, o) {
  const { x, y, size, color = BLUE } = o;
  const k = glide(seg(t, t0 + 0.04, t0 + 0.6));
  if (k <= 0.002) return;
  ctx.save();
  ctx.font = `600 ${size}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = k;
  ctx.letterSpacing = `${lerp(10, 3, k)}px`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + (1 - k) * 8);
  ctx.restore();
}

/** 速度线：whip 期间横掠的白蓝细线（屏幕层），alpha 随切点速度。 */
export function speedLines(ctx, W, H, t, whip, U) {
  const v = Math.min(1, Math.abs(whip.dx) / 70);
  if (v < 0.22) return;
  for (let i = 0; i < 8; i++) {
    const y = H * (0.1 + 0.8 * hash(i, 3));
    const len = (150 + 280 * hash(i, 5)) * U * (0.6 + 0.7 * v);
    const x0 = W * (0.08 + 0.84 * hash(i, 9)) - whip.dx * (1.5 + 0.9 * hash(i, 11));
    const a = 0.1 * v * (0.5 + 0.5 * hash(i, 13));
    const g = ctx.createLinearGradient(x0, y, x0 + len, y);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, rgba('#DBEAFE', a));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y, len, Math.max(1, 1.6 * U));
  }
}

/** 四角取景括号：从外侧收拢落位（安全工具的「锁定目标」意象）。 */
export function brackets(ctx, rect, t, at, U, color = BLUE) {
  const k = spring(t - at, { freq: 2.8, damp: 0.78 });
  if (k <= 0.001) return;
  const o = (1 - k) * 26 * U, len = 30 * U;
  ctx.save();
  ctx.strokeStyle = rgba(color, 0.75 * Math.min(1, k * 1.8));
  ctx.lineWidth = Math.max(1.5, 2.2 * U);
  ctx.lineCap = 'round';
  const { x, y, w, h } = rect;
  for (const [cx, cy, sx, sy] of [
    [x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1],
    [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

/** 单次扫描带：自上而下扫过卡片，带渐变尾迹。 */
export function scanBand(ctx, rect, t, at, U) {
  const k = seg(t, at, at + 1.1);
  if (k <= 0 || k >= 1) return;
  const { x, y, w, h } = rect;
  const tail = 70 * U, by = y + ease.inOutSine(k) * h;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const g = ctx.createLinearGradient(0, by - tail, 0, by);
  g.addColorStop(0, 'rgba(96,165,250,0)');
  g.addColorStop(0.8, 'rgba(147,197,253,0.20)');
  g.addColorStop(1, 'rgba(219,234,254,0.35)');
  ctx.fillStyle = g; ctx.fillRect(x, by - tail, w, tail);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(x, by - Math.max(1, 1.2 * U), w, Math.max(1, 1.2 * U));
  ctx.restore();
}

/** 落版品牌：逐字弹升 + 字距 14→4 收敛 + 蓝色下划线扫出。 */
export function brandChars(ctx, text, t, t0, o) {
  const { cx, baseline, size, U, color = INK } = o;
  const g = glide(seg(t, t0, t0 + 0.8));
  const spacing = lerp(14, 4, g) * U;
  ctx.save();
  ctx.font = `600 ${size}px NotoSansSC, Inter, sans-serif`;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const chars = Array.from(text);
  const widths = chars.map(c => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let x = cx - total / 2;
  chars.forEach((c, i) => {
    const k = spring(t - (t0 + i * 0.06), { freq: 2.2, damp: 0.8 });
    if (k > 0.002) {
      ctx.save();
      ctx.globalAlpha = clamp(k * 2);
      ctx.fillStyle = color;
      ctx.fillText(c, x, baseline + (1 - k) * size * 0.4);
      ctx.restore();
    }
    x += widths[i] + spacing;
  });
  const uk = seg(t, t0 + 0.75, t0 + 1.15);
  if (uk > 0) {
    const lg = ctx.createLinearGradient(cx - total / 2, 0, cx + total / 2, 0);
    lg.addColorStop(0, rgba(BLUE, 0.1));
    lg.addColorStop(0.25, rgba(BLUE, 0.85));
    lg.addColorStop(1, rgba(BLUE, 0.25));
    ctx.fillStyle = lg;
    ctx.fillRect(cx - total / 2, baseline + 22 * U, total * ease.outCubic(uk), Math.max(2, 2.5 * U));
  }
  ctx.restore();
  return total;
}

/** 节拍脉冲：在给定时刻列表上一记短促的缩放脉冲（用于柱体/芯片）。 */
export function beatPulse(t, times, decay = 0.14) {
  let v = 0;
  for (const h of times) { const d = t - h; if (d >= -0.01 && d < decay * 4) v += d < 0 ? 1 + d / 0.01 : Math.exp(-d / decay); }
  return v;
}
