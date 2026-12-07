// acts/a-anomaly.js — 异常与误判：同券多条核销 → 拦截请求 → 先怀疑测试号被盗。
import { seg, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { productFrame } from '../product-kit.js';
import { EVIDENCE } from '../timeline.js';
import { WORK, rightStage } from './stage.js';

function searchBar(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 82.0, { freq: 2.8, damp: 0.74 });
  if (k <= 0.002) return;
  const w = 560, h = 46, x = WORK.cx - w / 2, y = 188;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 22 * U; ctx.shadowOffsetY = 8 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 23 * U); ctx.fillStyle = '#111720'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba('#60A5FA', 0.5); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 23 * U); ctx.stroke();
  ctx.fillStyle = DARK.sub; ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('过滤：', x + 22 * U, y + h / 2);
  const typed = 'coupon'.slice(0, Math.max(0, Math.floor((t - 82.0) * 18)));
  ctx.fillStyle = DARK.txt; ctx.font = `400 ${16 * U}px JetBrainsMono, monospace`;
  ctx.fillText(typed, x + 88 * U, y + h / 2);
  if ((t * 2) % 1 < 0.6) {
    const tw = ctx.measureText(typed).width;
    ctx.fillStyle = rgba('#60A5FA', 0.9); ctx.fillRect(x + 92 * U + tw, y + 12 * U, 2 * U, h - 24 * U);
  }
  ctx.restore();
}

function hitChip(ctx, o) {
  const { t, U, text, at, y = 838, color = '#C9A45C' } = o;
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

function requestCard(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 108.0, { freq: 2.6, damp: 0.78 });
  if (k <= 0.002) return;
  const w = 900, h = 440, x = WORK.cx - w / 2, y = 280;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.translate(0, (1 - k) * 24 * U);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 14 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.fillStyle = '#0C1219'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(231,235,241,0.10)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.stroke();
  ctx.fillStyle = '#161E28'; ctx.fillRect(x, y, w, 46 * U);
  ctx.fillStyle = DARK.blue; ctx.fillRect(x, y, 4 * U, 46 * U);
  ctx.fillStyle = DARK.txt; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('已拦截 · 领券请求', x + 18 * U, y + 23 * U);
  // 挂起徽章
  ctx.fillStyle = rgba('#FACC15', 0.16);
  ctx.beginPath(); ctx.roundRect(x + w - 140 * U, y + 10 * U, 118 * U, 26 * U, 13 * U); ctx.fill();
  ctx.fillStyle = '#FACC15'; ctx.font = `600 ${12 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('等待转发', x + w - 81 * U, y + 23 * U);
  // 请求行
  const lines = [
    ['POST', '/api/coupon/apply?code=RACE2026', '#60A5FA'],
    ['Host', 'shop.yunshan.test', DARK.sub],
    ['Authorization', 'Bearer b49d••••••••••••8d4', DARK.sub],
    ['Content-Type', 'application/json', DARK.sub],
    ['Referer', 'http://shop.yunshan.test/preheat/', '#E8C97A'],
  ];
  lines.forEach(([k0, v0, col], i) => {
    const ly = y + 84 * U + i * 44 * U;
    const lk = glide(seg(t, 108.4 + i * 0.18, 108.8 + i * 0.18));
    if (lk <= 0) return;
    ctx.globalAlpha = Math.min(1, k * 1.5) * lk;
    if (i !== 0) {
      ctx.fillStyle = DARK.mute; ctx.font = `400 ${14 * U}px JetBrainsMono, monospace`;
      ctx.textAlign = 'left';
      ctx.fillText(k0, x + 26 * U, ly);
    }
    ctx.fillStyle = col; ctx.font = `400 ${15 * U}px JetBrainsMono, monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(v0, x + 190 * U, ly);
    if (i === 0) {
      ctx.fillStyle = rgba('#3B82F6', 0.18);
      ctx.beginPath(); ctx.roundRect(x + 14 * U, ly - 14 * U, 64 * U, 26 * U, 6 * U); ctx.fill();
      ctx.fillStyle = '#60A5FA'; ctx.font = `600 ${13 * U}px Inter, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('POST', x + 46 * U, ly - 1 * U);
    }
  });
  // 测试账号 / 误判标签
  const tagK = spring(t - 126.0, { freq: 2.8, damp: 0.66 });
  if (tagK > 0.002) {
    ctx.globalAlpha = Math.min(1, tagK * 1.5);
    ctx.fillStyle = 'rgba(17,23,32,0.92)';
    ctx.beginPath(); ctx.roundRect(x + w - 300 * U, y + h - 88 * U, 276 * U, 54 * U, 12 * U); ctx.fill();
    ctx.strokeStyle = 'rgba(201,164,92,0.65)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x + w - 300 * U, y + h - 88 * U, 276 * U, 54 * U, 12 * U); ctx.stroke();
    ctx.fillStyle = 'rgba(232,201,122,0.95)'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'left';
    ctx.fillText('账号：market.test（测试号）', x + w - 284 * U, y + h - 68 * U);
    ctx.fillStyle = DARK.mute; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText('先当成被盗号处理', x + w - 284 * U, y + h - 48 * U);
  }
  ctx.restore();
}

export function anomalyAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 95) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
        img: imgs.couponHistory, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      searchBar(ctx, o);
      hitChip(ctx, { t, U, text: `同一券码 · ${EVIDENCE.applied} 条 200`, at: 90.0, y: 838 });
      return;
    }
    if (t < 108) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 领券日志', tabs: ['历史'], active: 0,
        img: imgs.logs, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      hitChip(ctx, { t, U, text: `同一券码 · ${EVIDENCE.applied} 条 applied`, at: 99.0, y: 838 });
      return;
    }
    requestCard(ctx, o);
    void COPY; void pulse;
  });
}
