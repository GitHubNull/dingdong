// module-card.js — 模块诞生卡（金卡）与八枚模块图标；Finale 的 3×3 工作台阵列。
import { seg, lerp, clamp, ease, glide, spring, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { MODULES } from './timeline.js';
import { GOLD, GOLD_LIGHT } from './fx-lab.js';

const INK = '#111827';

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

/** 几何图标（84×84 内绘制，线宽 3，金色）。 */
export function drawModuleIcon(ctx, key, cx, cy, s = 84, color = GOLD) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s / 84, s / 84);
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (key === 'history') {
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-30, -26 + i * 26); ctx.lineTo(-8, -26 + i * 26); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 2); ctx.lineTo(9, 8); ctx.stroke();
  } else if (key === 'pause') {
    rrP(ctx, -22, -26, 14, 52, 4); ctx.fill();
    rrP(ctx, 8, -26, 14, 52, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-32, 34); ctx.lineTo(32, 34); ctx.stroke();
  } else if (key === 'loop') {
    ctx.beginPath(); ctx.arc(0, 0, 24, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 24, Math.PI * 1.35, Math.PI * 0.65); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(-16, 2); ctx.lineTo(-6, -6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(24, 8); ctx.lineTo(16, -2); ctx.lineTo(6, 6); ctx.fill();
  } else if (key === 'section') {
    ctx.font = `600 52px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('§', 0, 2);
  } else if (key === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(26, -18); ctx.lineTo(24, 8);
    ctx.quadraticCurveTo(20, 26, 0, 34);
    ctx.quadraticCurveTo(-20, 26, -24, 8); ctx.lineTo(-26, -18); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-2, 8); ctx.lineTo(12, -8); ctx.stroke();
  } else if (key === 'bars') {
    for (const [x, hh] of [[-24, 26], [-8, 44], [8, 34], [24, 54]]) {
      rrP(ctx, x - 5, 30 - hh, 10, hh, 4); ctx.fill();
    }
  } else if (key === 'arrows') {
    ctx.beginPath(); ctx.moveTo(-30, -12); ctx.lineTo(26, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, -20); ctx.lineTo(28, -12); ctx.lineTo(18, -4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, 14); ctx.lineTo(-26, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, 6); ctx.lineTo(-28, 14); ctx.lineTo(-18, 22); ctx.fill();
  } else if (key === 'phone') {
    rrP(ctx, -18, -32, 36, 64, 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 24); ctx.lineTo(8, 24); ctx.stroke();
    rrP(ctx, -8, -26, 16, 5, 2.5); ctx.fill();
  }
  ctx.restore();
}

/** 模块诞生卡：白底金双线 + 图标砖 + 眉标 + 模块名 + 模块 N / 08。 */
export function drawModuleCard(ctx, o) {
  const { x, y, k, mod, U = 1, w = 340 * U, h = 208 * U } = o;
  if (k <= 0.002) return;
  ctx.save();
  const s = 1.5 - 0.5 * k;
  ctx.translate(x, y);
  ctx.rotate(-0.02);
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.30)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 16 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 16 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba(GOLD, 0.95); ctx.lineWidth = 3.2 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 16 * U); ctx.stroke();
  ctx.lineWidth = 1.2 * U;
  rrP(ctx, -w / 2 + 7 * U, -h / 2 + 7 * U, w - 14 * U, h - 14 * U, 11 * U); ctx.stroke();
  // 图标砖
  const ix = -w / 2 + 62 * U, iy = 0;
  rrP(ctx, ix - 38 * U, iy - 38 * U, 76 * U, 76 * U, 14 * U);
  ctx.fillStyle = rgba(GOLD, 0.10); ctx.fill();
  ctx.strokeStyle = rgba(GOLD, 0.4); ctx.lineWidth = 1.2 * U;
  rrP(ctx, ix - 38 * U, iy - 38 * U, 76 * U, 76 * U, 14 * U); ctx.stroke();
  drawModuleIcon(ctx, mod.icon, ix, iy, 56 * U, GOLD);
  // 文案
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${13 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = 'rgba(107,114,128,1)';
  ctx.fillText(COPY.moduleCard.eyebrow, -w / 2 + 118 * U, -h / 2 + 52 * U);
  let nameSize = 30 * U;
  ctx.font = `600 ${nameSize}px Inter, NotoSansSC, sans-serif`;
  const nameMax = w - 150 * U;
  while (ctx.measureText(mod.name).width > nameMax && nameSize > 16 * U) {
    nameSize -= 1.5 * U;
    ctx.font = `600 ${nameSize}px Inter, NotoSansSC, sans-serif`;
  }
  ctx.fillStyle = INK;
  ctx.fillText(mod.name, -w / 2 + 118 * U, -h / 2 + 96 * U);
  ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = 'rgba(107,114,128,1)';
  ctx.textAlign = 'right';
  ctx.fillText(`${COPY.moduleCard.count} ${String(mod.n).padStart(2, '0')} / 08`, w / 2 - 22 * U, h / 2 - 28 * U);
  ctx.restore();
}

/** Finale 3×3 工作台：8 个模块 + 「更多」。 */
export function drawWorkbench(ctx, o) {
  const { cx, cy, t, t0, U = 1 } = o;
  const cw = 300 * U, ch = 186 * U, gap = 22 * U;
  const cells = [...MODULES, { id: 'more', name: COPY.acts.finale.more, icon: 'grid', n: 0 }];
  cells.forEach((mod, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = cx + (col - 1) * (cw + gap), y = cy + (row - 1) * (ch + gap);
    const k = spring(t - (t0 + 0.06 * i), { freq: 2.4, damp: 0.72 });
    if (k <= 0.002) return;
    ctx.save();
    ctx.translate(x, y);
    const s = 0.6 + 0.4 * k;
    ctx.scale(s, s);
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.shadowColor = 'rgba(15,23,42,0.35)'; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 14 * U;
    rrP(ctx, -cw / 2, -ch / 2, cw, ch, 16 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = rgba(GOLD, 0.85); ctx.lineWidth = 2.4 * U;
    rrP(ctx, -cw / 2, -ch / 2, cw, ch, 16 * U); ctx.stroke();
    if (mod.id === 'more') {
      ctx.strokeStyle = rgba(GOLD, 0.8); ctx.lineWidth = 3 * U;
      for (let gx = 0; gx < 2; gx++) for (let gy = 0; gy < 2; gy++) {
        rrP(ctx, -18 * U + gx * 20 * U, -50 * U + gy * 20 * U, 14 * U, 14 * U, 3 * U); ctx.stroke();
      }
    } else {
      drawModuleIcon(ctx, mod.icon, 0, -30 * U, 62 * U, GOLD);
    }
    ctx.fillStyle = INK; ctx.font = `600 ${20 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(mod.name, 0, 46 * U);
    ctx.restore();
  });
}
