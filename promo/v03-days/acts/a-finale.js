// acts/a-finale.js — A9 交付：报告导出 → 3×3 工作台 → 白场落版 + 八图标。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { drawWorkbench, drawModuleIcon } from '../module-card.js';
import { MODULES } from '../timeline.js';
import { brandChars } from '../fx.js';
import { paperGrid, sticker, markerUnderline, GOLD } from '../fx-lab.js';
import { rightStage } from './stage.js';

const CX = 1250;

function reportCard(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 330.6, { freq: 2.5, damp: 0.74 });
  const box = winFrame(ctx, { x: CX - 340, y: 390, w: 680, h: 340, title: COPY.acts.finale.report, U, k, accent: DARK.blue });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  // 文档图标
  ctx.strokeStyle = DARK.blue2; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(box.x + box.w / 2 - 40, box.y + 40, 80, 100, 8); ctx.stroke();
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(box.x + box.w / 2 - 24, box.y + 66 + i * 22); ctx.lineTo(box.x + box.w / 2 + 24, box.y + 66 + i * 22); ctx.stroke(); }
  // chips
  COPY.acts.finale.tags.forEach((tag, i) => {
    const ck = spring(t - (331.4 + i * 0.2), { freq: 2.8, damp: 0.66 });
    if (ck <= 0.002) return;
    ctx.save(); ctx.globalAlpha = Math.min(1, ck * 1.5);
    ctx.font = `600 ${16 * U}px Inter, sans-serif`;
    const bw = ctx.measureText(tag).width + 44 * U;
    const bx = box.x + box.w / 2 - (COPY.acts.finale.tags.length * (bw + 14 * U) - 14 * U) / 2 + i * (bw + 14 * U);
    ctx.fillStyle = 'rgba(59,130,246,0.16)';
    ctx.beginPath(); ctx.roundRect(bx, box.y + box.h - 96, bw, 42, 21); ctx.fill();
    ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tag, bx + bw / 2, box.y + box.h - 74);
    ctx.restore();
  });
  ctx.restore();
}

export function finaleAct(ctx, o) {
  const { t, U, imgs, audit, W, H } = o;
  if (t >= 344.4) { drawEndcard(ctx, o); return; }
  if (t >= 336.6) {
    drawWorkbench(ctx, { cx: 960, cy: 540, t, t0: 337.0, U });
    return;
  }
  rightStage(ctx, o, () => reportCard(ctx, o));
  void W; void H; void imgs; void audit;
}

/** 白场落版：logo + 叮咚 + 副标 + 八图标一行 + 金贴纸。 */
export function drawEndcard(ctx, o) {
  const { t, U, imgs, audit, W, H } = o;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, '#F8FAFC'); g.addColorStop(1, '#EDF1F6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  paperGrid(ctx, W, H, 0.05);
  const enter = spring(t - 344.6, { freq: 1.8, damp: 0.95 });
  const size = 190 * U, cx = 960, cy = 300 + (1 - enter) * 24;
  ctx.globalAlpha = Math.min(1, enter);
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 44 * U; ctx.shadowOffsetY = 22 * U;
  ctx.drawImage(imgs.logo, cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
  if (audit) audit.push({ x: cx - size / 2, y: cy - size / 2, w: size, h: size });
  brandChars(ctx, COPY.endcard.brand, t, 344.9, { cx, baseline: 512 * U, size: 96 * U, U });
  const uk = seg(t, 345.5, 346.0);
  if (uk > 0) markerUnderline(ctx, { x: cx - 140 * U, y: 542 * U, w: 280 * U, k: uk, U, seed: 12 });
  const kb = glide(seg(t, 345.2, 345.8));
  ctx.globalAlpha = kb;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${30 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.fillText(COPY.endcard.sub, cx, 592 * U + (1 - kb) * 10);
  ctx.font = `400 ${20 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#6B7280';
  ctx.letterSpacing = '2px';
  ctx.fillText(COPY.endcard.meta, cx, 636 * U + (1 - kb) * 12);
  ctx.letterSpacing = '0px';
  // 八图标一行
  const rowAt = 349.0;
  const SHORT = { plugin: 'WS / Mock / 会话' };
  MODULES.forEach((mod, i) => {
    const k = spring(t - (rowAt + i * 0.05), { freq: 2.6, damp: 0.7 });
    if (k <= 0.002) return;
    const gx = 960 + (i - 3.5) * 158 * U;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.translate(0, (1 - k) * 10 * U);
    drawModuleIcon(ctx, mod.icon, gx, 712 * U, 44 * U, GOLD);
    ctx.fillStyle = '#6B7280'; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(SHORT[mod.id] || mod.name, gx, 754 * U);
    ctx.restore();
  });
  ctx.globalAlpha = glide(seg(t, 349.4, 350.0));
  ctx.font = `400 ${22 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.textAlign = 'center';
  ctx.fillText(COPY.endcard.line1, cx, 800 * U);
  sticker(ctx, { text: COPY.endcard.sticker, x: 1480, y: 540, k: spring(t - 346.2, { freq: 2.8, damp: 0.6 }), U, size: 26, rot: 0.035 });
  ctx.restore();
  void pulse; void rgba; void TAU; void lerp;
}
