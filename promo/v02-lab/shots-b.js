// shots-b.js — v02 后六镜：attack / authz / hammer / phone / link / endcard。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { LAYOUT, RINGS } from './scene-motion.js';
import { FONT, COLORS, shotCard, glassPanel, chip, rr } from './scene-kit.js';
import { brandChars, eyebrow } from './fx.js';
import {
  GOLD, GOLD_LIGHT, sticker, markerUnderline, chapterStamp, conclCard, flowDots, bellRipple,
} from './fx-lab.js';
import { drawAuthzBoard } from './authz-kit.js';
import { drawPhone, drawQrPopup, PHONE_SCREENS } from './phone-kit.js';
import { painTag } from './burp-kit.js';

const ks = (t, at, freq = 2.6, damp = 0.7) => spring(t - at, { freq, damp });

/** 每回合开场的「忍点」标签：出现 → 2.1s 被金笔划掉 → 4s 前淡出。 */
const roundPain = (ctx, o, key) => {
  const { t, shot, U, ox, oy } = o;
  const R = COPY.rounds[key];
  painTag(ctx, {
    x: 1080 + ox, y: 148 + oy, text: R.pain,
    k: ks(t, shot.t0 + 0.12, 2.8, 0.66),
    strike: seg(t, shot.t0 + 2.1, shot.t0 + 2.55),
    fade: glide(seg(t, shot.t0 + 3.3, shot.t0 + 4.0)),
    U,
  });
};

function whiteMiniCard(ctx, { cx, cy, w, h, k, U, title, rows }) {
  if (k <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy + (1 - k) * 40);
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 24 * U; ctx.shadowOffsetY = 12 * U;
  rr(ctx, -w / 2, -h / 2, w, h, 16 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.08)'; ctx.lineWidth = 1; rr(ctx, -w / 2, -h / 2, w, h, 16 * U); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = FONT(600, 15 * U); ctx.fillStyle = COLORS.ink;
  ctx.fillText(title, -w / 2 + 20 * U, -h / 2 + 26 * U);
  rows.forEach((label, i) => {
    const y = -h / 2 + 62 * U + i * 40 * U;
    ctx.fillStyle = rgba(GOLD, 0.9);
    ctx.beginPath(); ctx.arc(-w / 2 + 26 * U, y, 4 * U, 0, TAU); ctx.fill();
    ctx.fillStyle = COLORS.body; ctx.font = FONT(400, 13 * U);
    ctx.fillText(label, -w / 2 + 40 * U, y + 1 * U);
    if (i < rows.length - 1) {
      ctx.strokeStyle = rgba(GOLD, 0.5); ctx.lineWidth = 1.4 * U;
      ctx.beginPath(); ctx.moveTo(-w / 2 + 26 * U, y + 5 * U); ctx.lineTo(-w / 2 + 26 * U, y + 35 * U); ctx.stroke();
    }
  });
  ctx.restore();
}

// ── 第 4 忍 攻击 ──
export function attackScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  roundPain(ctx, o, 'attack');
  const L = LAYOUT.attack;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, id: 'attack', img: imgs.intruder, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.attack });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 55.2, 3.0, 0.6), U, main: COPY.rounds.attack.stamp, sub: COPY.rounds.attack.label, rot: -0.04 });
  COPY.rounds.attack.chips.forEach((label, i) => {
    chip(ctx, 1668 + ox, (566 + i * 92) + oy, 372, 70, label, ks(t, 60.2 + i * 0.15, 2.8, 0.66) * 0.96, U, frost, cam, W, H);
  });
  whiteMiniCard(ctx, { cx: 428 + ox, cy: 336 + oy, w: 360, h: 202, k: ks(t, 63.5, 2.5, 0.7), U, title: COPY.rounds.attack.chipTitle, rows: COPY.attackChain });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 65.8, 2.6, 0.7), U, text: COPY.rounds.attack.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 68.4, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}

