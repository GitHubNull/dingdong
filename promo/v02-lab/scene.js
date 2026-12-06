// scene.js — v02 全局编排：背景/网格纸/相机/场景分发/计分牌/闪断与落版光效。
// 世界层（场景/相机/遮罩/计分牌）统一在 1920×1080 设计空间绘制，最后整体缩放到输出尺寸；
// 背景与速度线等屏幕层直接用输出尺寸，因此 1080p 与 540p 粗剪构图一致。
import { seg, lerp, clamp, ease, glide, pulse, rgba, TAU } from './motion.js';
import { shotAt, cardOffset, whipAt, cardCameraAt, DESIGN_W, DESIGN_H } from './scene-motion.js';
import { background, frostTexture } from './scene-kit.js';
import { speedLines } from './fx.js';
import { paperGrid, counterBoard, glitchBars, GOLD } from './fx-lab.js';
import { COPY } from './copy.js';
import { painScene, titleScene, captureScene, interceptScene, repeaterScene } from './shots-a.js';
import { attackScene, authzScene, hammerScene, phoneScene, linkScene, endcardScene } from './shots-b.js';

const SCENES = {
  pain: painScene, title: titleScene, capture: captureScene, intercept: interceptScene, repeater: repeaterScene,
  attack: attackScene, authz: authzScene, hammer: hammerScene, phone: phoneScene, link: linkScene, endcard: endcardScene,
};

// 每回合「通过」时刻：计分牌 +1 与盖章/铃音对齐。
const PASS_TIMES = [29.2, 41.5, 53.5, 68.4, 81.2, 94.2, 102.5];
const CUT_FLASHES = [30.0, 55.0, 95.0];

function flash(ctx, W, H, t, U) {
  for (const at of CUT_FLASHES) {
    const q = pulse(t, at, 0.12, 0.001);
    if (q > 0.004) { ctx.fillStyle = rgba('#FFFFFF', 0.1 * q); ctx.fillRect(0, 0, W, H); }
  }
  // 落版：白场呼吸 + 金环扩散
  const p = pulse(t, 112.5, 0.5, 0.001);
  if (p > 0.004) { ctx.fillStyle = rgba('#FFFFFF', Math.min(0.94, p)); ctx.fillRect(0, 0, W, H); }
  const k = seg(t, 112.5, 113.9);
  if (k > 0 && k < 1) {
    ctx.save();
    ctx.strokeStyle = rgba(GOLD, 0.4 * (1 - k));
    ctx.lineWidth = 3 * U;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, lerp(80 * U, 1150 * U, ease.outCubic(k)), 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

export function drawFrame(ctx, W, H, t, imgs, opts = {}) {
  const DW = DESIGN_W, DH = DESIGN_H;
  const Kx = W / DW, Ky = H / DH;
  const whip = whipAt(t);
  const shot = shotAt(t);
  const auditRects = opts.audit ? [] : null;
  ctx.save();
  background(ctx, W, H, t, whip);
  paperGrid(ctx, W, H, 0.045);
  speedLines(ctx, W, H, t, whip, Math.min(W, H) / 1080);
  glitchBars(ctx, W, H, t, 4.9, Math.min(W, H) / 1080);
  glitchBars(ctx, W, H, t, 8.6, Math.min(W, H) / 1080);
  const frost = frostTexture(ctx);
  const cam = cardCameraAt(t, DW, DH);
  const { ox, oy } = cardOffset(shot.id, t, shot.t0, shot.t1);
  ctx.save();
  ctx.scale(Kx, Ky);
  ctx.translate(cam.sx, cam.sy); ctx.scale(cam.z, cam.z); ctx.translate(-DW / 2, -DH / 2);
  SCENES[shot.id](ctx, { t, shot, U: 1, frost, cam, ox, oy, imgs, audit: auditRects, W: DW, H: DH });
  ctx.restore();
  if (auditRects) {
    ctx.save();
    ctx.scale(Kx, Ky);
    ctx.fillStyle = '#000';
    for (const r of auditRects) ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  // 计分牌（标题 15.8s 出现，落版前隐去）与屏幕光效：设计空间绘制后整体缩放
  ctx.save();
  ctx.scale(Kx, Ky);
  const cIn = glide(seg(t, 15.8, 16.35));
  if (cIn > 0 && t < 118.2) {
    let done = 0;
    for (const p of PASS_TIMES) if (t >= p) done++;
    counterBoard(ctx, { done, total: 7, x: 1560, y: 126, U: 1, appear: cIn, kick: pulse(t, PASS_TIMES, 0.35), label: COPY.counter });
  }
  flash(ctx, DW, DH, t, 1);
  ctx.restore();
  ctx.restore();
}
