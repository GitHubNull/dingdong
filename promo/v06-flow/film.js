import { C, background, brand, footer, text, box, line, progress, clamp, lerp } from './primitives.js';
import { drawFrame } from './scene.js';
import { drawConnectionSequence } from './ui/connectionSequence.js';
import { drawSessionSequence } from './ui/sessionSequence.js';
import { drawAuthzAct } from './ui/authzAct.js';
import { drawConcurrencyAct } from './ui/concurrencyAct.js';

export const FILM_DUR = 90;

export const ACTS = Object.freeze([
  Object.freeze({ id: 'connect', start: 0, end: 14.72, draw: 'connection' }),
  Object.freeze({ id: 'session', start: 14.72, end: 24.59, draw: 'session' }),
  Object.freeze({ id: 'authz', start: 24.59, end: 59.74, draw: 'authz' }),
  Object.freeze({ id: 'concurrency', start: 59.74, end: 73.19, draw: 'concurrency' }),
  Object.freeze({ id: 'close', start: 73.19, end: 90, draw: 'close' }),
]);

export function actAt(t) {
  const time = clamp(Number.isFinite(t) ? t : 0, 0, FILM_DUR);
  for (let i = 0; i < ACTS.length; i++) {
    const act = ACTS[i];
    if (time < act.end || i === ACTS.length - 1) {
      const local = time - act.start;
      return { index: i, act, local, sequenceTime: clamp((local / (act.end - act.start)) * 8, 0, 8) };
    }
  }
}

const VEIL = 0.3;
export const CAPTURE_SPAN = 3.4;
export const CONNECT_SPLIT = 7.6;
const CAPTURE_END = 4.6;
const CONNECT_ACT = ACTS[0];
const STRIKES = [4.4, 5.4, 6.4];

function drawChecklist(ctx, W, H, local, assets) {
  const p = H > W;
  const cx = W / 2;
  background(ctx, W, H);
  brand(ctx, W, H, assets.logo, p ? '' : 'NATIVE WORKFLOW / 01', p);
  const rows = ['改代理', '装证书', '反复重连'];
  const titleU = progress(local, 3.5, 0.5);
  ctx.save(); ctx.globalAlpha *= titleU;
  text(ctx, '抓包的门槛，是环境。', cx, (p ? 760 : 400) + 16 * (1 - titleU), p ? 56 : 62, C.ink, 700, 'center');
  ctx.restore();
  rows.forEach((label, i) => {
    const u = progress(local, 3.7 + i * 0.3, 0.35);
    if (u <= 0) return;
    const y = (p ? 900 : 520) + i * (p ? 120 : 96);
    const w = p ? 360 : 330, x = cx - w / 2;
    ctx.save(); ctx.globalAlpha *= u;
    box(ctx, x, y - (p ? 44 : 40), w, p ? 74 : 68, 14, C.paper, C.line, 2);
    text(ctx, label, cx, y + (p ? 10 : 8), p ? 34 : 32, C.ink, 600, 'center');
    const s = progress(local, STRIKES[i], 0.45);
    if (s > 0) {
      line(ctx, [[x + 20, y], [x + 20 + (w - 40) * s, y]], C.blue, 4);
    }
    ctx.restore();
  });
}

function drawCapture(ctx, W, H, local, assets, options) {
  const t = clamp(local / CAPTURE_SPAN, 0, 1) * CAPTURE_END;
  drawFrame(ctx, W, H, t, assets, { direction: 'a', audit: !!options.audit, film: true, frameTime: t });
}

function drawConnect(ctx, W, H, local, assets, options) {
  const seq = clamp(((local - CONNECT_SPLIT) / (CONNECT_ACT.end - CONNECT_SPLIT)) * 8, 0, 8);
  drawConnectionSequence(ctx, W, H, seq, assets, { audit: !!options.audit, film: true, frameTime: seq });
}

export const SESSION_LEAD = 0.3;
export const SESSION_PLAY = 8.2;

function drawSession(ctx, W, H, local, assets, options) {
  const seq = clamp(((local - SESSION_LEAD) / SESSION_PLAY) * 8, 0, 8);
  drawSessionSequence(ctx, W, H, seq, assets, { audit: !!options.audit, film: true, frameTime: seq });
}

