// acts/a-plugin-phone.js — A6 并发 / A7 插件三连快剪 / A8 手机联动。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK, winFrame } from '../screenworld.js';
import { productFrame, drawTerminal, drawHammerPanel, drawHistoryList } from '../product-kit.js';
import { painTag } from '../burp-kit.js';
import { sticker, conclCard, flowDots, GOLD } from '../fx-lab.js';
import { drawPhone, drawQrPopup } from '../phone-kit.js';
import { rightStage } from './stage.js';

const CX = 1250;

export function hammerAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 221.8) {
      const k = spring(t - 213.0, { freq: 2.6, damp: 0.76 });
      const box = winFrame(ctx, { x: CX - 520, y: 190, w: 1040, h: 440, title: '终端 · 压测', U, k, accent: DARK.green });
      if (box) {
        drawTerminal(ctx, {
          x: box.x, y: box.y, w: box.w, h: box.h, t, U,
          lines: [
            { at: 213.4, text: COPY.acts.hammer.terminal[0], dim: true },
            { at: 214.6, text: 'sent 200 req · 0.6 req/s', dim: true },
            { at: 217.0, text: COPY.acts.hammer.terminal[1], prompt: true, typed: 1.6, cursor: true },
            { at: 219.3, text: 'VUs 200 · pipeline 16 · 10000 req', ok: true },
          ],
        });
      }
      return;
    }
    productFrame(ctx, {
      cx: 1060, cy: 580, w: 760, title: '叮咚 · 并发', tabs: ['历史', '拦截', '重放', '攻击', '并发'], active: 4,
      img: imgs.hammer, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: undefined,
    });
    drawHammerPanel(ctx, { x: 1492, y: 280, w: 392, h: 540, t, U, appear: spring(t - 222.0, { freq: 2.4, damp: 0.75 }) });
    COPY.acts.hammer.chips.forEach((label, i) => {
      const k = spring(t - (224.4 + i * 0.15), { freq: 2.8, damp: 0.66 });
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
    conclCard(ctx, { x: 1300, y: 852, k: spring(t - 233.4, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.hammer.concl });
  });
  painTag(ctx, {
    x: 1250, y: 118, text: `Burp：${COPY.acts.hammer.pain}`,
    k: spring(t - 211.6, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 214.0, 214.4), fade: glide(seg(t, 215.2, 215.8)), U,
  });
}

function pluginCards(ctx, o) {
  const { t, U } = o;
  const strikes = [254.0, 255.2, 256.4];
  COPY.acts.plugin.cards.forEach((name, i) => {
    const cx = 820 + i * 420, cy = 420;
    const k = spring(t - (252.0 + i * 0.1), { freq: 2.6, damp: 0.7 });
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
        const px = lerp(x0, x1, j / 12), py = 4 + Math.sin(j * 1.2) * 3;
        j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  });
}

function wipeFrame(ctx, o, img, title, start, end) {
  const { t, U, frost, cam, audit, W, H } = o;
  if (t < start - 0.25 || t > end + 0.05) return;
  const k = glide(seg(t, start, start + 0.42));
  ctx.save();
  ctx.translate((1 - k) * 130, 0);
  productFrame(ctx, {
    cx: CX, cy: 565, w: 1050, title, tabs: ['历史', '拦截', '重放', '攻击', '并发', title.replace('叮咚 · ', '')], active: 5,
    img, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: undefined,
  });
  ctx.restore();
}

export function pluginAct(ctx, o) {
  const { t, U, imgs } = o;
  rightStage(ctx, o, () => {
    if (t < 258.8) { pluginCards(ctx, o); return; }
    wipeFrame(ctx, o, imgs.websocket, '叮咚 · WebSocket', 259.0, 263.0);
    wipeFrame(ctx, o, imgs.mock, '叮咚 · Mock', 263.0, 267.0);
    wipeFrame(ctx, o, imgs.session, '叮咚 · 会话', 267.0, 271.2);
  });
  painTag(ctx, {
    x: 1250, y: 118, text: `Burp：${COPY.acts.plugin.pain}`,
    k: spring(t - 251.4, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 253.2, 253.6), fade: glide(seg(t, 254.4, 255.0)), U,
  });
}

function androidCards(ctx, o) {
  const { t, U } = o;
  const xs = [293.0, 293.6, 294.2];
  COPY.acts.phone.android.forEach((name, i) => {
    const cx = 820 + i * 420, cy = 640;
    const k = spring(t - (288.0 + i * 0.12), { freq: 2.6, damp: 0.72 });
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
      const d = 46 * clamp(xk);
      ctx.beginPath(); ctx.moveTo(-d, -d * 0.7); ctx.lineTo(d, d * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d, -d * 0.7); ctx.lineTo(-d, d * 0.7); ctx.stroke();
    }
    ctx.restore();
  });
}

function clamp(x) { return Math.max(0, Math.min(1, x)); }

function browserH5(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 288.0, { freq: 2.6, damp: 0.76 });
  const box = winFrame(ctx, { x: CX - 520, y: 170, w: 1040, h: 340, title: 'm.qiyuan.shop/app', U, k, accent: DARK.green });
  if (!box) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.fillStyle = '#F3F4F6';
  ctx.beginPath(); ctx.roundRect(box.x + 20, box.y + 20, box.w - 40, box.h - 40, 12); ctx.fill();
  ctx.fillStyle = '#111827'; ctx.font = `600 ${22 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('H5 · 领券中心', box.x + 46, box.y + 66);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(17,24,39,0.08)';
    ctx.beginPath(); ctx.roundRect(box.x + 46 + i * 300, box.y + 110, 260, 140, 10); ctx.fill();
  }
  ctx.restore();
}

function mobileHistory(ctx, o) {
  const { t, U } = o;
  const k = glide(seg(t, 309.4, 309.8));
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha = k;
  drawHistoryList(ctx, {
    x: 700, y: 772, w: 540, h: 196, t, U, title: COPY.acts.phone.historyTitle,
    rows: [],
    newRows: [
      { method: 'GET', path: '/api/h5/coupon', at: 309.4 },
      { method: 'POST', path: '/api/h5/claim', at: 310.0 },
      { method: 'GET', path: '/api/h5/list', at: 310.6 },
    ],
  });
  ctx.restore();
}

export function phoneAct(ctx, o) {
  const { t, U, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 299.8) { browserH5(ctx, o); androidCards(ctx, o); return; }
    drawQrPopup(ctx, { cx: 980, cy: 545, w: 600, t: Math.min(t, 300), U });
    drawPhone(ctx, { cx: 1620, cy: 540, w: 300, t: t - 205, U, cam, audit, W, H });
    flowDots(ctx, { from: [1180, 500], to: [1468, 420], t, at: 300.9, U, dur: 1.3, dots: 4, bend: -0.3 });
    mobileHistory(ctx, o);
    conclCard(ctx, { x: 1300, y: 700, k: spring(t - 314.0, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.phone.concl });
  });
  painTag(ctx, {
    x: 1250, y: 118, text: `Burp：${COPY.acts.phone.pain}`,
    k: spring(t - 286.4, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 294.6, 295.0), fade: glide(seg(t, 295.8, 296.4)), U,
  });
}
