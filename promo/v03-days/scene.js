// scene.js — v03 全局编排：深色桌面 + 常驻聊天 + 桌面便签 + 任务栏倒计时 + 十幕分发 + 落版。
import { seg, lerp, ease, glide, spring, pulse, rgba, TAU } from './motion.js';
import { shotAt, cardOffset, cardCameraAt, DESIGN_W, DESIGN_H } from './scene-motion.js';
import { CLOCKS, CHAT_EVENTS, STICKY } from './timeline.js';
import { COPY, CHAT } from './copy.js';
import { drawWallpaper, drawTaskbar, drawToast, drawTimeBadge, drawSticky, STICKY_BOX } from './screenworld.js';
import { drawChat } from './chat-kit.js';
import { frostTexture } from './scene-kit.js';
import { glitchBars, GOLD } from './fx-lab.js';
import { ACTS, chatRect } from './acts/index.js';
import { drawEndcard } from './acts/a-finale.js';

let sceneChatCv = null;

function clockFor(id, t) {
  const c = CLOCKS[id] || CLOCKS.open;
  if (id === 'intercept' && t >= 108.0) return { clock: '18:40', left: '15:20' };
  if (id === 'intercept') return { clock: '15:20', left: '18:42' };
  return c;
}

function toneFor(id, t) {
  if (id === 'intercept') return t < 108.0 ? 'day' : 'dusk';
  return (CLOCKS[id] || CLOCKS.open).tone;
}

function toastLayer(ctx, t, U) {
  for (const item of CHAT.toasts) {
    const inK = glide(seg(t, item.at, item.at + 0.32));
    const outK = 1 - glide(seg(t, item.at + 3.3, item.at + 3.85));
    const k = Math.min(inK, outK);
    if (k <= 0.002) continue;
    drawToast(ctx, { x: 1670, y: 96, title: item.title, text: item.text, k, U });
  }
}

function timeBadge(ctx, t, shot, U) {
  const A = COPY.acts[shot.id];
  if (!A) return;
  const inK = glide(seg(t, shot.t0 + 0.12, shot.t0 + 0.55));
  const outK = 1 - glide(seg(t, shot.t0 + 4.4, shot.t0 + 5.0));
  const k = Math.min(inK, outK);
  if (k <= 0.002) return;
  const clock = clockFor(shot.id, t).clock;
  drawTimeBadge(ctx, { x: 1250, y: 64, clock, label: A.title, k, U });
}

function bloom(ctx, W, H, t, U) {
  const p = pulse(t, 473.4, 0.5, 0.001);
  if (p > 0.004) { ctx.fillStyle = rgba('#FFFFFF', Math.min(0.95, p)); ctx.fillRect(0, 0, W, H); }
  const k = seg(t, 473.4, 474.6);
  if (k > 0 && k < 1) {
    ctx.save();
    ctx.strokeStyle = rgba(GOLD, 0.4 * (1 - k));
    ctx.lineWidth = 3 * U;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, lerp(80 * U, 1100 * U, ease.outCubic(k)), 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

export function drawFrame(ctx, W, H, t, imgs, opts = {}) {
  const DW = DESIGN_W, DH = DESIGN_H;
  const Kx = W / DW, Ky = H / DH;
  const shot = shotAt(t);
  const U = Math.min(W, H) / 1080;
  const auditRects = opts.audit ? [] : null;
  const endPhase = t >= 474.0;

  ctx.save();
  if (!endPhase) {
    drawWallpaper(ctx, W, H, t, toneFor(shot.id, t));
    glitchBars(ctx, W, H, t, 152.0, U);
  }
  // 聊天离屏层：外层整体 alpha 淡出（组件内部会改写 globalAlpha，不能直接叠 alpha）；
  // 465.2s 起淡出，让位给便签特写。
  const chatAlpha = endPhase ? 0 : 1 - glide(seg(t, 465.2, 465.8));
  const cr = chatRect(t);
  let chatCv = null;
  if (chatAlpha > 0.002) {
    if (!sceneChatCv) { sceneChatCv = document.createElement('canvas'); sceneChatCv.width = 1040; sceneChatCv.height = 740; }
    const g = sceneChatCv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sceneChatCv.width, sceneChatCv.height);
    g.save(); g.translate(10, 10);
    drawChat(g, { x: 0, y: 0, w: cr.w, h: cr.h, t, U: 1, open: spring(t - 0.55, { freq: 2.4, damp: 0.8 }) });
    g.restore();
    chatCv = sceneChatCv;
  }
  const cam = cardCameraAt(t, DW, DH);
  const frost = frostTexture(ctx);
  const { ox, oy } = cardOffset(shot.id, t, shot.t0, shot.t1);
  ctx.save();
  ctx.scale(Kx, Ky);
  ctx.translate(cam.sx, cam.sy); ctx.scale(cam.z, cam.z); ctx.translate(-DW / 2, -DH / 2);
  const o = { t, shot, U: 1, imgs, frost, cam, ox, oy, audit: auditRects, W: DW, H: DH, zoom: cr.zoom };
  ACTS[shot.id](ctx, o);
  if (!endPhase) {
    if (chatCv) {
      ctx.save();
      ctx.globalAlpha = chatAlpha;
      ctx.drawImage(chatCv, cr.x - 10, cr.y - 10);
      ctx.restore();
    }
    // 桌面便签：每幕解决后落一行并打勾
    const stickyAlpha = 1 - glide(seg(t, 470.2, 470.9));
    if (t < 465.8 && stickyAlpha > 0.002) {
      drawSticky(ctx, { ...STICKY_BOX, t, U: 1, alpha: stickyAlpha });
    }
  }
  ctx.restore();
  // 审计遮罩（设计坐标 -> 屏幕坐标）
  if (auditRects) {
    ctx.save(); ctx.scale(Kx, Ky);
    ctx.fillStyle = '#000';
    for (const r of auditRects) ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  if (!endPhase) {
    ctx.save(); ctx.scale(Kx, Ky);
    if (t < 465.8) {
      const done = STICKY.filter(it => t >= it.at + 0.45).length;
      const c = clockFor(shot.id, t);
      drawTaskbar(ctx, DW, DH, t, { clock: c.clock, left: c.left, done });
      timeBadge(ctx, t, shot, 1);
      toastLayer(ctx, t, 1);
    }
    // 合规小字：屏幕空间常驻（含便签特写段）
    ctx.font = '400 13px Inter, NotoSansSC, sans-serif';
    ctx.fillStyle = 'rgba(163,173,187,0.72)';
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(COPY.disclaimer, DW - 24, DH - 76);
    ctx.restore();
  }
  bloom(ctx, W, H, t, U);
  if (endPhase) {
    ctx.save(); ctx.scale(Kx, Ky);
    drawEndcard(ctx, { t, U: 1, imgs, audit: auditRects, W: DW, H: DH });
    ctx.restore();
    if (auditRects) {
      ctx.save(); ctx.scale(Kx, Ky);
      ctx.fillStyle = '#000';
      for (const r of auditRects) ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    }
  }
  ctx.restore();
  void CHAT_EVENTS;
}
