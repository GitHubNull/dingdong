// acts/a-proof.js — 证明：12 路并发 12 次核销；修复后 1 次成功；阿泽问出「自己攒的」。
import { seg, spring, glide, rgba, TAU } from '../motion.js';
import { DARK } from '../screenworld.js';
import { productFrame } from '../product-kit.js';
import { EVIDENCE } from '../timeline.js';
import { WORK, rightStage } from './stage.js';

function chip(ctx, o) {
  const { t, U, text, at, color = '#C9A45C', y = 842 } = o;
  const k = spring(t - at, { freq: 2.8, damp: 0.66 });
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  const w = ctx.measureText(text).width + 54 * U;
  ctx.fillStyle = 'rgba(17,23,32,0.94)';
  ctx.beginPath(); ctx.roundRect(WORK.cx - w / 2, y, w, 44, 22 * U); ctx.fill();
  ctx.strokeStyle = rgba(color, 0.5); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(WORK.cx - w / 2, y, w, 44, 22 * U); ctx.stroke();
  ctx.fillStyle = rgba(color, 0.95);
  ctx.beginPath(); ctx.arc(WORK.cx - w / 2 + 20 * U, y + 22 * U, 4 * U, 0, TAU); ctx.fill();
  ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, WORK.cx - w / 2 + 32 * U, y + 23 * U);
  ctx.restore();
}

export function proofAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 356) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 并发测试', tabs: ['历史', '并发'], active: 1,
        img: imgs.hammer, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      chip(ctx, { t, U, text: `${EVIDENCE.burst} 路并发 · ${EVIDENCE.applied} 次成功`, at: 348.0 });
      return;
    }
    if (t < 370) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 领券日志', tabs: ['历史'], active: 0,
        img: imgs.logs, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      chip(ctx, { t, U, text: `同一券码 · ${EVIDENCE.applied} 条核销`, at: 360.0, color: '#E5484D' });
      return;
    }
    if (t < 386) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 修复验证', tabs: ['历史', '并发'], active: 1,
        img: imgs.hammerSafe, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      chip(ctx, { t, U, text: `修复后 · ${EVIDENCE.safeOk} 次成功 · ${EVIDENCE.safeRej} 次拒绝`, at: 374.0, color: '#3FBF8F' });
      return;
    }
    productFrame(ctx, {
      cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 修复验证', tabs: ['历史', '并发'], active: 1,
      img: imgs.hammerSafe, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
    });
  });
  void seg;
}
