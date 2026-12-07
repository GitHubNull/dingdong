// acts/a-plugin-phone.js — A6 并发 / A7 插件三连快剪 / A8 手机联动（软广版）。
import { seg, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { productFrame, drawTerminal, drawHammerPanel, drawHistoryList } from '../product-kit.js';
import { sticker, flowDots, GOLD } from '../fx-lab.js';
import { drawPhone, drawQrPopup } from '../phone-kit.js';
import { rightStage } from './stage.js';

const CX = 1250;

export function hammerAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 317.6) {
      const k = spring(t - 312.0, { freq: 2.6, damp: 0.76 });
      const box = winFrame(ctx, { x: CX - 520, y: 190, w: 1040, h: 440, title: '终端 · 压测', U, k, accent: DARK.green });
      if (box) {
        drawTerminal(ctx, {
          x: box.x, y: box.y, w: box.w, h: box.h, t, U,
          lines: [
            { at: 312.4, text: COPY.acts.hammer.terminal[0], dim: true },
            { at: 313.6, text: 'sent 200 req · 0.6 req/s', dim: true },
            { at: 315.2, text: COPY.acts.hammer.terminal[1], prompt: true, typed: 1.4, cursor: true },
            { at: 317.2, text: 'VUs 200 · pipeline 16 · 10000 req', ok: true },
          ],
        });
      }
      return;
    }
    const pk = spring(t - 318.0, { freq: 2.5, damp: 0.8 });
    if (pk <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pk * 1.5);
    ctx.translate(0, (1 - pk) * 26);
    productFrame(ctx, {
      cx: 1060, cy: 580, w: 760, title: '叮咚 · 并发', tabs: ['历史', '拦截', '重放', '攻击', '并发'], active: 4,
      img: imgs.hammer, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
    });
    drawHammerPanel(ctx, { x: 1492, y: 280, w: 392, h: 540, t, t0: 320.0, U, appear: spring(t - 320.0, { freq: 2.4, damp: 0.75 }) });
    COPY.acts.hammer.chips.forEach((label, i) => {
      const k = spring(t - (322.2 + i * 0.15), { freq: 2.8, damp: 0.66 });
      if (k <= 0.002) return;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
      const bw = ctx.measureText(label).width + 30 * U;
      const bx = 720 + i * 260 - 100;
      ctx.fillStyle = 'rgba(59,130,246,0.14)';
      ctx.beginPath(); ctx.roundRect(bx, 924, bw, 38, 19); ctx.fill();
      ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw / 2, 943);
      ctx.restore();
    });
    // 一万请求零超时
    const dk = spring(t - 336.0, { freq: 2.8, damp: 0.66 });
    if (dk > 0.002) {
      ctx.save(); ctx.globalAlpha = Math.min(1, dk * 1.5);
      ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
      const label = '10,000 req · 0 timeout';
      const bw = ctx.measureText(label).width + 52 * U;
      ctx.fillStyle = 'rgba(17,23,32,0.94)';
      ctx.beginPath(); ctx.roundRect(1492, 218, bw, 42 * U, 21 * U); ctx.fill();
      ctx.strokeStyle = 'rgba(63,191,143,0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(1492, 218, bw, 42 * U, 21 * U); ctx.stroke();
      ctx.fillStyle = DARK.green;
      ctx.beginPath(); ctx.arc(1512, 239, 4 * U, 0, TAU); ctx.fill();
      ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 1524, 240);
      ctx.restore();
    }
    ctx.restore();
  });
}

