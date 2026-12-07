// scene.js — v04 全局编排：深色桌面 + 群聊 + 通话状态机 + 十一幕 + 标题 + 落版。
import { seg, lerp, ease, glide, spring, pulse, rgba, TAU } from './motion.js';
import { shotAt, cardOffset, cardCameraAt, DESIGN_W, DESIGN_H } from './scene-motion.js';
import { CLOCKS, CHAT_EVENTS } from './timeline.js';
import { COPY, CHAT } from './copy.js';
import { drawWallpaper, drawTaskbar } from './screenworld.js';
import { drawChat } from './chat-kit.js';
import { frostTexture } from './scene-kit.js';
import { paperGrid } from './fx-lab.js';
import { ACTS, chatRect } from './acts/index.js';
import { drawEndcard } from './acts/a-deliver.js';
import { drawCall, drawCallCaption, callStateAt } from './call-kit.js';

let sceneChatCv = null;

function toneAt(id) { return (CLOCKS[id] || CLOCKS.open).tone; }

function titleCard(ctx, t, U) {
  const inK = glide(seg(t, 39.4, 40.0));
  const outK = 1 - glide(seg(t, 43.9, 44.2));
  const k = Math.min(inK, outK);
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = k;
  ctx.fillStyle = '#F7F4EC';
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
  paperGrid(ctx, DESIGN_W, DESIGN_H, 0.05);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#17251F'; ctx.font = `600 ${92 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(COPY.title.main, 960, 486);
  ctx.strokeStyle = rgba('#C9A45C', 0.9); ctx.lineWidth = 3 * U; ctx.lineCap = 'round';
  const wk = glide(seg(t, 39.8, 40.4));
  ctx.beginPath();
  ctx.moveTo(960 - 120 * U, 552 * U);
  ctx.lineTo(960 - 120 * U + 240 * U * wk, 552 * U);
  ctx.stroke();
  ctx.fillStyle = '#6B7280'; ctx.font = `400 ${22 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.letterSpacing = '10px';
  ctx.fillText(COPY.title.sub, 960, 596);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(107,114,128,0.6)'; ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText('2023 → 2026 · 云杉商城', 960, 640);
  ctx.restore();
}


function stageScrim(ctx, W, H, U) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  void U;
}

export function drawFrame(ctx, W, H, t, imgs, opts = {}) {
  const DW = DESIGN_W, DH = DESIGN_H;
  const Kx = W / DW, Ky = H / DH;
  const shot = shotAt(t);
  const U = Math.min(W, H) / 1080;
  const auditRects = opts.audit ? [] : null;
  const endPhase = t >= 550.0;
  const callState = callStateAt(t);
  const stage = callState === 'stage';
  const ring = callState === 'ring';

  ctx.save();
  if (!endPhase) {
    drawWallpaper(ctx, W, H, t, toneAt(shot.id));
  }
  // 聊天离屏层（stage 时隐藏；落版前淡出）
  const chatHidden = endPhase || stage || ring;
  const chatAlpha = chatHidden ? 0 : 1 - glide(seg(t, 505.0, 515.0));
  const cr = chatRect();
  let chatCv = null;
  if (chatAlpha > 0.002) {
    if (!sceneChatCv) { sceneChatCv = document.createElement('canvas'); sceneChatCv.width = 700; sceneChatCv.height = 960; }
    const g = sceneChatCv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sceneChatCv.width, sceneChatCv.height);
    g.save(); g.translate(10, 10);
    drawChat(g, { x: 0, y: 0, w: cr.w, h: cr.h, t, U: 1, open: spring(t - 17.5, { freq: 2.4, damp: 0.8 }) });
    g.restore();
    chatCv = sceneChatCv;
  }
  const cam = cardCameraAt(t, DW, DH);
  const frost = frostTexture(ctx);
  const { ox, oy } = cardOffset(shot.id, t, shot.t0, shot.t1);
  ctx.save();
  ctx.scale(Kx, Ky);
  ctx.translate(cam.sx, cam.sy); ctx.scale(cam.z, cam.z); ctx.translate(-DW / 2, -DH / 2);
  const o = { t, shot, U: 1, imgs, frost, cam, ox, oy, audit: auditRects, W: DW, H: DH, zoom: 0 };
  if (!stage && !(t >= 40 && t < 44.2)) ACTS[shot.id](ctx, o);
  if (stage) {
    ACTS[shot.id](ctx, o);
    stageScrim(ctx, DW, DH, 1);
  }
  if (!endPhase && !stage && chatCv) {
    ctx.save();
    ctx.globalAlpha = chatAlpha;
    ctx.drawImage(chatCv, cr.x - 10, cr.y - 10);
    ctx.restore();
  }
  if (ring) {
    ctx.save(); ctx.fillStyle = 'rgba(3,5,8,0.42)'; ctx.fillRect(0, 0, DW, DH); ctx.restore();
  }
  // 通话（ring/pip/stage/pill）
  drawCall(ctx, { t, U: 1 });
  ctx.restore();
  if (auditRects) {
    ctx.save(); ctx.scale(Kx, Ky);
    ctx.fillStyle = '#000';
    for (const r of auditRects) ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  if (!endPhase) {
    ctx.save(); ctx.scale(Kx, Ky);
    titleCard(ctx, t, 1);
    drawCallCaption(ctx, { t, U: 1 });
    const c = CLOCKS[shot.id] || CLOCKS.open;
    drawTaskbar(ctx, DW, DH, t, { clock: c.clock, left: c.left, done: 0 });
    ctx.font = '400 13px Inter, NotoSansSC, sans-serif';
    ctx.fillStyle = 'rgba(163,173,187,0.72)';
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(COPY.disclaimer, DW - 24, DH - 76);
    ctx.restore();
  }
  if (!endPhase) {
    const ik = 1 - glide(seg(t, 0.0, 0.55));
    if (ik > 0.002) {
      ctx.save();
      ctx.fillStyle = rgba('#F7F4EC', 0.92 * ik);
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
  // 白场
  const p = pulse(t, 549.6, 0.5, 0.001);
  if (p > 0.004) { ctx.fillStyle = rgba('#FFFFFF', Math.min(0.95, p)); ctx.fillRect(0, 0, W, H); }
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
  void CHAT_EVENTS; void lerp; void ease; void TAU; void CHAT; void cardOffset;
}
