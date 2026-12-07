// acts/a-reversal.js — 反转：预热页源码里的测试券码与 token；林工承认外包页没撤。
import { seg, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { drawQrPopup } from '../phone-kit.js';
import { WORK, rightStage } from './stage.js';

function browserShot(ctx, o) {
  const { t, U, img, url, at, w = 960, h = 600, y = 290 } = o;
  const k = spring(t - at, { freq: 2.4, damp: 0.82 });
  if (k <= 0.002) return null;
  const x = WORK.cx - w / 2;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.translate(0, (1 - k) * 26 * U);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 16 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.fillStyle = '#F7F8FA'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.clip();
  ctx.fillStyle = '#20262E'; ctx.fillRect(x, y, w, 46 * U);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(x + (22 + i * 18) * U, y + 23 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.roundRect(x + 92 * U, y + 10 * U, w - 140 * U, 28 * U, 14 * U); ctx.fill();
  ctx.fillStyle = '#A3ADBB'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(url, x + 108 * U, y + 25 * U);
  const iy = y + 46 * U, ih = h - 46 * U;
  ctx.drawImage(img, 0, 0, 1440, 900, x, iy, w, ih);
  ctx.restore();
  ctx.restore();
  return { x, y: iy, w, h: ih };
}

function sourceCard(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 180.5, { freq: 2.4, damp: 0.82 });
  if (k <= 0.002) return;
  const w = 1120, h = 560, x = WORK.cx - w / 2, y = 276;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.translate(0, (1 - k) * 26 * U);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 16 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.fillStyle = '#FBFBF8'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.clip();
  ctx.fillStyle = '#20262E'; ctx.fillRect(x, y, w, 46 * U);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(x + (22 + i * 18) * U, y + 23 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.roundRect(x + 92 * U, y + 10 * U, w - 140 * U, 28 * U, 14 * U); ctx.fill();
  ctx.fillStyle = '#A3ADBB'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('view-source:http://shop.yunshan.test/preheat/app.js', x + 108 * U, y + 25 * U);
  const lines = [
    ["1", "// 云杉商城 · 大促预热页脚本", '#6B7280'],
    ["2", "// 市场部 · 测试环境接入", '#6B7280'],
    ["3", "// TODO 上线前移除测试账号", '#B91C1C'],
    ["4", "const COUPON_CODE = 'RACE2026';", '#111827'],
    ["5", "const COUPON_API = '/api/coupon/apply';", '#111827'],
    ["6", "const TEST_TOKEN = 'Bearer b49d.....................8d4';", '#111827'],
    ["7", "", '#111827'],
    ["8", "const btn = document.getElementById('claim');", '#111827'],
    ["9", "btn.addEventListener('click', async () => {", '#111827'],
    ["10", "  await fetch(COUPON_API + '?code=' + COUPON_CODE, {", '#0F3A2E'],
    ["11", "    headers: { Authorization: TEST_TOKEN }", '#0F3A2E'],
    ["12", "  });", '#0F3A2E'],
  ];
  const x0 = x + 54 * U, y0 = y + 94 * U, lh = 34 * U;
  lines.forEach(([no, text, color], i) => {
    const ly = y0 + i * lh;
    const lk = glide(seg(t, 181.0 + i * 0.1, 181.4 + i * 0.1));
    if (lk <= 0) return;
    ctx.globalAlpha = Math.min(1, k * 1.5) * lk;
    ctx.textAlign = 'right'; ctx.fillStyle = '#C4C9D0'; ctx.font = `400 ${13 * U}px JetBrainsMono, monospace`;
    ctx.fillText(no, x + 34 * U, ly);
    ctx.textAlign = 'left'; ctx.fillStyle = color; ctx.font = `400 ${18 * U}px JetBrainsMono, monospace`;
    ctx.fillText(text, x0, ly);
  });
  // TODO 红线
  const tk = seg(t, 186.0, 186.8);
  if (tk > 0) {
    ctx.strokeStyle = 'rgba(185,28,28,0.8)'; ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.moveTo(x0, y0 + 2 * lh + 9 * U); ctx.lineTo(x0 + 300 * U * tk, y0 + 2 * lh + 9 * U); ctx.stroke();
  }
  // 券码金框
  const rk = glide(seg(t, 188.0, 188.6));
  if (rk > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5) * rk;
    ctx.strokeStyle = rgba('#C9A45C', 0.9); ctx.lineWidth = 2.6 * U;
    ctx.beginPath(); ctx.roundRect(x0 + 20 * U, y0 + 3 * lh - 17 * U, 230 * U, 34 * U, 5); ctx.stroke();
    ctx.restore();
  }
  // token 打码
  const maskK = glide(seg(t, 184.0, 184.6));
  if (maskK > 0.01) {
    ctx.globalAlpha = Math.min(1, k * 1.5) * maskK;
    ctx.fillStyle = '#0B0F14';
    ctx.beginPath(); ctx.roundRect(x0 + 300 * U, y0 + 5 * lh - 15 * U, 470 * U, 30 * U, 4); ctx.fill();
    ctx.fillStyle = '#E8C97A'; ctx.font = `600 ${13 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('测试 token（已截断）', x0 + 314 * U, y0 + 5 * lh);
  }
  ctx.restore();
  ctx.restore();
}

export function reversalAct(ctx, o) {
  const { t, U, imgs } = o;
  rightStage(ctx, o, () => {
    if (t < 232.5) {
      if (t < 180) {
        browserShot(ctx, { t, U, img: imgs.preheat, url: 'http://shop.yunshan.test/preheat/', at: 168.5 });
        const ck = spring(t - 172.0, { freq: 2.8, damp: 0.66 });
        if (ck > 0.002) {
          ctx.save(); ctx.globalAlpha = Math.min(1, ck * 1.5);
          ctx.fillStyle = 'rgba(17,23,32,0.94)';
          ctx.beginPath(); ctx.roundRect(WORK.cx - 270, 850, 540, 46, 23); ctx.fill();
          ctx.strokeStyle = 'rgba(201,164,92,0.45)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.roundRect(WORK.cx - 270, 850, 540, 46, 23); ctx.stroke();
          ctx.fillStyle = '#E8C97A'; ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('预热页 · 请用手机打开', WORK.cx, 874);
          ctx.restore();
        }
        return;
      }
      const box = sourceCard(ctx, { t, U, img: imgs.source });
      if (box) {
        const rel = (sx, sy, sw, sh) => ({ x: box.x + (sx / 900) * box.w, y: box.y + (sy / 320) * box.h, w: (sw / 900) * box.w, h: (sh / 320) * box.h });
        // 给测试 token 打码
        const tk = glide(seg(t, 184.0, 184.6));
        if (tk > 0.01) {
          const r = rel(130, 84, 560, 22);
          ctx.save(); ctx.globalAlpha = tk;
          ctx.fillStyle = '#0B0F14';
          ctx.beginPath(); ctx.roundRect(r.x - 4, r.y, r.w, r.h, 4); ctx.fill();
          ctx.fillStyle = '#E8C97A'; ctx.font = `600 ${12 * U}px Inter, NotoSansSC, sans-serif`;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText('测试 token（已截断）', r.x + 6, r.y + r.h / 2);
          ctx.restore();
        }
        // 圈出券码
        const rk = seg(t, 186.0, 187.4);
        if (rk > 0 && rk < 1) {
          const r = rel(128, 55, 220, 24);
          ctx.save();
          ctx.strokeStyle = rgba('#C9A45C', 0.9); ctx.lineWidth = 3 * U;
          ctx.beginPath(); ctx.roundRect(r.x - 4, r.y - 2, r.w, r.h, 5); ctx.stroke();
          ctx.restore();
        }
      }
      return;
    }
    if (t < 252.5) return;
    // 页面仍在发券 → 手机配对
    if (t < 258) return;
    browserShot(ctx, { t, U, img: imgs.preheat, url: 'http://shop.yunshan.test/preheat/', at: 254.0, w: 640, h: 400, y: 300 });
    if (t >= 258) {
      drawQrPopup(ctx, { cx: 980, cy: 560, w: 600, t: Math.min(t, 260), U });
    }
    void COPY; void pulse;
  });
}
