// acts/a-repeater-hammer.js — A3 重放/对比 / A4 批量攻击 / A5 越权。
import { seg, lerp, spring, glide, pulse, rgba, TAU } from '../motion.js';
import { COPY } from '../copy.js';
import { DARK } from '../screenworld.js';
import { productFrame, burpIntruder } from '../product-kit.js';
import { painTag } from '../burp-kit.js';
import { sticker, conclCard, GOLD } from '../fx-lab.js';
import { drawAuthzBoard } from '../authz-kit.js';
import { rightStage } from './stage.js';

const CX = 1250, CY = 545;

function grayWindow(ctx, o, title) {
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
  ctx.fillText(title, x + w / 2, y + 21 * U);
  ctx.restore();
  return { x: x + 16 * U, y: y + 52 * U, w: w - 32 * U, h: h - 68 * U };
}

function repeaterChars(ctx, o) {
  const { t, U } = o;
  const box = grayWindow(ctx, { x: CX - 480, y: 150, w: 960, h: 620, U, k: spring(t - 95.8, { freq: 2.6, damp: 0.76 }) }, 'Repeater');
  if (!box) return;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const k = glide(seg(t, 95.8 + i * 0.03, 96.2 + i * 0.03));
    if (k <= 0) continue;
    const col = i % 6, row = Math.floor(i / 6);
    const tx = box.x + col * (box.w / 6) + 4, ty = box.y + row * 44;
    const flash = i === 3 || i === 7 || i === 10 ? pulse(t, 99.0 + (i % 3) * 0.08, 0.5) : 0;
    ctx.globalAlpha = k;
    ctx.fillStyle = flash > 0.05 ? `rgba(220,38,38,${0.12 + 0.2 * Math.min(1, flash)})` : 'rgba(55,65,81,0.10)';
    ctx.beginPath(); ctx.roundRect(tx, ty, box.w / 6 - 8, 34, 6); ctx.fill();
    ctx.fillStyle = '#374151'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
    ctx.fillText(`Repeater ${i + 1}`, tx + 10, ty + 17);
  }
  // 内容骨架
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(55,65,81,0.08)';
    ctx.beginPath(); ctx.roundRect(box.x, box.y + 100 + i * 34, box.w * (0.5 + 0.4 * ((i * 7) % 10) / 10), 12, 4); ctx.fill();
  }
  ctx.restore();
}

export function repeaterAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 103.8) repeaterChars(ctx, o);
    else {
      productFrame(ctx, {
        cx: CX, cy: CY + 20, w: 1050, title: '叮咚 · 重放', tabs: ['历史', '拦截', '重放'], active: 2,
        img: imgs.repeater, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: undefined,
      });
      sticker(ctx, { text: COPY.acts.repeater.sticker, x: 1480, y: 262, k: spring(t - 107.0, { freq: 2.8, damp: 0.6 }), U, size: 24, rot: 0.025 });
      conclCard(ctx, { x: 1300, y: 900, k: spring(t - 112.0, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.repeater.concl });
    }
  });
  painTag(ctx, {
    x: 1250, y: 838, text: `Burp：${COPY.acts.repeater.pain}`,
    k: spring(t - 96.2, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 97.9, 98.3), fade: glide(seg(t, 99.4, 100.0)), U,
  });
}

