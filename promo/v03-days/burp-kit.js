// burp-kit.js — 事实性对照道具（原创绘制，不含 Burp 商标视觉与界面素材）：
// 抽象的「Burp Suite」灰窗 + 「忍点」标签（出现 → 被金笔画掉 → 淡出）。
import { seg, lerp, clamp, ease, glide, spring, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { GOLD, GOLD_LIGHT } from './fx-lab.js';

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

/** 抽象灰窗：标题栏 Burp Suite + Proxy / Intruder / Repeater 三个占位面板（线框，不含真实界面）。 */
export function drawBurpWindow(ctx, o) {
  const { cx, cy, w, h, U = 1, appear = 1 } = o;
  if (appear <= 0.002) return;
  const W0 = COPY.pain.window, x = cx - w / 2, y = cy - h / 2;
  ctx.save();
  ctx.translate(0, (1 - appear) * 40 * U);
  ctx.globalAlpha = Math.min(1, appear * 1.5);
  ctx.scale(0.9 + 0.1 * appear, 0.9 + 0.1 * appear);
  // 窗口体
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 18 * U;
  rrP(ctx, x, y, w, h, 18 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(55,65,81,0.25)'; ctx.lineWidth = 1.4 * U;
  rrP(ctx, x, y, w, h, 18 * U); ctx.stroke();
  // 标题栏
  ctx.save();
  rrP(ctx, x, y, w, h, 18 * U); ctx.clip();
  ctx.fillStyle = '#3C4043'; ctx.fillRect(x, y, w, 44 * U);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x + (22 + i * 18) * U, y + 22 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#F1F3F4'; ctx.font = `600 ${20 * U}px Inter, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(W0.title, cx, y + 23 * U);
  // 三分区占位面板
  const pad = 20 * U, gap = 14 * U, pw = (w - pad * 2 - gap * 2) / 3, ph = h - 44 * U - pad * 2;
  W0.tabs.forEach((label, i) => {
    const px = x + pad + i * (pw + gap), py = y + 44 * U + pad;
    rrP(ctx, px, py, pw, ph, 10 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = 'rgba(55,65,81,0.16)'; ctx.lineWidth = 1; rrP(ctx, px, py, pw, ph, 10 * U); ctx.stroke();
    ctx.fillStyle = '#4B5563'; ctx.font = `600 ${15 * U}px Inter, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, px + 12 * U, py + 20 * U);
    ctx.strokeStyle = 'rgba(55,65,81,0.1)';
    ctx.beginPath(); ctx.moveTo(px + 8 * U, py + 34 * U); ctx.lineTo(px + pw - 8 * U, py + 34 * U); ctx.stroke();
    const rows = W0.rows;
    for (let r = 0; r < rows; r++) {
      const ry = py + 48 * U + r * 26 * U;
      ctx.fillStyle = 'rgba(55,65,81,0.1)';
      rrP(ctx, px + 12 * U, ry, pw * (0.62 + 0.3 * hash(i * 7 + r, 41)), 8 * U, 4 * U); ctx.fill();
      if (i === 1 && r === rows - 1) {
        // Intruder 面板：限速徽章（社区版事实）
        const bw = 64 * U;
        rrP(ctx, px + pw - bw - 10 * U, ry - 6 * U, bw, 20 * U, 10 * U);
        ctx.fillStyle = 'rgba(220,38,38,0.12)'; ctx.fill();
        ctx.fillStyle = '#B91C1C'; ctx.font = `600 ${11 * U}px Inter, NotoSansSC, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(W0.throttle, px + pw - bw / 2 - 10 * U, ry + 4 * U);
      }
    }
  });
  ctx.restore();
}

/** 忍点标签：白底灰边 + 红色警示点 + 文本；strike 0→1 被金笔划掉，fade 0→1 淡出。 */
export function painTag(ctx, o) {
  const { x, y, text, k, strike = 0, fade = 0, U = 1, rot = -0.012 } = o;
  if (k <= 0.002 || fade >= 0.999) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5) * (1 - fade);
  ctx.font = `600 ${25 * U}px Inter, NotoSansSC, sans-serif`;
  const tw = ctx.measureText(text).width;
  const w = tw + 78 * U, h = 58 * U;
  ctx.translate(x, y + (1 - spring(k, { freq: 2.6, damp: 0.7 })) * 20 * U);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(15,23,42,0.14)'; ctx.shadowBlur = 18 * U; ctx.shadowOffsetY = 7 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 13 * U); ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(55,65,81,0.24)'; ctx.lineWidth = 1.6 * U;
  rrP(ctx, -w / 2, -h / 2, w, h, 13 * U); ctx.stroke();
  // 红色警示点
  ctx.fillStyle = 'rgba(220,38,38,0.14)';
  ctx.beginPath(); ctx.arc(-w / 2 + 27 * U, 0, 14 * U, 0, TAU); ctx.fill();
  ctx.fillStyle = '#DC2626'; ctx.font = `600 ${17 * U}px Inter, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', -w / 2 + 27 * U, 1 * U);
  ctx.fillStyle = '#111827'; ctx.font = `600 ${25 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(text, -w / 2 + 50 * U, 1 * U);
  // 金笔划掉（两遍抖动）
  if (strike > 0.01) {
    const x0 = -w / 2 + 44 * U, x1 = x0 + (w - 62 * U) * clamp(strike);
    for (const [pass, alpha, width, yo] of [[0, 0.85, 3.8, 0], [1, 0.28, 7, 3]]) {
      ctx.strokeStyle = rgba(pass === 0 ? GOLD : GOLD_LIGHT, alpha);
      ctx.lineWidth = width * U; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const px = lerp(x0, x1, i / 12), py = yo * U + Math.sin(i * 1.1 + 2) * 2.6 * U;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
