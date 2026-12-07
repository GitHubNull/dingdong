// acts/a-open-capture.js — A0 接单 / A1 抓包与历史 / A2 拦截（软广版：痛点在先，工具后到）。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { productFrame, burpDialog, burpIntercept } from '../product-kit.js';
import { drawBurpWindow } from '../burp-kit.js';
import { sticker, GOLD } from '../fx-lab.js';
import { rightStage } from './stage.js';

const CX = 1250, CY = 545;

function proxyChip(ctx, o) {
  const { cx, y, label, k, U } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.font = `600 ${14 * U}px Inter, sans-serif`;
  const bw = ctx.measureText(label).width + 46 * U;
  ctx.fillStyle = 'rgba(17,23,32,0.92)';
  ctx.beginPath(); ctx.roundRect(cx - bw / 2, y, bw, 40 * U, 20 * U); ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.12)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(cx - bw / 2, y, bw, 40 * U, 20 * U); ctx.stroke();
  ctx.fillStyle = DARK.blue2;
  ctx.beginPath(); ctx.arc(cx - bw / 2 + 18 * U, y + 20 * U, 4 * U, 0, TAU); ctx.fill();
  ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx - bw / 2 + 30 * U, y + 21 * U);
  ctx.restore();
}

export function openAct(ctx, o) {
  const { t, U } = o;
  rightStage(ctx, o, () => {
    const k = spring(t - 17.0, { freq: 2.4, damp: 0.82 });
    if (k <= 0.002) return;
    drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear: k });
    if (t >= 26.0) {
      const n = 120 + Math.floor(glide(seg(t, 26.0, 39.5)) * 900);
      proxyChip(ctx, { cx: CX, y: CY + 318, label: `Proxy · ${n} requests`, k: glide(seg(t, 26.0, 26.4)), U });
    }
  });
}

export function captureAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    // 上午：老工具里流量一条条堆起来
    if (t < 48.2) {
      const appear = 1 - glide(seg(t, 47.4, 47.9));
      drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear });
      const n = 120 + Math.floor(glide(seg(t, 40, 47.4)) * 900);
      proxyChip(ctx, { cx: CX, y: CY + 318, label: `Proxy · ${n} requests`, k: 1, U });
      return;
    }
    // 手滑之后：重新打开，历史是空的
    if (t < 64.4) {
      const rk = spring(t - 56.2, { freq: 2.6, damp: 0.82 });
      if (rk <= 0.002) return;
      const out = 1 - glide(seg(t, 63.9, 64.4));
      drawBurpWindow(ctx, { cx: CX, cy: CY, w: 920, h: 580, U, appear: rk * out });
      proxyChip(ctx, { cx: CX, y: CY + 318, label: 'Proxy · 0 requests', k: rk * out, U });
      if (t >= 56.8 && t < 63.6) {
        ctx.save(); ctx.fillStyle = 'rgba(5,7,10,0.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();
        burpDialog(ctx, { cx: CX, cy: CY - 40, k: spring(t - 56.8, { freq: 3.0, damp: 0.6 }), U });
      }
      return;
    }
    // 叮咚：历史落在本地工程里
    const pk = spring(t - 66.4, { freq: 2.5, damp: 0.8 });
    if (pk <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pk * 1.5);
    ctx.translate(0, (1 - pk) * 30);
    productFrame(ctx, {
      cx: CX, cy: CY + 20, w: 1050, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
      img: imgs.capture, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
    });
    // 本地工程 + 能力 chips（72s 落位）
    const ck = glide(seg(t, 72.0, 72.5)) * pk;
    if (ck > 0.01) {
      ctx.save(); ctx.globalAlpha = ck;
      ctx.fillStyle = 'rgba(17,23,32,0.94)';
      ctx.beginPath(); ctx.roundRect(CX - 500, 118, 300, 46, 23); ctx.fill();
      ctx.strokeStyle = 'rgba(63,191,143,0.4)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(CX - 500, 118, 300, 46, 23); ctx.stroke();
      ctx.fillStyle = DARK.green;
      ctx.beginPath(); ctx.arc(CX - 478, 141, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = DARK.txt; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(COPY.acts.capture.localCard, CX - 462, 142);
      COPY.acts.capture.chips.forEach((label, i) => {
        const k2 = glide(seg(t, 72.3 + i * 0.15, 72.8 + i * 0.15));
        if (k2 <= 0) return;
        ctx.globalAlpha = k2 * ck;
        ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
        const bw = ctx.measureText(label).width + 34 * U, bx = CX - 180 + i * 160;
        ctx.fillStyle = 'rgba(59,130,246,0.14)';
        ctx.beginPath(); ctx.roundRect(bx, 118, bw, 46, 23); ctx.fill();
        ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.fillText(label, bx + bw / 2, 142);
      });
      ctx.restore();
    }
    // 76s：保存完成的柔光一圈
    const sk = pulse(t, 76.0, 0.6, 0.004);
    if (sk > 0.03) {
      ctx.save();
      ctx.strokeStyle = rgba(GOLD, 0.38 * Math.min(1, sk));
      ctx.lineWidth = 3 * U;
      ctx.beginPath(); ctx.roundRect(CX - 525 - 9, CY + 20 - 300 - 9, 1050 + 18, 600 + 18, 24 * U); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    void lerp;
  });
}