function pluginCards(ctx, o) {
  const { t, U } = o;
  const strikes = [360.2, 360.8, 361.4];
  COPY.acts.plugin.cards.forEach((name, i) => {
    const cx = 820 + i * 420, cy = 420;
    const k = spring(t - (356.2 + i * 0.12), { freq: 2.6, damp: 0.7 });
    if (k <= 0.002) return;
    ctx.save();
    ctx.translate(cx, cy + (1 - k) * 30); ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 24 * U; ctx.shadowOffsetY = 12 * U;
    ctx.beginPath(); ctx.roundRect(-160, -85, 320, 170, 14); ctx.fillStyle = '#F3F4F6'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(55,65,81,0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(-160, -85, 320, 170, 14); ctx.stroke();
    ctx.fillStyle = '#3C4043'; ctx.fillRect(-160, -85, 320, 36);
    ctx.fillStyle = '#F1F3F4'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Plugin', -142, -67);
    ctx.fillStyle = '#111827'; ctx.font = `600 ${22 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(name, 0, -14);
    ctx.fillStyle = '#6B7280'; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText('需要安装 · 需要配置', 0, 22);
    // 金笔划掉
    const sk = seg(t, strikes[i], strikes[i] + 0.45);
    if (sk > 0) {
      const x0 = -120, x1 = -120 + 240 * sk;
      ctx.strokeStyle = rgba(GOLD, 0.9); ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let j = 0; j <= 12; j++) {
        const px = x0 + (x1 - x0) * (j / 12), py = 4 + Math.sin(j * 1.2) * 3;
        j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  });
}

function wipeFrame(ctx, o, img, title, start, end, tabs) {
  const { t, U, frost, cam, audit, W, H } = o;
  if (t < start - 0.25 || t > end + 0.05) return;
  const k = glide(seg(t, start, start + 0.42));
  ctx.save();
  ctx.translate((1 - k) * 130, 0);
  productFrame(ctx, {
    cx: CX, cy: 565, w: 1050, title, tabs, active: tabs.length - 1,
    img, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
  });
  ctx.restore();
}

export function pluginAct(ctx, o) {
  const { t, U, imgs } = o;
  rightStage(ctx, o, () => {
    if (t < 361.8) { pluginCards(ctx, o); return; }
    wipeFrame(ctx, o, imgs.websocket, '叮咚 · WebSocket', 362.0, 367.0, ['历史', 'WebSocket']);
    wipeFrame(ctx, o, imgs.mock, '叮咚 · Mock', 367.0, 372.0, ['历史', 'Mock']);
    wipeFrame(ctx, o, imgs.session, '叮咚 · 会话', 372.0, 400, ['历史', '会话']);
    if (t >= 380.0) {
      COPY.acts.plugin.chips.forEach((label, i) => {
        const k = spring(t - (380.0 + i * 0.15), { freq: 2.8, damp: 0.66 });
        if (k <= 0.002) return;
        ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
        const bw = ctx.measureText(label).width + 30 * U;
        const bx = 860 + i * 210 - 100;
        ctx.fillStyle = 'rgba(59,130,246,0.14)';
        ctx.beginPath(); ctx.roundRect(bx, 924, bw, 38, 19); ctx.fill();
        ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + bw / 2, 943);
        ctx.restore();
      });
    }
  });
}

function androidCards(ctx, o) {
  const { t, U } = o;
  const xs = [408.0, 408.6, 409.2];
  COPY.acts.phone.android.forEach((name, i) => {
    const cx = 820 + i * 420, cy = 640;
    const k = spring(t - (403.6 + i * 0.12), { freq: 2.6, damp: 0.72 });
    if (k <= 0.002) return;
    ctx.save();
    ctx.translate(cx, cy + (1 - k) * 30); ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 22 * U; ctx.shadowOffsetY = 10 * U;
    ctx.beginPath(); ctx.roundRect(-150, -60, 300, 120, 12); ctx.fillStyle = '#F3F4F6'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(55,65,81,0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(-150, -60, 300, 120, 12); ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = `600 ${19 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, 0, 2);
    const xk = seg(t, xs[i], xs[i] + 0.35);
    if (xk > 0) {
      ctx.strokeStyle = rgba('#DC2626', 0.9); ctx.lineWidth = 5; ctx.lineCap = 'round';
      const d = 46 * Math.min(1, xk);
      ctx.beginPath(); ctx.moveTo(-d, -d * 0.7); ctx.lineTo(d, d * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d, -d * 0.7); ctx.lineTo(-d, d * 0.7); ctx.stroke();
    }
    ctx.restore();
  });
}

function browserH5(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 403.0, { freq: 2.6, damp: 0.76 });
  const box = winFrame(ctx, { x: CX - 520, y: 170, w: 1040, h: 340, title: 'shop.yunshan.test', U, k, accent: DARK.green });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.fillStyle = '#F3F4F6';
  ctx.beginPath(); ctx.roundRect(box.x + 20, box.y + 20, box.w - 40, box.h - 40, 12); ctx.fill();
  ctx.fillStyle = '#111827'; ctx.font = `600 ${22 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('商城 · 商品列表', box.x + 46, box.y + 66);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(17,24,39,0.08)';
    ctx.beginPath(); ctx.roundRect(box.x + 46 + i * 300, box.y + 110, 260, 140, 10); ctx.fill();
  }
  ctx.restore();
}

function mobileHistory(ctx, o) {
  const { t, U } = o;
  const k = glide(seg(t, 423.8, 424.2));
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha = k;
  drawHistoryList(ctx, {
    x: 700, y: 772, w: 540, h: 196, t, U, title: COPY.acts.phone.historyTitle,
    rows: [],
    newRows: [
      { method: 'GET', path: '/api/products', at: 424.0 },
      { method: 'POST', path: '/api/orders', at: 424.4 },
      { method: 'GET', path: '/api/orders/GD…', at: 424.8 },
    ],
  });
  ctx.restore();
}

export function phoneAct(ctx, o) {
  const { t, U, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 412.0) { browserH5(ctx, o); androidCards(ctx, o); return; }
    const popK = spring(t - 412.0, { freq: 2.6, damp: 0.78 });
    if (popK > 0.002) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, popK * 1.5);
      drawQrPopup(ctx, { cx: 980, cy: 545, w: 600, t: Math.min(t, 414), U });
      ctx.restore();
    }
    if (t >= 414.0) {
      const k = glide(seg(t, 414.0, 414.4));
      ctx.save();
      ctx.globalAlpha = k;
      drawPhone(ctx, { cx: 1620, cy: 540, w: 300, t: t - 319, U, cam, audit, W, H });
      ctx.restore();
    }
    flowDots(ctx, { from: [1280, 520], to: [1470, 430], t, at: 420.5, U, dur: 1.3, dots: 4, bend: -0.3 });
    mobileHistory(ctx, o);
    const sk = pulse(t, 448.0, 0.5, 0.004);
    if (sk > 0.03) {
      ctx.save();
      ctx.strokeStyle = rgba(GOLD, 0.3 * Math.min(1, sk)); ctx.lineWidth = 2.4 * U;
      ctx.beginPath(); ctx.roundRect(1470 - 4, 213 - 4, 306 + 8, 654 + 8, 40 * U); ctx.stroke();
      ctx.restore();
    }
  });
}
