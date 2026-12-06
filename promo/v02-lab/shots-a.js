// shots-a.js — v02 前五镜：pain / title / capture / intercept / repeater。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { LAYOUT, RINGS } from './scene-motion.js';
import { FONT, COLORS, shotCard, chip } from './scene-kit.js';
import { charTitle, eyebrow, brackets, scanBand } from './fx.js';
import {
  GOLD, sticker, markerCircle, chapterStamp, conclCard,
} from './fx-lab.js';
import { drawBurpWindow, painTag } from './burp-kit.js';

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

// ── 痛点：抽象 Burp 灰窗 + 四张忍点标签 + 连环盖章 + 忍无可忍 ──
export function painScene(ctx, o) {
  const { t, U, ox, oy } = o;
  drawBurpWindow(ctx, { cx: 960 + ox, cy: 596 + oy, w: 860, h: 496, U, appear: ks(t, 0.5, 2.2, 0.85) });
  sticker(ctx, { text: COPY.pain.sticker, x: 960 + ox, y: 160 + oy, k: ks(t, 1.4, 2.8, 0.6), U, size: 32, rot: -0.02 });
  const tags = [{ x: 462, y: 332 }, { x: 1452, y: 384 }, { x: 452, y: 882 }, { x: 1456, y: 888 }];
  COPY.pain.tags.forEach((text, i) => {
    painTag(ctx, { x: tags[i].x + ox, y: tags[i].y + oy, text, k: ks(t, 2.5 + i * 1.0, 2.8, 0.62), U });
  });
  COPY.pain.stamps.forEach((label, i) => {
    const at = [3.2, 5.2, 7.2, 9.2][i];
    chapterStamp(ctx, {
      x: tags[i].x + (i % 2 ? -96 : 84) + ox, y: tags[i].y + (i < 2 ? 74 : -74) + oy,
      k: ks(t, at, 3.0, 0.62), U, main: label, sub: null, rot: -0.05 + i * 0.03, big: i === 3,
    });
  });
  chapterStamp(ctx, { x: 960 + ox, y: 966 + oy, k: ks(t, 10.6, 2.6, 0.6), U, main: COPY.pain.last, sub: null, rot: -0.03, big: true });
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
  // 圈注「不再忍」三字
  const ck = seg(t, 14.2, 14.9);
  if (ck > 0) {
    let sx = x0;
    for (let i = 0; i < 5; i++) sx += widths[i];
    const w2 = widths[5] + widths[6] + widths[7];
    markerCircle(ctx, { x: sx + w2 / 2, y: baseline - size * 0.32, w: w2 + 52 * U, h: size * 1.02, k: ck, U, seed: 31 });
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

// ── 第 1 忍 抓包 ──
export function captureScene(ctx, o) {
  const { t, shot, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  roundPain(ctx, o, 'capture');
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

// ── 第 2 忍 拦截 ──
export function interceptScene(ctx, o) {
  const { t, shot, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  roundPain(ctx, o, 'intercept');
  const L = LAYOUT.intercept;
  const common = { t, cam, W, H, frost, audit, U };
  shotCard(ctx, { ...common, id: 'intercept', img: imgs.intercept, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.intercept });
  chapterStamp(ctx, { x: 258 + ox, y: 204 + oy, k: ks(t, 30.2, 3.0, 0.6), U, main: COPY.rounds.intercept.stamp, sub: COPY.rounds.intercept.label, rot: -0.04 });
  sticker(ctx, { text: COPY.rounds.intercept.sticker, x: 420 + ox, y: 310 + oy, k: ks(t, 33.6, 2.8, 0.6), U, size: 26, rot: 0.03 });
  sticker(ctx, { text: COPY.rounds.intercept.callout, x: 1418 + ox, y: 452 + oy, k: ks(t, 36.6, 2.8, 0.6), U, size: 24, rot: -0.02 });
  conclCard(ctx, { x: 1235 + ox, y: 208 + oy, k: ks(t, 38.9, 2.6, 0.7), U, text: COPY.rounds.intercept.concl });
  chapterStamp(ctx, { x: 1608 + ox, y: 946 + oy, k: ks(t, 41.5, 3.0, 0.6), U, main: COPY.pass, sub: null, rot: 0.05 });
}

// ── 第 3 忍 重放 ──
export function repeaterScene(ctx, o) {
  const { t, U, frost, cam, ox, oy, imgs, audit, W, H } = o;
  roundPain(ctx, o, 'repeater');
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
