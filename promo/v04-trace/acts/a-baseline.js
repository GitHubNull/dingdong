// acts/a-baseline.js — 基线：视频通话布置任务，正常下单与历史/WS 建立基线。
import { seg, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { productFrame } from '../product-kit.js';
import { WORK, rightStage } from './stage.js';

function browserCard(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 36.0, { freq: 2.4, damp: 0.82 });
  if (k <= 0.002) return;
  const w = 900, h = 560, x = WORK.cx - w / 2, y = 300;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 16 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.fillStyle = '#F7F8FA'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.stroke();
  // 浏览器顶点栏
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.clip();
  ctx.fillStyle = '#20262E'; ctx.fillRect(x, y, w, 46 * U);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(x + (22 + i * 18) * U, y + 23 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.roundRect(x + 92 * U, y + 10 * U, 620 * U, 28 * U, 14 * U); ctx.fill();
  ctx.fillStyle = '#A3ADBB'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('http://shop.yunshan.test/product/phones-aurora-x1', x + 108 * U, y + 25 * U);
  // 商品
  const px = x + 46 * U, py = y + 92 * U;
  ctx.fillStyle = 'rgba(96,165,250,0.12)';
  ctx.beginPath(); ctx.roundRect(px, py, 340 * U, 380 * U, 18 * U); ctx.fill();
  ctx.fillStyle = 'rgba(96,165,250,0.35)';
  ctx.beginPath(); ctx.roundRect(px + 86 * U, py + 60 * U, 168 * U, 260 * U, 24 * U); ctx.fill();
  ctx.fillStyle = '#60A5FA';
  ctx.beginPath(); ctx.roundRect(px + 98 * U, py + 72 * U, 144 * U, 236 * U, 20 * U); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.roundRect(px + 120 * U, py + 90 * U, 74 * U, 12 * U, 6 * U); ctx.fill();
  // 文案
  const tx = x + 430 * U, ty = y + 112 * U;
  ctx.fillStyle = '#0F172A'; ctx.font = `600 ${30 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(COPY.browser.product, tx, ty);
  ctx.fillStyle = '#64748B'; ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText('6.7 英寸 · 影像旗舰 · 现货', tx, ty + 32 * U);
  ctx.fillStyle = '#0F172A'; ctx.font = `700 ${34 * U}px Inter, sans-serif`;
  ctx.fillText(COPY.browser.price, tx, ty + 92 * U);
  const bk = spring(t - 47.0, { freq: 2.8, damp: 0.66 });
  const clicked = t > 48.0;
  ctx.fillStyle = clicked ? 'rgba(15,23,42,0.36)' : '#1F2937';
  ctx.beginPath(); ctx.roundRect(tx, ty + 130 * U, 220 * U, 52 * U, 10 * U); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `600 ${17 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(clicked ? '已加入购物车' : COPY.browser.buy, tx + 110 * U, ty + 157 * U);
  if (bk > 0.002) {
    const rx = tx + 110 * U, ry = ty + 156 * U;
    const rk = seg(t, 48.0, 48.6);
    if (rk > 0 && rk < 1) {
      ctx.strokeStyle = rgba('#2563EB', 0.5 * (1 - rk)); ctx.lineWidth = 2.4 * U;
      ctx.beginPath(); ctx.arc(rx, ry, 10 + 40 * rk * U, 0, TAU); ctx.stroke();
    }
    // 请求提示
    const ck = glide(seg(t, 48.6, 49.2));
    ctx.globalAlpha = ck;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0EA5E9'; ctx.font = `600 ${13 * U}px JetBrainsMono, monospace`;
    ctx.fillText('POST /api/orders  →  201', tx, ty + 230 * U);
  }
  ctx.restore();
}

export function baselineAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 36) {
      // 工程已打开
      const k = spring(t - 27.0, { freq: 2.6, damp: 0.8 });
      if (k <= 0.002) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.5) * (1 - glide(seg(t, 35.4, 36.0)));
      ctx.fillStyle = 'rgba(17,23,32,0.94)';
      ctx.beginPath(); ctx.roundRect(WORK.cx - 230, 470, 460, 54, 27); ctx.fill();
      ctx.strokeStyle = 'rgba(63,191,143,0.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(WORK.cx - 230, 470, 460, 54, 27); ctx.stroke();
      ctx.fillStyle = DARK.green;
      ctx.beginPath(); ctx.arc(WORK.cx - 200, 497, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = DARK.txt; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('本地工程 · 已打开 · 代理运行中', WORK.cx - 184, 498);
      ctx.restore();
      return;
    }
    if (t >= 36 && t < 55) { browserCard(ctx, o); return; }
    if (t >= 55 && t < 62.5) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
        img: imgs.history, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      return;
    }
    if (t >= 62.5 && t < 70.5) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · WebSocket', tabs: ['历史', 'WebSocket'], active: 1,
        img: imgs.ws, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      return;
    }
    productFrame(ctx, {
      cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
      img: imgs.history, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
    });
  });
  void pulse; void COPY; void winFrame;
}
