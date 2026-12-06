// shots-a.js — v02 前五镜：pain / title / capture / intercept / repeater。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { LAYOUT, RINGS } from './scene-motion.js';
import { FONT, COLORS, shotCard, chip, rr } from './scene-kit.js';
import { charTitle, eyebrow, brackets, scanBand } from './fx.js';
import {
  GOLD, GOLD_LIGHT, sticker, markerCircle, markerArrow, chapterStamp, conclCard, handQuestion,
} from './fx-lab.js';

const ks = (t, at, freq = 2.6, damp = 0.7) => spring(t - at, { freq, damp });

function whiteToolCard(ctx, o) {
  const { cx, cy, w, h, U, rot, label, appear } = o;
  if (appear <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot * appear);
  const s = 0.7 + 0.3 * appear;
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, appear * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.14)'; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 14 * U;
  rr(ctx, -w / 2, -h / 2, w, h, 18 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.1)'; ctx.lineWidth = 1.2 * U;
  rr(ctx, -w / 2, -h / 2, w, h, 18 * U); ctx.stroke();
  // 窗口点
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(17,24,39,0.14)';
    ctx.beginPath(); ctx.arc(-w / 2 + (18 + i * 13) * U, -h / 2 + 16 * U, 3.2 * U, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(15,23,42,0.06)';
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 30 * U); ctx.lineTo(w / 2, -h / 2 + 30 * U); ctx.stroke();
  ctx.fillStyle = 'rgba(17,24,39,0.72)'; ctx.font = FONT(600, 26 * U);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 10 * U);
  ctx.restore();
}

// ── 痛点：四张工具窗口 + 金手绘乱线 + 大问号 + 连环盖章 ──
export function painScene(ctx, o) {
  const { t, U, ox, oy } = o;
  const cards = [
    { cx: 650, cy: 400, rot: -0.035 }, { cx: 1240, cy: 380, rot: 0.028 },
    { cx: 700, cy: 760, rot: 0.024 }, { cx: 1260, cy: 770, rot: -0.026 },
  ];
  cards.forEach((c, i) => {
    const k = ks(t, 0.85 + i * 0.15, 2.4, 0.75);
    whiteToolCard(ctx, { cx: c.cx + ox, cy: c.cy + oy, w: 250, h: 168, U, rot: c.rot, label: COPY.pain.cards[i], appear: k });
  });
  // 乱线：卡与卡之间的手绘箭头
  const links = [[0, 1, 2.3], [0, 2, 3.0], [1, 3, 3.7], [2, 3, 4.3]];
  for (const [a, b, at] of links) {
    const k = seg(t, at, at + 0.7);
    if (k <= 0) continue;
    markerArrow(ctx, { x1: cards[a].cx + ox, y1: cards[a].cy + oy, x2: cards[b].cx + ox, y2: cards[b].cy + oy, k, U, bend: (a + b) % 2 ? 0.22 : -0.22, seed: 20 + a * 3 + b });
  }
  handQuestion(ctx, { x: 962 + ox, y: 575 + oy, k: seg(t, 2.35, 2.9), U });
  sticker(ctx, { text: COPY.pain.sticker, x: 960 + ox, y: 196 + oy, k: ks(t, 1.6, 2.8, 0.6), U, size: 34, rot: -0.022 });
  COPY.pain.stamps.forEach((label, i) => {
    const at = [3.2, 5.2, 7.2, 9.2][i];
    const k = ks(t, at, 3.0, 0.62);
    if (k <= 0.002) return;
    chapterStamp(ctx, { x: cards[i].cx - 24 + ox, y: cards[i].cy + 26 + oy, k, U, main: label, sub: null, rot: -0.05 + i * 0.02 });
  });
  const lk = ks(t, 10.6, 2.6, 0.6);
  chapterStamp(ctx, { x: 960 + ox, y: 930 + oy, k: lk, U, main: COPY.pain.last, sub: null, rot: -0.03, big: true });
}

