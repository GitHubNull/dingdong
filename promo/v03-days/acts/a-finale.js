// acts/a-finale.js — A9 交付：报告导出 → 便签特写收束 → 白场落版 + 八图标。
import { seg, lerp, spring, glide, ease, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame, drawSticky } from '../screenworld.js';
import { drawModuleIcon } from '../module-card.js';
import { MODULES, STICKY } from '../timeline.js';
import { brandChars } from '../fx.js';
import { paperGrid, sticker, markerUnderline, GOLD } from '../fx-lab.js';
import { rightStage } from './stage.js';

const CX = 1250;

function reportCard(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 457.5, { freq: 2.5, damp: 0.74 });
  const box = winFrame(ctx, { x: CX - 340, y: 390, w: 680, h: 340, title: COPY.acts.finale.report, U, k, accent: DARK.blue });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.strokeStyle = DARK.blue2; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(box.x + box.w / 2 - 40, box.y + 40, 80, 100, 8); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(box.x + box.w / 2 - 24, box.y + 66 + i * 22); ctx.lineTo(box.x + box.w / 2 + 24, box.y + 66 + i * 22); ctx.stroke();
  }
  COPY.acts.finale.tags.forEach((tag, i) => {
    const ck = spring(t - (458.5 + i * 0.2), { freq: 2.8, damp: 0.66 });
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

function stickySolo(ctx, o) {
  const { t, U, W, H } = o;
  const inK = glide(seg(t, 465.9, 466.5));
  if (inK <= 0.002) return;
  const outK = 1 - glide(seg(t, 470.1, 470.9));
  // 暗底提前回落到桌面（留一点金色余温），避免接近纯黑
  const dim = outK > 0.002 ? 0.95 - 0.42 * glide(seg(t, 470.2, 470.9)) : 0.53;
  ctx.save();
  ctx.fillStyle = `rgba(5,7,10,${dim * inK})`;
  ctx.fillRect(0, 0, W, H);
  if (outK > 0.002) {
    ctx.globalAlpha = outK;
    ctx.translate(0, ease.inCubic(seg(t, 470.1, 470.9)) * 90);
    drawSticky(ctx, { x: 410, y: 250, w: 1100, t, U, alpha: 1 });
  } else {
    // 收进抽屉后：八行字留在暗处，再淡入白场（避免近纯黑，也是情绪落点）
    const k = seg(t, 470.9, 473.4);
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, (300 + 180 * k) * U);
    g.addColorStop(0, rgba(GOLD, 0.11));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const lk = glide(seg(t, 470.6, 471.1)) * (1 - glide(seg(t, 473.0, 473.42)));
    if (lk > 0.002) {
      ctx.save();
      ctx.globalAlpha = 0.92 * lk;
      ctx.font = `600 ${30 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const rise = ease.outCubic(seg(t, 470.9, 473.2)) * 26 * U;
      const bx = W / 2 - 300 * U, by = H / 2 - 160 * U - rise;
      STICKY.forEach((it, i) => {
        const ly = by + i * 46 * U;
        ctx.strokeStyle = rgba(GOLD, 0.75);
        ctx.lineWidth = 2 * U;
        ctx.beginPath(); ctx.arc(bx, ly, 9 * U, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba(GOLD, 0.9); ctx.lineWidth = 2.6 * U; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx - 4.5 * U, ly); ctx.lineTo(bx - 1 * U, ly + 4 * U); ctx.lineTo(bx + 5.5 * U, ly - 4.5 * U); ctx.stroke();
        ctx.fillStyle = rgba('#E8C97A', 0.92);
        ctx.fillText(it.text, bx + 24 * U, ly + 1 * U);
      });
      ctx.restore();
    }
  }
  ctx.restore();
}

export function finaleAct(ctx, o) {
  const { t, imgs } = o;
  if (t >= 474.0) { drawEndcard(ctx, o); return; }
  if (t >= 465.8) { stickySolo(ctx, o); return; }
  rightStage(ctx, o, () => reportCard(ctx, o));
  void imgs;
}

/** 白场落版：logo + 叮咚 + 副标 + 八图标一行 + 金贴纸。 */
export function drawEndcard(ctx, o) {
  const { t, U, imgs, audit, W, H } = o;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, '#F8FAFC'); g.addColorStop(1, '#EDF1F6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  paperGrid(ctx, W, H, 0.05);
  const enter = spring(t - 474.2, { freq: 1.8, damp: 0.95 });
  const size = 190 * U, cx = 960, cy = 300 + (1 - enter) * 24;
  ctx.globalAlpha = Math.min(1, enter);
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 44 * U; ctx.shadowOffsetY = 22 * U;
  ctx.drawImage(imgs.logo, cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
  if (audit) audit.push({ x: cx - size / 2, y: cy - size / 2, w: size, h: size });
  brandChars(ctx, COPY.endcard.brand, t, 474.6, { cx, baseline: 512 * U, size: 96 * U, U });
  const uk = seg(t, 475.2, 475.7);
  if (uk > 0) markerUnderline(ctx, { x: cx - 140 * U, y: 542 * U, w: 280 * U, k: uk, U, seed: 12 });
  const kb = glide(seg(t, 475.0, 475.6));
  ctx.globalAlpha = kb;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${30 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.fillText(COPY.endcard.sub, cx, 592 * U + (1 - kb) * 10);
  ctx.font = `400 ${20 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#6B7280';
  ctx.letterSpacing = '2px';
  ctx.fillText(COPY.endcard.meta, cx, 636 * U + (1 - kb) * 12);
  ctx.letterSpacing = '0px';
  const rowAt = 475.8;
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
  ctx.globalAlpha = glide(seg(t, 476.4, 477.0));
  ctx.font = `400 ${22 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.textAlign = 'center';
  ctx.fillText(COPY.endcard.line1, cx, 800 * U);
  ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = 'rgba(107,114,128,0.8)';
  ctx.fillText(COPY.disclaimer, cx, 1006 * U);
  sticker(ctx, { text: COPY.endcard.sticker, x: 1480, y: 540, k: spring(t - 474.8, { freq: 2.8, damp: 0.6 }), U, size: 26, rot: 0.035 });
  ctx.restore();
  void pulse; void rgba; void TAU; void lerp;
}