export function attackAct(ctx, o) {
  const { t, U, imgs, frost, cam, audit, W, H } = o;
  rightStage(ctx, o, () => {
    if (t < 139.8) {
      const k = spring(t - 133.2, { freq: 2.6, damp: 0.76 });
      burpIntruder(ctx, { x: CX - 520, y: 190, w: 1040, h: 430, t, k, U });
      return;
    }
    productFrame(ctx, {
      cx: CX, cy: CY + 4, w: 1050, title: '叮咚 · 攻击', tabs: ['历史', '拦截', '重放', '攻击'], active: 3,
      img: imgs.intruder, crop: [0, 0, 1440, 900], t, frost, cam, audit, W, H, U, id: 'attack',
    });
    // 四模式 chips
    COPY.acts.attack.chips.forEach((label, i) => {
      const k = spring(t - (143.6 + i * 0.15), { freq: 2.8, damp: 0.66 });
      if (k <= 0.002) return;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.font = `600 ${14 * U}px Inter, sans-serif`;
      const bw = ctx.measureText(label).width + 30 * U;
      const bx = 760 + i * 236 - 100;
      ctx.fillStyle = 'rgba(59,130,246,0.14)';
      ctx.beginPath(); ctx.roundRect(bx, 966, bw, 38, 19); ctx.fill();
      ctx.fillStyle = DARK.blue2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw / 2, 985);
      ctx.restore();
    });
    // 载荷流水线卡
    const ck = spring(t - 147.0, { freq: 2.5, damp: 0.7 });
    if (ck > 0.002) {
      ctx.save();
      ctx.translate(902, 252 + (1 - ck) * 30); ctx.globalAlpha = Math.min(1, ck * 1.5);
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 22 * U; ctx.shadowOffsetY = 10 * U;
      ctx.beginPath(); ctx.roundRect(-178, -96, 356, 192, 14); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(15,23,42,0.1)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(-178, -96, 356, 192, 14); ctx.stroke();
      ctx.fillStyle = '#111827'; ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(COPY.acts.attack.chain ? '载荷流水线' : '', -158, -72);
      COPY.acts.attack.chain.forEach((row, i) => {
        const ry = -30 + i * 40;
        ctx.fillStyle = rgba(GOLD, 0.9);
        ctx.beginPath(); ctx.arc(-158, ry, 4, 0, TAU); ctx.fill();
        ctx.fillStyle = '#374151'; ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`;
        ctx.fillText(row, -144, ry + 1);
        if (i < 2) {
          ctx.strokeStyle = rgba(GOLD, 0.5); ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(-158, ry + 5); ctx.lineTo(-158, ry + 35); ctx.stroke();
        }
      });
      ctx.restore();
    }
    conclCard(ctx, { x: 1300, y: 900, k: spring(t - 155.6, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.attack.concl });
  });
  painTag(ctx, {
    x: 1250, y: 118, text: `Burp：${COPY.acts.attack.pain}`,
    k: spring(t - 130.2, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 132.7, 133.1), fade: glide(seg(t, 134.0, 134.6)), U,
  });
}

function manualMatrix(ctx, o) {
  const { t, U } = o;
  const box = grayWindow(ctx, { x: CX - 520, y: 168, w: 1040, h: 540, U, k: spring(t - 172.0, { freq: 2.6, damp: 0.76 }) }, '授权矩阵 · 表格');
  if (!box) return;
  const M = COPY.authzMatrix;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const cols = [0, 0.46, 0.64, 0.82];
  M.header.forEach((h, i) => {
    ctx.fillStyle = '#6B7280'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(h, box.x + cols[i] * box.w, box.y + 16);
  });
  M.rows.forEach((row, r) => {
    const ry = box.y + 60 + r * 78;
    ctx.fillStyle = r % 2 ? 'rgba(55,65,81,0.04)' : 'rgba(55,65,81,0.07)';
    ctx.fillRect(box.x - 6, ry - 30, box.w + 12, 62);
    ctx.fillStyle = '#374151'; ctx.font = `400 ${14 * U}px Inter, sans-serif`;
    ctx.fillText(row, box.x + 4, ry);
    // 勾选（6 个，176s 起逐个）
    for (let c = 0; c < 3; c++) {
      if ((r + c) % 2 === 0) continue;
      const idx = r * 3 + c;
      const k = seg(t, 176.0 + (idx % 6) * 0.4, 176.2 + (idx % 6) * 0.4);
      if (k <= 0) continue;
      const cx0 = box.x + cols[c + 1] * box.w + 14, cy0 = ry;
      ctx.fillStyle = `rgba(59,130,246,${0.16 * k})`;
      ctx.beginPath(); ctx.arc(cx0, cy0, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(37,99,235,${k})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx0 - 4, cy0); ctx.lineTo(cx0 - 1, cy0 + 3.5); ctx.lineTo(cx0 + 5, cy0 - 4); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(107,114,128,0.5)'; ctx.font = `400 ${13 * U}px Inter, sans-serif`;
    ctx.textAlign = 'right'; ctx.fillText('—', box.x + box.w - 8, ry);
    ctx.textAlign = 'left';
  });
  if (t > 179.0) {
    ctx.fillStyle = '#B91C1C'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText('判决：靠肉眼', box.x + box.w - 190, box.y + box.h - 18);
  }
  ctx.restore();
}

export function authzAct(ctx, o) {
  const { t, U } = o;
  rightStage(ctx, o, () => {
    if (t < 181.0) { manualMatrix(ctx, o); return; }
    drawAuthzBoard(ctx, { cx: CX, cy: 560, w: 1060, t, U, timeShift: 70 - 181 });
    conclCard(ctx, { x: 1300, y: 900, k: spring(t - 193.0, { freq: 2.6, damp: 0.7 }), U, text: COPY.acts.authz.concl });
  });
  painTag(ctx, {
    x: 1250, y: 120, text: `Burp：${COPY.acts.authz.pain}`,
    k: spring(t - 170.8, { freq: 2.8, damp: 0.66 }),
    strike: seg(t, 179.2, 179.6), fade: glide(seg(t, 180.4, 181.0)), U,
  });
}