// ── 立项：网格实验纸 + 大标题 + 「实验」圈注 + 立项批准章 ──
export function titleScene(ctx, o) {
  const { t, U, ox, oy } = o;
  const text = COPY.title.title, size = 78 * U;
  ctx.save();
  ctx.font = `600 ${size}px Inter, NotoSansSC, sans-serif`;
  const widths = Array.from(text).map(c => ctx.measureText(c).width);
  ctx.restore();
  const total = widths.reduce((a, b) => a + b, 0);
  const x0 = 960 - total / 2 + ox, baseline = 500 + oy;
  const ek = glide(seg(t, 12.7, 13.25));
  ctx.save();
  ctx.globalAlpha = ek;
  ctx.font = `600 ${24 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillStyle = rgba(GOLD, 0.95);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = `${lerp(10, 3, ek)}px`;
  ctx.fillText(COPY.title.eyebrow, 960 + ox, 330 + (1 - ek) * 10 + oy);
  ctx.letterSpacing = '0px';
  ctx.restore();
  charTitle(ctx, text, t, 12.85, { x: 960 + ox, baseline, size, align: 'center', color: COLORS.ink });
  // 圈注「实验」两字
  const ck = seg(t, 14.2, 14.9);
  if (ck > 0) {
    let sx = x0;
    for (let i = 0; i < 10; i++) sx += widths[i];
    const w2 = widths[10] + widths[11];
    markerCircle(ctx, { x: sx + w2 / 2, y: baseline - size * 0.32, w: w2 + 46 * U, h: size * 1.02, k: ck, U, seed: 31 });
  }
  const nk = glide(seg(t, 14.8, 15.25));
  ctx.save();
  ctx.globalAlpha = nk;
  ctx.font = FONT(400, 22 * U); ctx.fillStyle = COLORS.mute;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.title.note, 960 + ox, 610 + (1 - nk) * 12 + oy);
  ctx.restore();
  chapterStamp(ctx, { x: 385 + ox, y: 815 + oy, k: ks(t, 15.0, 2.9, 0.6), U, main: COPY.title.stamp, sub: null, rot: -0.05, big: true });
}

// ── 第 1 回合 抓包 ──
export function captureScene(ctx, o) {
  const { t, shot, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  const L = LAYOUT.capture;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, id: 'capture', img: imgs.capture, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.capture });
  const ch = (L.w * L.crop[3]) / L.crop[2];
  const rect = { x: L.cx + ox - L.w / 2, y: L.cy + oy - ch / 2, w: L.w, h: ch };
  brackets(ctx, rect, t, shot.t0 + 1.0, U);
  scanBand(ctx, rect, t, shot.t0 + 1.25, U);
  // 监听小卡（traffic）
  const mk = ks(t, 22.5, 2.5, 0.72);
  if (mk > 0.002) {
    const M = L.mini;
    shotCard(ctx, { ...common, img: imgs.traffic, crop: M.crop, cx: M.cx + ox, cy: M.cy + oy + (1 - mk) * 60, w: M.w });
    ctx.save();
    ctx.globalAlpha = Math.min(1, mk * 1.4);
    ctx.font = FONT(400, 18 * U); ctx.fillStyle = COLORS.mute; ctx.textAlign = 'center';
    ctx.fillText(COPY.rounds.capture.mini, M.cx + ox, M.cy + 344 + oy);
    ctx.restore();
  }
  // WebSocket 芯片
  const wk = ks(t, 26.5, 2.8, 0.66);
  chip(ctx, 332 + ox, 886 + oy, 300, 96, COPY.rounds.capture.chips[2], wk, U, frost, cam, W, H);
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 17.8, 3.0, 0.6), U, main: COPY.rounds.capture.stamp, sub: COPY.rounds.capture.label, rot: -0.04 });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 27.6, 2.6, 0.7), U, text: COPY.rounds.capture.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 29.2, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
  // 抓包方式小芯片（HTTP / HTTPS）
  [COPY.rounds.capture.chips[0], COPY.rounds.capture.chips[1]].forEach((label, i) => {
    const k = ks(t, 18.9 + i * 0.15, 2.8, 0.68);
    chip(ctx, 330 + ox + i * 250, 760 + oy, 200, 82, label, k * 0.96, U, frost, cam, W, H);
  });
}

// ── 第 2 回合 拦截 ──
export function interceptScene(ctx, o) {
  const { t, shot, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  const L = LAYOUT.intercept;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, id: 'intercept', img: imgs.intercept, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.intercept });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 30.2, 3.0, 0.6), U, main: COPY.rounds.intercept.stamp, sub: COPY.rounds.intercept.label, rot: -0.04 });
  sticker(ctx, { text: COPY.rounds.intercept.sticker, x: 420 + ox, y: 310 + oy, k: ks(t, 33.6, 2.8, 0.6), U, size: 26, rot: 0.03 });
  sticker(ctx, { text: COPY.rounds.intercept.callout, x: 1418 + ox, y: 452 + oy, k: ks(t, 36.6, 2.8, 0.6), U, size: 24, rot: -0.02 });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 38.9, 2.6, 0.7), U, text: COPY.rounds.intercept.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 41.5, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}

// ── 第 3 回合 重放 ──
export function repeaterScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  const L = LAYOUT.repeater;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, id: 'repeater', img: imgs.repeater, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.repeater });
  const pk = ks(t, 47.0, 2.4, 0.74);
  shotCard(ctx, {
    ...common, img: imgs.repeater, crop: L.panel.crop,
    cx: L.panel.cx + 120 * (1 - pk) + ox * 0.6, cy: L.panel.cy + oy * 0.6, w: L.panel.w,
  });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 42.7, 3.0, 0.6), U, main: COPY.rounds.repeater.stamp, sub: COPY.rounds.repeater.label, rot: -0.04 });
  sticker(ctx, { text: COPY.rounds.repeater.sticker, x: 1512 + ox, y: 906 + oy, k: ks(t, 45.5, 2.8, 0.6), U, size: 28, rot: 0.028 });
  COPY.rounds.repeater.chips.forEach((label, i) => {
    chip(ctx, 1668 + ox, (700 + i * 92) + oy, 292, 72, label, ks(t, 46.2 + i * 0.16, 2.8, 0.66) * 0.96, U, frost, cam, W, H);
  });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 52.0, 2.6, 0.7), U, text: COPY.rounds.repeater.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 53.5, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}