function drawClose(ctx, W, H, local, assets) {
  const p = H > W;
  const cx = W / 2;
  background(ctx, W, H);
  brand(ctx, W, H, assets.logo, p ? '' : 'NATIVE WORKFLOW / 05', p);
  const inThesis = progress(local, 0.25, 1.0);
  const outThesis = 1 - progress(local, 7.3, 0.8);
  const inBridge = progress(local, 5.1, 1.0);
  const inLogo = progress(local, 7.9, 0.9);
  const inTag = progress(local, 9.2, 1.1);
  const drift = 5 * progress(local, 0, 16.81);
  ctx.save();
  ctx.translate(0, -drift);
  const thesisA = inThesis * outThesis, bridgeA = inBridge * outThesis;
  if (thesisA > 0.001) {
    ctx.save(); ctx.globalAlpha *= thesisA;
    text(ctx, '抓包只是入口，验证才是结论。', cx, (p ? 800 : 452) + 20 * (1 - inThesis), p ? 52 : 54, C.ink, 600, 'center');
    ctx.restore();
  }
  if (bridgeA > 0.001) {
    ctx.save(); ctx.globalAlpha *= bridgeA;
    text(ctx, '从桌面，到掌心。', cx, (p ? 910 : 546) + 16 * (1 - inBridge), p ? 40 : 38, C.body, 500, 'center');
    ctx.restore();
  }
  if (inLogo > 0.001) {
    ctx.save(); ctx.globalAlpha *= inLogo;
    const size = p ? 88 : 82;
    const y = p ? 790 : 452;
    const scale = lerp(0.96, 1, inLogo);
    const word = p ? 58 : 54, mono = p ? 20 : 18;
    ctx.save(); ctx.translate(cx, y); ctx.scale(scale, scale); ctx.translate(-cx, -y);
    ctx.font = `600 ${word}px Inter, NotoSansSC, sans-serif`;
    const wordW = ctx.measureText('叮咚').width;
    ctx.font = `600 ${mono}px JetBrainsMono, sans-serif`;
    const monoW = ctx.measureText('DINGDONG').width;
    const total = size + 22 + wordW + 18 + monoW;
    const x = cx - total / 2;
    ctx.drawImage(assets.logo, x, y - size, size, size);
    text(ctx, '叮咚', x + size + 22, y, word, C.ink, 600);
    text(ctx, 'DINGDONG', x + size + 22 + wordW + 18, y, mono, C.muted, 600, 'left', true);
    ctx.restore();
    ctx.restore();
  }
  if (inTag > 0.001) {
    ctx.save(); ctx.globalAlpha *= inTag;
    text(ctx, '看清请求，不止于猜。', cx, (p ? 1020 : 604) + 14 * (1 - inTag), p ? 60 : 56, C.ink, 600, 'center');
    ctx.restore();
  }
  ctx.restore();
  footer(ctx, W, H, p);
}

export function drawFilm(ctx, W, H, t, assets = {}, options = {}) {
  const time = clamp(t, 0, FILM_DUR);
  const { index, act, local, sequenceTime } = actAt(time);
  ctx.save();
  let edge = Infinity;
  if (index === 0) {
    if (local < CAPTURE_SPAN) drawCapture(ctx, W, H, local, assets, options);
    else if (local < CONNECT_SPLIT) drawChecklist(ctx, W, H, local, assets);
    else drawConnect(ctx, W, H, local, assets, options);
    edge = Math.min(edge, Math.abs(local - CAPTURE_SPAN), Math.abs(local - CONNECT_SPLIT));
  } else if (act.draw === 'session') drawSession(ctx, W, H, local, assets, options);
  else if (act.draw === 'authz') drawAuthzAct(ctx, W, H, local, assets, options);
  else if (act.draw === 'concurrency') drawConcurrencyAct(ctx, W, H, local, assets, options);
  else if (act.draw === 'close') drawClose(ctx, W, H, local, assets);
  if (index > 0) edge = Math.min(edge, time - act.start);
  if (index < ACTS.length - 1) edge = Math.min(edge, act.end - time);
  if (edge < VEIL) {
    const a = 1 - edge / VEIL;
    ctx.globalAlpha = 0.94 * a;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