function browserWaiting(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 96.2, { freq: 2.6, damp: 0.8 });
  const box = winFrame(ctx, { x: CX - 520, y: 150, w: 1040, h: 330, title: COPY.browser.title, U, k, accent: DARK.green });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.fillStyle = 'rgba(231,235,241,0.05)';
  ctx.beginPath(); ctx.roundRect(box.x + 10, box.y + 6, box.w - 20, 34, 17); ctx.fill();
  ctx.fillStyle = DARK.sub; ctx.font = `400 ${14 * U}px Inter, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`GET /api/products/phones-aurora-x1${COPY.browser.debug}`, box.x + 26, box.y + 23);
  const cx0 = box.x + box.w / 2, cy0 = box.y + 150;
  const ang = (t * 2.6) % TAU;
  ctx.strokeStyle = 'rgba(96,165,250,0.25)'; ctx.lineWidth = 4 * U;
  ctx.beginPath(); ctx.arc(cx0 - 190, cy0, 15 * U, 0, TAU); ctx.stroke();
  ctx.strokeStyle = DARK.blue2; ctx.lineWidth = 4 * U; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx0 - 190, cy0, 15 * U, ang, ang + 1.7); ctx.stroke();
  ctx.fillStyle = DARK.sub; ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left';
  const dots = '…'.repeat(1 + (Math.floor(t * 2) % 3));
  ctx.fillText(`页面等待响应${dots}`, cx0 - 160, cy0 + 1);
  // 卡住的进度条
  ctx.fillStyle = 'rgba(231,235,241,0.06)';
  ctx.beginPath(); ctx.roundRect(box.x + 120, box.y + 200, box.w - 240, 8, 4); ctx.fill();
  const bw = (box.w - 240) * 0.24;
  ctx.fillStyle = 'rgba(59,130,246,0.55)';
  ctx.beginPath(); ctx.roundRect(box.x + 120, box.y + 200, bw, 8, 4); ctx.fill();
  void cx0;
  ctx.restore();
}

export function interceptAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 124.4) {
      browserWaiting(ctx, o);
      const bk = spring(t - 96.0, { freq: 2.6, damp: 0.76 });
      if (bk > 0.002) {
        ctx.save(); ctx.globalAlpha = Math.min(1, bk * 1.5);
        burpIntercept(ctx, { x: CX - 520, y: 560, w: 1040, h: 380, t, k: 1, U });
        ctx.restore();
      }
      return;
    }
    const pk = spring(t - 126.0, { freq: 2.5, damp: 0.8 });
    if (pk <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pk * 1.5);
    ctx.translate(0, (1 - pk) * 26);
    productFrame(ctx, {
      cx: CX, cy: CY + 20, w: 1050, title: '叮咚 · 拦截', tabs: ['历史', '拦截'], active: 1,
      img: imgs.intercept, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: 'intercept',
    });
    sticker(ctx, { text: COPY.acts.intercept.sticker, x: 1490, y: 262, k: spring(t - 129.2, { freq: 2.8, damp: 0.6 }), U, size: 24, rot: 0.025 });
    sticker(ctx, { text: COPY.acts.intercept.callout, x: 1330, y: 926, k: spring(t - 132.0, { freq: 2.8, damp: 0.6 }), U, size: 24, rot: -0.02 });
    // 放行成功的绿标
    const okK = spring(t - 131.3, { freq: 2.8, damp: 0.66 });
    if (okK > 0.002) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, okK * 1.5);
      ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
      const label = '已放行 · 200';
      const bw = ctx.measureText(label).width + 52 * U;
      const bx = CX + 300, by = 900;
      ctx.fillStyle = 'rgba(17,23,32,0.94)';
      ctx.beginPath(); ctx.roundRect(bx, by, bw, 42 * U, 21 * U); ctx.fill();
      ctx.strokeStyle = 'rgba(63,191,143,0.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, 42 * U, 21 * U); ctx.stroke();
      ctx.fillStyle = DARK.green;
      ctx.beginPath(); ctx.arc(bx + 20 * U, by + 21 * U, 4 * U, 0, TAU); ctx.fill();
      ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 32 * U, by + 22 * U);
      ctx.restore();
    }
    ctx.restore();
    void W; void H;
  });
}
