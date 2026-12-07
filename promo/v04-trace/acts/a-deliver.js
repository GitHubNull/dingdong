// acts/a-deliver.js — 留痕与收束：排查记录、天光、和解、落版。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { productFrame } from '../product-kit.js';
import { drawModuleIcon } from '../module-card.js';
import { MODULES, EVIDENCE } from '../timeline.js';
import { brandChars } from '../fx.js';
import { paperGrid, sticker, markerUnderline, GOLD } from '../fx-lab.js';
import { WORK, rightStage } from './stage.js';

function report(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 398.5, { freq: 2.4, damp: 0.8 });
  if (k <= 0.002) return;
  const w = 900, h = 560, x = WORK.cx - w / 2, y = 300;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.translate(0, (1 - k) * 26 * U);
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 16 * U;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.fillStyle = '#F7F4EC'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.12)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16 * U); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1F2937'; ctx.font = `600 ${26 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(COPY.evidence.title, x + 44 * U, y + 52 * U);
  ctx.fillStyle = '#6B7280'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
  ctx.fillText('evidence-2026-12-08.html · 本地保存', x + 44 * U, y + 82 * U);
  // 时间线
  COPY.evidence.rows.forEach((row, i) => {
    const ry = y + 130 * U + i * 46 * U;
    const rk = glide(seg(t, 400.0 + i * 0.35, 400.4 + i * 0.35));
    if (rk <= 0) return;
    ctx.globalAlpha = Math.min(1, k * 1.5) * rk;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(x + 54 * U, ry, 4 * U, 0, TAU); ctx.fill();
    if (i < COPY.evidence.rows.length - 1) {
      ctx.strokeStyle = 'rgba(201,164,92,0.35)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x + 54 * U, ry + 5); ctx.lineTo(x + 54 * U, ry + 41 * U); ctx.stroke();
    }
    ctx.fillStyle = '#4B5563'; ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(row, x + 76 * U, ry + 1 * U);
  });
  // 证据卡
  const cards = [
    ['修复前', `${EVIDENCE.applied} / ${EVIDENCE.burst}`, '重复核销', '#B91C1C'],
    ['修复后', `${EVIDENCE.safeOk} / ${EVIDENCE.burst}`, '核销一次', '#15803D'],
  ];
  cards.forEach(([title, value, note, color], i) => {
    const ck = spring(t - (414.0 + i * 0.2), { freq: 2.6, damp: 0.7 });
    if (ck <= 0.002) return;
    const cx0 = x + 500 * U + i * 190 * U;
    ctx.save();
    ctx.globalAlpha = Math.min(1, ck * 1.5);
    ctx.translate(0, (1 - ck) * 12 * U);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(cx0 - 86 * U, y + 146 * U, 172 * U, 190 * U, 12 * U); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.10)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(cx0 - 86 * U, y + 146 * U, 172 * U, 190 * U, 12 * U); ctx.stroke();
    ctx.fillStyle = '#6B7280'; ctx.font = `600 ${12 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(title, cx0, y + 178 * U);
    ctx.fillStyle = color; ctx.font = `700 ${34 * U}px Inter, sans-serif`;
    ctx.fillText(value, cx0, y + 240 * U);
    ctx.fillStyle = '#6B7280'; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(note, cx0, y + 276 * U);
    ctx.restore();
  });
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.fillStyle = '#4B5563'; ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(`券码 ${EVIDENCE.code} · 同一张券的多条核销记录`, x + 44 * U, y + h - 46 * U);
  // 已保存章
  const sk = spring(t - 420.0, { freq: 2.4, damp: 0.62 });
  if (sk > 0.002) {
    ctx.save();
    ctx.translate(x + w - 110 * U, y + h - 56 * U); ctx.rotate(-0.14);
    ctx.scale(1.2 - 0.2 * sk, 1.2 - 0.2 * sk); ctx.globalAlpha = Math.min(1, sk) * 0.9;
    ctx.strokeStyle = rgba(GOLD, 0.92); ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.roundRect(-66 * U, -18 * U, 132 * U, 36 * U, 6 * U); ctx.stroke();
    ctx.fillStyle = rgba(GOLD, 0.92); ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(COPY.evidence.report, 0, 1 * U);
    ctx.restore();
  }
  ctx.restore();
  // 天光
  const dk = glide(seg(t, 430.0, 438.0));
  if (dk > 0.01) {
    ctx.save();
    ctx.globalAlpha = dk * 0.35;
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, 'rgba(147,197,253,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1920, 1080);
    ctx.restore();
  }
}

function savedStamp(ctx, o) {
  const { t, U } = o;
  const k = spring(t - 458.0, { freq: 2.6, damp: 0.7 });
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.fillStyle = 'rgba(17,23,32,0.94)';
  ctx.beginPath(); ctx.roundRect(WORK.cx - 210, 172, 420, 48, 24); ctx.fill();
  ctx.strokeStyle = 'rgba(63,191,143,0.45)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(WORK.cx - 210, 172, 420, 48, 24); ctx.stroke();
  ctx.fillStyle = DARK.green;
  ctx.beginPath(); ctx.arc(WORK.cx - 184, 196, 5, 0, TAU); ctx.fill();
  ctx.fillStyle = DARK.txt; ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('本地工程 · 已保存 · 历史仍在', WORK.cx - 168, 197);
  ctx.restore();
}

export function deliverAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 505) { report(ctx, o); if (t >= 455) savedStamp(ctx, o); return; }
    if (t < 530) {
      productFrame(ctx, {
        cx: WORK.cx, cy: WORK.cy, w: WORK.w, title: '叮咚 · 历史', tabs: ['历史'], active: 0,
        img: imgs.couponHistory, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U,
      });
      savedStamp(ctx, o);
      return;
    }
    if (t >= 550) return;
    // 收束金句
    const k = glide(seg(t, 532.0, 533.0));
    if (k > 0.005) {
      ctx.save();
      ctx.globalAlpha = k;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E7EBF1'; ctx.font = `600 ${40 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.fillText(COPY.endcard.tagline, 960, 520);
      ctx.restore();
    }
    void paperGrid; void lerp;
  });
}

