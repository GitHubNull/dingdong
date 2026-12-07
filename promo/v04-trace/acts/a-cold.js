// acts/a-cold.js — 冷开场：三年前的一次复盘，旧工具丢了证据；来电把故事拉回今晚。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { WORK, rightStage } from './stage.js';

function grayWindow(ctx, o) {
  const { x, y, w, h, U, k = 1 } = o;
  if (k <= 0.002) return null;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 14 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(55,65,81,0.3)'; ctx.lineWidth = 1.2 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14 * U); ctx.stroke();
  ctx.fillStyle = '#3C4043'; ctx.fillRect(x, y, w, 40 * U);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x + (22 + i * 18) * U, y + 20 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#F1F3F4'; ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Proxy · 旧版', x + w / 2, y + 21 * U);
  ctx.restore();
  return { x: x + 16 * U, y: y + 54 * U, w: w - 32 * U, h: h - 70 * U };
}

export function coldAct(ctx, o) {
  const { t, U } = o;
  rightStage(ctx, o, () => {
    if (t >= 12.9) return;
    const fade = 1 - glide(seg(t, 12.3, 12.9));
    const x = WORK.cx - 460, y = 210, w = 920, h = 560;
    const box = grayWindow(ctx, { x, y, w, h, U, k: spring(t - 0.2, { freq: 2.4, damp: 0.8 }) * fade });
    if (!box) return;
    // 请求行：前 4s 还在，随后归零
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const hide = glide(seg(t, 4.6 + i * 0.08, 4.9 + i * 0.08));
      if (hide >= 1) continue;
      const ry = box.y + 30 + i * 44;
      ctx.save();
      ctx.globalAlpha = 1 - hide;
      ctx.fillStyle = 'rgba(55,65,81,0.08)';
      ctx.beginPath(); ctx.roundRect(box.x + 8, ry - 14, box.w - 16, 32, 6); ctx.fill();
      ctx.fillStyle = '#6B7280'; ctx.font = `400 ${14 * U}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(`GET /api/products?page=${i + 1}`, box.x + 22, ry + 1);
      ctx.textAlign = 'right';
      ctx.fillText('200', box.x + box.w - 22, ry + 1);
      ctx.restore();
    }
    if (t > 3.8 && t < 10.8) {
      // 未保存弹窗
      const k = spring(t - 3.8, { freq: 3.0, damp: 0.62 });
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.5) * (1 - glide(seg(t, 10.2, 10.8))) * fade;
      const dk = 1.3 - 0.3 * k;
      ctx.translate(WORK.cx, 470); ctx.scale(dk, dk);
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 14 * U;
      ctx.beginPath(); ctx.roundRect(-250 * U, -105 * U, 500 * U, 210 * U, 14 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(55,65,81,0.3)'; ctx.lineWidth = 1.4 * U;
      ctx.beginPath(); ctx.roundRect(-250 * U, -105 * U, 500 * U, 210 * U, 14 * U); ctx.stroke();
      ctx.fillStyle = 'rgba(220,38,38,0.14)';
      ctx.beginPath(); ctx.arc(-214 * U, -64 * U, 15 * U, 0, TAU); ctx.fill();
      ctx.fillStyle = '#DC2626'; ctx.font = `600 ${17 * U}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', -214 * U, -63 * U);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111827'; ctx.font = `600 ${20 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.fillText('工程未保存', -188 * U, -64 * U);
      ctx.fillStyle = '#374151'; ctx.font = `400 ${16 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.fillText('关闭窗口后，抓到的请求无法恢复。', -214 * U, -16 * U);
      ctx.beginPath(); ctx.roundRect(138 * U, 52 * U, 96 * U, 38 * U, 8 * U); ctx.fillStyle = '#D1D5DB'; ctx.fill();
      ctx.fillStyle = '#111827'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('知道了', 186 * U, 72 * U);
      ctx.restore();
    }
    if (t > 8.4 && t < 12.5) {
      // 客户追问的邮件
      const k = glide(seg(t, 8.4, 8.9)) * (1 - glide(seg(t, 11.6, 12.3))) * fade;
      ctx.save();
      ctx.globalAlpha = k * 0.94;
      ctx.translate(WORK.cx + 150, 760 + (1 - k) * 20);
      ctx.rotate(-0.01);
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 10 * U;
      ctx.beginPath(); ctx.roundRect(-210 * U, -60 * U, 420 * U, 120 * U, 12 * U); ctx.fillStyle = '#FFFDF8'; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#9CA3AF'; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('邮件 · 客户安全负责人', -188 * U, -38 * U);
      ctx.fillStyle = '#111827'; ctx.font = `600 ${18 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.fillText('昨晚的抓包记录，还能找到吗？', -188 * U, 0);
      ctx.fillStyle = '#6B7280'; ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.fillText('我们明天要给监管答复。', -188 * U, 30 * U);
      ctx.restore();
    }
    // 时间标签 2023
    const yk = glide(seg(t, 0.5, 1.2)) * (1 - glide(seg(t, 10.8, 11.6))) * fade;
    if (yk > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.55 * yk;
      ctx.fillStyle = '#E7EBF1'; ctx.font = `600 ${20 * U}px Inter, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('2023 · 那次复盘', WORK.cx - 460, 176);
      ctx.restore();
    }
  });
  void COPY; void DARK; void lerp; void pulse; void rgba;
}
