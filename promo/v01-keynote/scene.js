// scene.js — 场景编排：各镜构图、落版、文字层与收尾。绘制原语在 scene-kit.js，借力配方在 fx.js。
import { seg, lerp, ease, glide, spring, pulse, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { CUES } from './timeline.js';
import {
  LAYOUT, RINGS, cardCameraAt, worldToScreen, cardOffset, shotAt, whipAt, camZoom,
} from './scene-motion.js';
import { FONT, COLORS, background, frostTexture, shotCard, glassPanel, chip } from './scene-kit.js';
import { charTitle, eyebrow, speedLines, brackets, scanBand, brandChars, beatPulse } from './fx.js';

const COPY_KEY = { history: 's1', detail: 's2', intercept: 's3', repeater: 's4', hammer: 's5',
  intruder: 's6', filter: 's7', toolkit: 's8', quickstart: 's9', endcard: 's10' };

function hammerScene(ctx, W, H, t, U, frost, cam, ox, oy) {
  const w = 1120, h = 430, cx = 960 + ox, cy = 700 + oy;
  const box = glassPanel(ctx, cx, cy, w, h, U, frost, cam, W, H);
  const pad = 46 * U, base = box.y + box.h - 58 * U, maxH = box.h - pad * 2 - 26 * U;
  const bw = (box.w - pad * 2) / 24;
  const ticks = CUES.filter(c => c.sfx === 'tick' && c.t >= 20 && c.t <= 21.6).map(c => c.t);
  for (let i = 0; i < 24; i++) {
    const n = noiseBars(t, i);
    const pulseK = 1 + 0.1 * beatPulse(t, ticks.map(tt => tt + (i % 8) * 0.012));
    const bh = Math.min(maxH, n * maxH * pulseK);
    const bx = box.x + pad + i * bw + bw * 0.2, bwd = bw * 0.6;
    const g = ctx.createLinearGradient(0, base - bh, 0, base);
    g.addColorStop(0, rgba('#3B82F6', 0.85)); g.addColorStop(1, rgba('#93C5FD', 0.25));
    ctx.fillStyle = g;
    rrBar(ctx, bx, base - bh, bwd, bh, Math.min(6 * U, bwd / 2));
  }
  const gl = ctx.createLinearGradient(box.x, 0, box.x + box.w, 0);
  gl.addColorStop(0, 'rgba(37,99,235,0)'); gl.addColorStop(0.5, 'rgba(37,99,235,0.5)'); gl.addColorStop(1, 'rgba(37,99,235,0)');
  ctx.fillStyle = gl; ctx.fillRect(box.x + pad, base + 4 * U, box.w - pad * 2, Math.max(1.5, 1.5 * U));
}

function noiseBars(t, i) {
  const a = Math.sin(t * 0.9 + i * 0.6) * 0.5 + 0.5, b = Math.sin(t * 0.35 + i * 0.22) * 0.5 + 0.5;
  return 0.14 + 0.86 * (0.55 * a + 0.45 * b);
}

function rrBar(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.fill();
}

function toolkitScene(ctx, W, H, t, shot, U, frost, cam, ox, oy, imgs) {
  const chips = COPY.s8.chips;
  const pos = [{ cx: 515, cy: 492 }, { cx: 960, cy: 596 }, { cx: 1405, cy: 492 }];
  chips.forEach((label, i) => {
    const k = spring(t - (shot.t0 + 0.05 + i * 0.12), { freq: 2.4, damp: 0.75 });
    const cx = pos[i].cx + 10 * Math.sin(TAU * t / 4.2 + i * 2.1) + ox;
    const cy = pos[i].cy + 6 * Math.sin(TAU * t / 5.1 + i) + oy;
    chip(ctx, cx, cy, 380, 152, label, k, U, frost, cam, W, H);
  });
  const dk = spring(t - (shot.t0 + 0.05), { freq: 2.2, damp: 0.8 });
  shotCard(ctx, {
    img: imgs.more, crop: [0, 0, 1440, 56], cx: 960 + ox, cy: 880 + (1 - dk) * 90 + oy * 0.6,
    w: 1400, t, cam, W, H, frost, U, pad: 8,
  });
}

function endcardScene(ctx, W, H, t, shot, U, imgs, cam, audit) {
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
  if (audit) {
    const s0 = worldToScreen({ x: cx - size / 2, y: cy - size / 2 }, cam, W, H);
    const s1 = worldToScreen({ x: cx + size / 2, y: cy + size / 2 }, cam, W, H);
    audit.push({ x: s0.x, y: s0.y, w: s1.x - s0.x, h: s1.y - s0.y });
  }
}

function drawShots(ctx, W, H, t, imgs, cam, frost, audit, U) {
  const shot = shotAt(t), id = shot.id;
  const { ox, oy } = cardOffset(id, t, shot.t0, shot.t1);
  const common = { t, cam, W, H, frost, audit, U };
  if (id === 'history' || id === 'intercept' || id === 'intruder' || id === 'quickstart') {
    const L = LAYOUT[id];
    const img = { history: imgs.capture, intercept: imgs.intercept, intruder: imgs.intruder, quickstart: imgs.quickstart }[id];
    shotCard(ctx, { ...common, id, img, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS[id] });
    if (id === 'history') {
      const ch = (L.w * L.crop[3]) / L.crop[2];
      const rect = { x: L.cx + ox - L.w / 2, y: L.cy + oy - ch / 2, w: L.w, h: ch };
      brackets(ctx, rect, t, shot.t0 + 0.55, U);
      scanBand(ctx, rect, t, 2.2, U);
    }
  } else if (id === 'detail') {
    const L = LAYOUT.detail;
    const k = glide(seg(t, shot.t0, shot.t0 + 1.2));
    const w = lerp(L.wFrom, L.wTo, k);
    const crop = L.cropFrom.map((v, i) => lerp(v, L.cropTo[i], k));
    shotCard(ctx, { ...common, id, img: imgs.capture, crop, cx: L.cx + ox, cy: L.cy + oy, w, rings: RINGS.detail });
  } else if (id === 'repeater') {
    const L = LAYOUT.repeater;
    shotCard(ctx, { ...common, id, img: imgs.repeater, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.repeater });
    const pk = glide(seg(t, shot.t0 + 0.1, shot.t0 + 1.0));
    shotCard(ctx, {
      ...common, img: imgs.repeater, crop: L.panel.crop,
      cx: L.panel.cx + 120 * (1 - pk) + ox * 0.5, cy: L.panel.cy + oy * 0.6, w: L.panel.w,
    });
  } else if (id === 'hammer') {
    hammerScene(ctx, W, H, t, U, frost, cam, ox, oy);
  } else if (id === 'filter') {
    const L = LAYOUT.filter;
    shotCard(ctx, { ...common, id, img: imgs.filter, crop: L.crop, cx: L.cx + ox, cy: L.cy + oy, w: L.w, rings: RINGS.filter });
  } else if (id === 'toolkit') {
    toolkitScene(ctx, W, H, t, shot, U, frost, cam, ox, oy, imgs);
  } else if (id === 'endcard') {
    endcardScene(ctx, W, H, t, shot, U, imgs, cam, audit);
  }
}

function drawText(ctx, W, H, t, whip, U) {
  const shot = shotAt(t);
  const c = COPY[COPY_KEY[shot.id]];
  const zk = 1 + (camZoom(t) - 1) * 0.35;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zk, zk); ctx.translate(-W / 2, -H / 2);
  if (shot.id === 'endcard') {
    const kb = glide(seg(t, shot.t0 + 0.55, shot.t0 + 1.05));
    brandChars(ctx, c.brand, t, shot.t0 + 0.25, { cx: W / 2, baseline: 612 * U, size: 96 * U, U });
    ctx.globalAlpha = kb;
    ctx.font = FONT(400, 30 * U); ctx.fillStyle = COLORS.body; ctx.textAlign = 'center';
    ctx.fillText(c.sub, W / 2, 668 * U + (1 - kb) * 12 * U);
    ctx.font = FONT(400, 20 * U); ctx.fillStyle = COLORS.mute;
    ctx.letterSpacing = '2px';
    ctx.fillText(c.meta, W / 2, 712 * U + (1 - kb) * 14 * U);
    ctx.letterSpacing = '0px';
    ctx.restore();
    return;
  }
  const px = 152 * U + whip.dx * 0.35;
  eyebrow(ctx, c.eyebrow, t, shot.t0, { x: px, y: 124 * U, size: 24 * U });
  charTitle(ctx, c.title, t, shot.t0 + 0.1, { x: px, baseline: 236 * U, size: 84 * U });
  ctx.restore();
}