/** 白场落版：logo + 叮咚 + 副标 + 八图标 + 金贴纸。 */
export function drawEndcard(ctx, o) {
  const { t, U, imgs, audit, W, H } = o;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, '#F8FAFC'); g.addColorStop(1, '#EDF1F6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  paperGrid(ctx, W, H, 0.05);
  const enter = spring(t - 550.2, { freq: 1.8, damp: 0.95 });
  const size = 190 * U, cx = 960, cy = 300 + (1 - enter) * 24;
  ctx.globalAlpha = Math.min(1, enter);
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 44 * U; ctx.shadowOffsetY = 22 * U;
  ctx.drawImage(imgs.logo, cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
  if (audit) audit.push({ x: cx - size / 2, y: cy - size / 2, w: size, h: size });
  brandChars(ctx, COPY.endcard.brand, t, 550.8, { cx, baseline: 512 * U, size: 96 * U, U });
  const uk = seg(t, 551.4, 551.9);
  if (uk > 0) markerUnderline(ctx, { x: cx - 140 * U, y: 542 * U, w: 280 * U, k: uk, U, seed: 12 });
  const kb = glide(seg(t, 551.2, 551.8));
  ctx.globalAlpha = kb;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${30 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.fillText(COPY.endcard.sub, cx, 592 * U + (1 - kb) * 10);
  ctx.font = `400 ${20 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#6B7280';
  ctx.letterSpacing = '2px';
  ctx.fillText(COPY.endcard.meta, cx, 636 * U + (1 - kb) * 12);
  ctx.letterSpacing = '0px';
  const rowAt = 552.2;
  const SHORT = { plugin: 'WS / Mock / 会话' };
  MODULES.forEach((mod, i) => {
    const k = spring(t - (rowAt + i * 0.05), { freq: 2.6, damp: 0.7 });
    if (k <= 0.002) return;
    const gx = 960 + (i - 3.5) * 158 * U;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.translate(0, (1 - k) * 10 * U);
    drawModuleIcon(ctx, mod.icon, gx, 712 * U, 44 * U, GOLD);
    ctx.fillStyle = '#6B7280'; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(SHORT[mod.id] || mod.name, gx, 754 * U);
    ctx.restore();
  });
  ctx.globalAlpha = glide(seg(t, 553.4, 554.0));
  ctx.font = `400 ${22 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.textAlign = 'center';
  ctx.fillText(COPY.endcard.line1, cx, 800 * U);
  ctx.font = `600 ${24 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#8A6D3B';
  ctx.fillText(COPY.endcard.tagline, cx, 856 * U);
  ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = 'rgba(107,114,128,0.8)';
  ctx.fillText(COPY.disclaimer, cx, 1006 * U);
  sticker(ctx, { text: COPY.endcard.sticker, x: 1480, y: 540, k: spring(t - 551.0, { freq: 2.8, damp: 0.6 }), U, size: 26, rot: 0.035 });
  ctx.restore();
  void pulse;
}
