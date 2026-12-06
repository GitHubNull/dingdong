// acts/a-open-capture.js — A0 接单 / A1 抓包与历史 / A2 拦截。
import { seg, lerp, spring, glide, pulse, rgba } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { productFrame, burpDialog, burpIntercept } from '../product-kit.js';
import { drawBurpWindow, painTag } from '../burp-kit.js';
import { sticker, conclCard } from '../fx-lab.js';
import { rightStage } from './stage.js';

const CX = 1250, CY = 545;

function browserWindow(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 62.6, { freq: 2.6, damp: 0.74 });
  const box = winFrame(ctx, { x: CX - 520, y: 120, w: 1040, h: 360, title: COPY.browser.title, U, k, accent: DARK.green });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  // 地址栏
  ctx.fillStyle = 'rgba(231,235,241,0.05)';
  ctx.beginPath(); ctx.roundRect(box.x + 10, box.y + 6, box.w - 20, 34, 17); ctx.fill();
  ctx.fillStyle = DARK.sub; ctx.font = `400 ${14 * U}px Inter, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('https://staging.qiyuan.shop/login', box.x + 26, box.y + 23 * U);
  // 登录表单
  const fx = box.x + box.w / 2 - 170 * U, fy = box.y + 76 * U;
  ctx.fillStyle = DARK.txt; ctx.font = `600 ${18 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('启源电商 · 商户登录', box.x + box.w / 2, fy);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = 'rgba(231,235,241,0.06)';
    ctx.beginPath(); ctx.roundRect(fx, fy + 26 * U + i * 54 * U, 340 * U, 42 * U, 8 * U); ctx.fill();
  }
  ctx.fillStyle = rgba(DARK.blue, 0.85);
  ctx.beginPath(); ctx.roundRect(fx, fy + 140 * U, 340 * U, 44 * U, 8 * U); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(COPY.browser.login, box.x + box.w / 2, fy + 162 * U);
  if (t > 66.4 && t < 74.3) {
    const p = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(250,204,21,${0.5 + 0.4 * p})`;
    ctx.font = `600 ${15 * U}px Inter, sans-serif`; ctx.textAlign = 'left';
    ctx.fillText(`GET /login ${COPY.browser.debug}`, fx, fy + 218 * U);
  }
  ctx.restore();
}

export function openAct(ctx, o) {
  const { t, U } = o;
  rightStage(ctx, o, () => {
    if (t < 12.0) return;
    drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear: spring(t - 12.0, { freq: 2.4, damp: 0.8 }) });
  });
  void pulse;
}

export function captureAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 30.9) {
      drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear: spring(t - 25.0, { freq: 2.6, damp: 0.8 }) });
      return;
    }
    if (t < 33.0) {
      drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear: 1 });
      ctx.save(); ctx.fillStyle = 'rgba(5,7,10,0.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();
      burpDialog(ctx, { cx: CX, cy: CY - 40, k: spring(t - 30.95, { freq: 3.0, damp: 0.6 }), U });
      return;
    }
    const pk = spring(t - 33.0, { freq: 2.6, damp: 0.78 });
    productFrame(ctx, {
      cx: CX, cy: CY + 20, w: 1050, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
      img: imgs.capture, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: undefined,
    });
    // 本地工程 + 能力 chips
    const ck = glide(seg(t, 34.2, 34.8)) * pk;
    if (ck > 0.01) {
      ctx.save(); ctx.globalAlpha = ck;
      ctx.fillStyle = 'rgba(17,23,32,0.94)';
      ctx.beginPath(); ctx.roundRect(CX - 500, 118, 300, 46, 23); ctx.fill();
      ctx.strokeStyle = 'rgba(63,191,143,0.4)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(CX - 500, 118, 300, 46, 23); ctx.stroke();
      ctx.fillStyle = DARK.green;
      ctx.beginPath(); ctx.arc(CX - 478, 141, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = DARK.txt; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(COPY.acts.capture.localCard, CX - 462, 142);
      COPY.acts.capture.chips.forEach((label, i) => {
        const k2 = glide(seg(t, 34.6 + i * 0.15, 35.1 + i * 0.15));
        if (k2 <= 0) return;
        ctx.globalAlpha = k2 * ck;
        ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
        const bw = ctx.measureText(label).width + 34 * U, bx = CX - 180 + i * 150;
        ctx.fillStyle = 'rgba(59,130,246,0.14)';
        ctx.beginPath(); ctx.roundRect(bx, 118, bw, 46, 23); ctx.fill();
        ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.fillText(label, bx + bw / 2, 142);
      });
      ctx.restore();
    }
    conclCard(ctx, { x: 1300, y: 900, k: spring(t - 45.0, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.capture.concl });
  });
}

export function interceptAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 74.6) {
      browserWindow(ctx, o);
      const bk = spring(t - 64.0, { freq: 2.6, damp: 0.76 });
      if (bk > 0.002) burpIntercept(ctx, { x: CX - 520, y: 560, w: 1040, h: 380, t, k: bk, U });
      return;
    }
    productFrame(ctx, {
      cx: CX, cy: CY + 20, w: 1050, title: '叮咚 · 拦截', tabs: ['历史', '拦截'], active: 1,
      img: imgs.intercept, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: 'intercept',
    });
    sticker(ctx, { text: COPY.acts.intercept.sticker, x: 1490, y: 262, k: spring(t - 79.0, { freq: 2.8, damp: 0.6 }), U, size: 24, rot: 0.025 });
    sticker(ctx, { text: COPY.acts.intercept.callout, x: 1330, y: 926, k: spring(t - 80.2, { freq: 2.8, damp: 0.6 }), U, size: 24, rot: -0.02 });
    conclCard(ctx, { x: 1300, y: 852, k: spring(t - 82.0, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.intercept.concl });
  });
  // 忍点标签（推近前，覆盖右舞台顶层）
  painTag(ctx, {
    x: 1250, y: 150, text: `Burp：${COPY.acts.intercept.pain}`,
    k: spring(t - 72.0, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 74.2, 74.6), fade: glide(seg(t, 75.4, 76.0)), U,
  });
}