function flash(ctx, W, H, t, U) {
  const p = pulse(t, 40.0, 0.5, 0.001);
  if (p > 0.004) { ctx.fillStyle = rgba('#FFFFFF', Math.min(0.94, p)); ctx.fillRect(0, 0, W, H); }
  // crash-zoom punch 的轻曝光（10.0 / 22.5 切点）
  for (const at of [10.0, 22.5]) {
    const q = pulse(t, at, 0.12, 0.001);
    if (q > 0.004) { ctx.fillStyle = rgba('#FFFFFF', 0.1 * q); ctx.fillRect(0, 0, W, H); }
  }
  const q = pulse(t, 20.0, 0.28, 0.001);
  if (q > 0.004) { ctx.fillStyle = rgba('#FFFFFF', 0.16 * q); ctx.fillRect(0, 0, W, H); }
  const k = seg(t, 40.0, 41.4);
  if (k > 0 && k < 1) {
    ctx.save();
    ctx.strokeStyle = rgba('#3B82F6', 0.35 * (1 - k));
    ctx.lineWidth = 3 * U;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, lerp(90 * U, 1150 * U, ease.outCubic(k)), 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

export function drawFrame(ctx, W, H, t, imgs, opts = {}) {
  const U = Math.min(W, H) / 1080;
  const whip = whipAt(t);
  const auditRects = opts.audit ? [] : null;
  ctx.save();
  background(ctx, W, H, t, whip);
  speedLines(ctx, W, H, t, whip, U);
  const frost = frostTexture(ctx);
  const cam = cardCameraAt(t, W, H);
  ctx.save();
  ctx.translate(cam.sx, cam.sy); ctx.scale(cam.z, cam.z); ctx.translate(-W / 2, -H / 2);
  drawShots(ctx, W, H, t, imgs, cam, frost, auditRects, U);
  ctx.restore();
  if (auditRects) {
    ctx.fillStyle = '#000';
    for (const r of auditRects) ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  drawText(ctx, W, H, t, whip, U);
  flash(ctx, W, H, t, U);
  ctx.restore();
}
