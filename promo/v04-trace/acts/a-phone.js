// acts/a-phone.js — 手机复现：扫码配对 → 手机打开预热页领券 → H5 请求落进桌面历史。
import { seg, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { drawHistoryList } from '../product-kit.js';
import { drawPhone, drawQrPopup } from '../phone-kit.js';
import { rightStage } from './stage.js';

function phoneImage(ctx, o) {
  const { cx, cy, w, img, U = 1 } = o;
  const h = w * 2.17, x = cx - w / 2, y = cy - h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.28)'; ctx.shadowBlur = 44 * U; ctx.shadowOffsetY = 24 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, w * 0.12); ctx.fillStyle = '#1A2029'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba('#C9A45C', 0.75); ctx.lineWidth = 2.2 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, w * 0.12); ctx.stroke();
  const ix = x + w * 0.028, iy = y + w * 0.028, iw = w - w * 0.056, ih = h - w * 0.056;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, w * 0.095); ctx.clip();
  ctx.drawImage(img, 0, 0, img.width, img.height, ix, iy, iw, ih);
  ctx.restore();
  ctx.fillStyle = '#05070B';
  ctx.beginPath(); ctx.arc(cx, iy + 12 * U, 4.2 * U, 0, TAU); ctx.fill();
  ctx.restore();
}

export function phoneAct(ctx, o) {
  const { t, U, imgs, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 312) {
      drawQrPopup(ctx, { cx: 980, cy: 560, w: 600, t: Math.min(t, 300), U });
      if (t >= 300) {
        drawPhone(ctx, { cx: 1620, cy: 610, w: 300, t: t - 203, U, cam, audit, W, H });
      }
      return;
    }
    drawQrPopup(ctx, { cx: 980, cy: 560, w: 600, t: 300, U });
    const img = t >= 324 ? imgs.phoneClaimed : imgs.phoneCoupon;
    phoneImage(ctx, { cx: 1620, cy: 610, w: 300, img, U });
    if (t >= 320 && t < 324) {
      const k = seg(t, 320.0, 320.7);
      if (k > 0 && k < 1) {
        ctx.strokeStyle = rgba('#C9A45C', 0.6 * (1 - k)); ctx.lineWidth = 2.6 * U;
        ctx.beginPath(); ctx.arc(1620, 830, 12 + 54 * k * U, 0, TAU); ctx.stroke();
      }
    }
    // 手机端请求落进桌面历史
    const hk = glide(seg(t, 328.0, 328.6));
    if (hk > 0.01) {
      ctx.save(); ctx.globalAlpha = hk;
      drawHistoryList(ctx, {
        x: 700, y: 772, w: 540, h: 196, t, U, title: '桌面 · HTTP 历史',
        rows: [
          { method: 'GET', path: '/api/coupon/status', status: '200' },
        ],
        newRows: [
          { method: 'POST', path: '/api/coupon/apply?code=…', at: 329.0 },
        ],
      });
      ctx.restore();
    }
    void COPY; void spring; void pulse; void DARK;
  });
}