// ── 第 5 忍 权限测试（示意板） ──
export function authzScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, audit, W, H } = o;
  roundPain(ctx, o, 'authz');
  drawAuthzBoard(ctx, { cx: 960 + ox, cy: 650 + oy, w: 1200, t, U, audit, cam, W, H });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 70.2, 3.0, 0.6), U, main: COPY.rounds.authz.stamp, sub: COPY.rounds.authz.label, rot: -0.04 });
  COPY.rounds.authz.chips.forEach((label, i) => {
    chip(ctx, (360 + i * 408) + ox, 992 + oy, 368, 62, label, ks(t, 72.5 + i * 0.18, 2.8, 0.66) * 0.96, U, frost, cam, W, H);
  });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 79.6, 2.6, 0.7), U, text: COPY.rounds.authz.concl });
  chapterStamp(ctx, { x: 1630 + ox, y: 966 + oy, k: ks(t, 81.2, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}

// ── 第 6 忍 并发测试：截图 + VU 仪表/实时结果面板 ──
function hammerPanel(ctx, { cx, cy, w, h, t, U, frost, cam, W, H }) {
  const box = glassPanel(ctx, cx, cy, w, h, U, frost, cam, W, H);
  const x = box.x, y = box.y;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = FONT(600, 15 * U); ctx.fillStyle = COLORS.mute;
  ctx.fillText(COPY.rounds.hammer.panelTitle, x + 28 * U, y + 30 * U);
  // 仪表
  const gx = x + w * 0.30, gy = y + 150 * U, r = 78 * U;
  ctx.strokeStyle = 'rgba(17,24,39,0.1)'; ctx.lineWidth = 10 * U; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  const load = clamp(0.55 + 0.35 * Math.sin(t * 1.7) + 0.1 * Math.sin(t * 5.3));
  const g = ctx.createLinearGradient(gx - r, 0, gx + r, 0);
  g.addColorStop(0, '#93C5FD'); g.addColorStop(1, '#2563EB');
  ctx.strokeStyle = g;
  ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * load)); ctx.stroke();
  const ang = Math.PI * (1.15 + 0.7 * load);
  ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 3 * U;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ang) * (r - 14 * U), gy + Math.sin(ang) * (r - 14 * U)); ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath(); ctx.arc(gx, gy, 6 * U, 0, TAU); ctx.fill();
  ctx.font = FONT(600, 40 * U); ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(900 + (t - 82.5) * 42)} RPS`, gx, gy + 64 * U);
  // 迷你折线
  const lx = x + w * 0.55, ly0 = y + 90 * U, lw = w * 0.38, lh = 120 * U;
  ctx.strokeStyle = 'rgba(37,99,235,0.85)'; ctx.lineWidth = 2.6 * U; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const px = lx + (i / 24) * lw;
    const py = ly0 + lh - (0.25 + 0.6 * clamp((t - 82.5) / 10) * (0.6 + 0.4 * hash(i, 7)) ) * lh;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(37,99,235,0.08)';
  ctx.lineTo(lx + lw, ly0 + lh); ctx.lineTo(lx, ly0 + lh); ctx.closePath(); ctx.fill();
  // 结果行
  const rows = ['GET /api/feed/next', 'POST /api/coupon/receive', 'GET /api/user/list'];
  rows.forEach((label, i) => {
    const ry = y + 250 * U + i * 46 * U;
    const w0 = Math.round(760 + 380 * hash(i + Math.floor(t * 2), 11));
    ctx.font = FONT(400, 12.5 * U); ctx.fillStyle = COLORS.body; ctx.textAlign = 'left';
    ctx.fillText(label, x + 28 * U, ry);
    ctx.fillStyle = rgba('#16A34A', 0.12);
    rr(ctx, x + w - 196 * U, ry - 12 * U, 52 * U, 24 * U, 12 * U); ctx.fill();
    ctx.fillStyle = '#15803D'; ctx.font = FONT(600, 11 * U); ctx.textAlign = 'center';
    ctx.fillText('200', x + w - 170 * U, ry + 1 * U);
    ctx.fillStyle = COLORS.mute; ctx.font = FONT(400, 11.5 * U); ctx.textAlign = 'right';
    ctx.fillText(`${w0} B · ${(5 + (w0 % 40) / 10).toFixed(1)} ms`, x + w - 28 * U, ry);
  });
  ctx.restore();
}

export function hammerScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  roundPain(ctx, o, 'hammer');
  const L = LAYOUT.hammer;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, img: imgs.hammer, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w });
  hammerPanel(ctx, { cx: 1510 + ox, cy: 620 + oy, w: 580, h: 470, t, U, frost, cam, W, H });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 82.7, 3.0, 0.6), U, main: COPY.rounds.hammer.stamp, sub: COPY.rounds.hammer.label, rot: -0.04 });
  COPY.rounds.hammer.chips.forEach((label, i) => {
    chip(ctx, (360 + i * 330) + ox, 1000 + oy, 300, 62, label, ks(t, 84.6 + i * 0.16, 2.8, 0.66) * 0.96, U, frost, cam, W, H);
  });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 91.8, 2.6, 0.7), U, text: COPY.rounds.hammer.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 94.2, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}

// ── 第 7 忍 手机：桌面弹窗 + 手机三屏 ──
export function phoneScene(ctx, o) {
  const { t, U, ox, oy, cam, audit, W, H } = o;
  roundPain(ctx, o, 'phone');
  drawQrPopup(ctx, { cx: 672 + ox, cy: 645 + oy, w: 700, t, U });
  flowDots(ctx, { from: [1000 + ox, 560 + oy], to: [1398 + ox, 430 + oy], t, at: 95.9, U, dur: 1.5, dots: 5, bend: -0.3 });
  drawPhone(ctx, { cx: 1432 + ox, cy: 606 + oy, w: 356, t, U, cam, audit, W, H });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 95.2, 3.0, 0.6), U, main: COPY.rounds.phone.stamp, sub: COPY.rounds.phone.label, rot: -0.04 });
  conclCard(ctx, { x: 700 + ox, y: 214 + oy, k: ks(t, 102.0, 2.6, 0.7), U, text: COPY.rounds.phone.concl });
}

// ── 联动实验：手机 → 桌面历史 ──
function methodPill(ctx, x, y, method, U) {
  const col = method === 'POST' ? '#0EA5E9' : '#2563EB';
  ctx.font = FONT(600, 11 * U);
  const w = Math.max(42, ctx.measureText(method).width + 18 * U);
  rr(ctx, x, y, w, 22 * U, 5 * U); ctx.fillStyle = rgba(col, 0.1); ctx.fill();
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(method, x + w / 2, y + 11.5 * U);
  return w;
}

function historyCard(ctx, { cx, cy, w, h, t, U, frost, cam, W, H }) {
  const box = glassPanel(ctx, cx, cy, w, h, U, frost, cam, W, H);
  const x = box.x, y = box.y, pad = 24 * U;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = FONT(600, 15 * U); ctx.fillStyle = COLORS.mute;
  ctx.fillText(COPY.link.listTitle, x + pad, y + 26 * U);
  const rows = COPY.link.rows.slice(0, 5);
  const newRows = [['GET', '/api/app/bootstrap'], ['POST', '/api/feed/report'], ['GET', '/api/user/me']];
  const flashes = [104.2, 105.4, 106.6];
  // 顶部实时新行（手机请求流入占 3 个固定槽位）
  newRows.forEach(([method, path], i) => {
    const at = flashes[i];
    const k = glide(seg(t, at, at + 0.35));
    if (k <= 0) return;
    const ry = y + 84 * U + i * 44 * U - (1 - k) * 26 * U;
    const p = pulse(t, at + 0.05, 0.5);
    ctx.save();
    ctx.globalAlpha = k;
    if (p > 0.02) { ctx.fillStyle = rgba('#2563EB', 0.06 * Math.min(1, p)); ctx.fillRect(x + 10 * U, ry - 16 * U, w - 20 * U, 34 * U); }
    const mw = methodPill(ctx, x + pad, ry - 11 * U, method, U);
    ctx.fillStyle = COLORS.ink; ctx.font = FONT(400, 12.5 * U); ctx.textAlign = 'left';
    ctx.fillText(path, x + pad + mw + 14 * U, ry);
    ctx.fillStyle = '#15803D'; ctx.font = FONT(600, 11.5 * U); ctx.textAlign = 'right';
    ctx.fillText('200', x + w - pad, ry);
    ctx.restore();
  });
  // 分隔线 + 历史静态行
  ctx.strokeStyle = 'rgba(15,23,42,0.07)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + pad, y + 216 * U); ctx.lineTo(x + w - pad, y + 216 * U); ctx.stroke();
  rows.forEach(([method, path, status], i) => {
    const ry = y + 248 * U + i * 48 * U;
    const mw = methodPill(ctx, x + pad, ry - 11 * U, method, U);
    ctx.fillStyle = COLORS.body; ctx.font = FONT(400, 12.5 * U); ctx.textAlign = 'left';
    ctx.fillText(path, x + pad + mw + 14 * U, ry);
    ctx.fillStyle = status === '302' ? '#475569' : '#15803D';
    ctx.font = FONT(600, 11.5 * U); ctx.textAlign = 'right';
    ctx.fillText(status, x + w - pad, ry);
    if (i < rows.length - 1) { ctx.strokeStyle = 'rgba(15,23,42,0.05)'; ctx.beginPath(); ctx.moveTo(x + pad, ry + 24 * U); ctx.lineTo(x + w - pad, ry + 24 * U); ctx.stroke(); }
  });
  ctx.restore();
}

export function linkScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, audit, W, H } = o;
  drawPhone(ctx, { cx: 352 + ox, cy: 648 + oy, w: 276, t: 110.5, U, cam, audit, W, H });
  historyCard(ctx, { cx: 1258 + ox, cy: 628 + oy, w: 1030, h: 500, t, U, frost, cam, W, H });
  eyebrow(ctx, COPY.link.eyebrow, t, 102.7, { x: 762 + ox, y: 322 + oy, size: 24 * U });
  flowDots(ctx, { from: [500 + ox, 560 + oy], to: [790 + ox, 600 + oy], t, at: 103.2, U, dur: 2.4, dots: 5, bend: 0.3, seed: 8, guide: true });
  sticker(ctx, { text: COPY.link.sticker, x: 470 + ox, y: 1000 + oy, k: ks(t, 105.2, 2.8, 0.6), U, size: 25, rot: -0.025 });
  COPY.link.chips.forEach((label, i) => {
    const k = ks(t, 108.2 + i * 0.14, 2.8, 0.6);
    chip(ctx, (1110 + i * 196) + ox, 980 + oy, 184, 62, label, k * 0.96, U, frost, cam, W, H);
  });
  chapterStamp(ctx, { x: 1596 + ox, y: 300 + oy, k: ks(t, 110.0, 2.4, 0.55), U, main: COPY.link.stamp, sub: null, rot: 0.06, big: true });
}

// ── 落版 ──
export function endcardScene(ctx, o) {
  const { t, shot, U, imgs, cam, W, H, audit } = o;
  ctx.save();
  ctx.font = FONT(600, 640 * U); ctx.fillStyle = 'rgba(37,99,235,0.045)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('叮', 88 * U, 1000 * U);
  ctx.restore();
  const enter = spring(t - (shot.t0 + 0.06), { freq: 1.6, damp: 0.95 });
  const float = 5 * Math.sin(TAU * (t - shot.t0) / 5.5);
  const s = lerp(0.92, 1, enter), size = 224 * U;
  const cx = 960, cy = 368 + float + (1 - enter) * 26;
  ctx.save();
  ctx.globalAlpha = Math.min(1, enter);
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 50 * U; ctx.shadowOffsetY = 26 * U;
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.drawImage(imgs.logo, -size / 2, -size / 2, size, size);
  ctx.restore();
  if (audit) audit.push({ x: cx - size / 2, y: cy - size / 2, w: size, h: size });
  brandChars(ctx, COPY.endcard.brand, t, shot.t0 + 0.25, { cx: W / 2, baseline: 612 * U, size: 96 * U, U });
  const ck = seg(t, 113.9, 114.4);
  if (ck > 0) markerUnderline(ctx, { x: W / 2 - 140 * U, y: 646 * U, w: 280 * U, k: ck, U, seed: 12 });
  const kb = glide(seg(t, shot.t0 + 0.55, shot.t0 + 1.05));
  ctx.save();
  ctx.globalAlpha = kb;
  ctx.font = FONT(400, 30 * U); ctx.fillStyle = COLORS.body; ctx.textAlign = 'center';
  ctx.fillText(COPY.endcard.sub, W / 2, 672 * U + (1 - kb) * 12 * U);
  ctx.font = FONT(400, 20 * U); ctx.fillStyle = COLORS.mute;
  ctx.letterSpacing = '2px';
  ctx.fillText(COPY.endcard.meta, W / 2, 716 * U + (1 - kb) * 14 * U);
  ctx.letterSpacing = '0px';
  ctx.restore();
  // 插件时代的替代品：会话 / Mock / WebSocket / 编解码 / 比较 / 插件
  const ck2 = glide(seg(t, 113.5, 114.1));
  if (ck2 > 0) {
    ctx.save();
    ctx.globalAlpha = ck2;
    ctx.font = FONT(600, 17 * U);
    const items = COPY.endcard.chips;
    let total = 0;
    const ws = items.map(c => { const w = ctx.measureText(c).width + 30 * U; total += w + 10 * U; return w; });
    let cx0 = W / 2 - (total - 10 * U) / 2;
    const cy0 = 790 * U;
    items.forEach((c, i) => {
      rr(ctx, cx0, cy0 - 15 * U, ws[i], 30 * U, 15 * U); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.12)'; ctx.lineWidth = 1;
      rr(ctx, cx0, cy0 - 15 * U, ws[i], 30 * U, 15 * U); ctx.stroke();
      ctx.fillStyle = '#374151'; ctx.font = FONT(600, 17 * U);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c, cx0 + ws[i] / 2, cy0 + 1 * U);
      cx0 += ws[i] + 10 * U;
    });
    ctx.restore();
  }
  sticker(ctx, { text: COPY.endcard.sticker, x: 1512, y: 800, k: ks(t, 114.0, 2.8, 0.6), U, size: 28, rot: 0.04 });
  bellRipple(ctx, { x: cx, y: cy, t, at: 114.8, U });
}
