// scene-motion.js — v02 相机 / 切点速度契约 / 版面常量。纯函数，无 DOM，
// 页面（scene.js）与 Node 审计脚本（check-motion.mjs）共用同一套公式。
import { SHOTS } from './timeline.js';
import { seg, glide, ease, clamp } from './motion.js';

export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

/** Catmull-Rom through knots: 平滑且切点处保留速度（不会像 ease-out 那样归零）。 */
function catmull(t, ts, vs) {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  let i = 0;
  while (i < n - 2 && t > ts[i + 1]) i++;
  const k = (t - ts[i]) / (ts[i + 1] - ts[i]);
  const m1 = (vs[i + 1] - vs[Math.max(0, i - 1)]) / 2;
  const m2 = (vs[Math.min(n - 1, i + 2)] - vs[i]) / 2;
  const k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * vs[i] + (k3 - 2 * k2 + k) * m1 + (-2 * k3 + 3 * k2) * vs[i + 1] + (k3 - k2) * m2;
}

// 切点时刻 = 小节线；z ∈ [0.98, 1.14] 保证文字与截图不糊。
const KT = [0, 12.5, 17.5, 30, 42.5, 55, 70, 82.5, 95, 102.5, 112.5, 120];
const KZ = [1.08, 1.00, 1.05, 1.03, 1.07, 1.01, 1.05, 1.01, 1.09, 1.01, 1.04, 1.12];
const KX = [24, -26, 22, -28, 26, -22, 24, -24, 30, -18, 20, 8];
const KY = [10, -8, 8, -10, 8, -8, 8, -6, 8, -6, 6, 4];
export const camZoom = t => catmull(t, KT, KZ);
export const camPanX = t => catmull(t, KT, KX);
export const camPanY = t => catmull(t, KT, KY);

// ── 切点速度凸包：位移在切点归零、导数最大（whip 经过切点，配合 --subframes 产生真实拖影）──
export const CUTS = [
  { t: 12.5,  ax: 70,  az: 0.02 },
  { t: 17.5,  ax: -80, az: 0.02 },
  { t: 30.0,  ax: 80,  az: 0.02, post: 0.07 },
  { t: 42.5,  ax: -70, az: 0.02 },
  { t: 55.0,  ax: 80,  az: 0.02, post: 0.08 },
  { t: 70.0,  ax: -75, az: 0.02 },
  { t: 82.5,  ax: 70,  az: 0.02 },
  { t: 95.0,  ax: -80, az: 0.03, post: 0.09 },
  { t: 102.5, ax: 60,  az: 0.01 },
  { t: 112.5, ax: 0,   az: 0.05 },
];
const WHIP_HALF = 0.23; // 窗口 0.46s
export function whipAt(t) {
  let dx = 0, dz = 0;
  for (const c of CUTS) {
    const k = (t - c.t) / WHIP_HALF;
    if (k > -1 && k < 1) { const s = Math.sin(Math.PI * k); dx += c.ax * s; dz += c.az * s; }
    // crash-zoom punch：切点后急推一记（指数衰减），读作「砸到下一个目标」
    if (c.post && t >= c.t && t < c.t + 1.2) dz += c.post * Math.exp(-(t - c.t) / 0.16);
  }
  return { dx, dz };
}

/** 卡片层相机：sx/sy = 世界中心落屏位置，z = 缩放。 */
export function cardCameraAt(t, W = DESIGN_W, H = DESIGN_H) {
  const w = whipAt(t);
  return { sx: W / 2 + camPanX(t) + w.dx * 0.55, sy: H / 2 + camPanY(t), z: camZoom(t) + w.dz };
}
export function worldToScreen(p, cam, W = DESIGN_W, H = DESIGN_H) {
  return { x: cam.sx + cam.z * (p.x - W / 2), y: cam.sy + cam.z * (p.y - H / 2) };
}

// ── 每镜主卡的入场（已在动）与出场（加速）偏移 ──
export const ENTRY = {
  pain:      { dx: 60,   dy: 120, dur: 0.90 },
  title:     { dx: 0,    dy: 100, dur: 0.90 },
  capture:   { dx: 160,  dy: 40,  dur: 0.90 },
  intercept: { dx: 40,   dy: 130, dur: 0.80 },
  repeater:  { dx: -160, dy: 0,   dur: 0.85 },
  attack:    { dx: 140,  dy: 30,  dur: 0.85 },
  authz:     { dx: 0,    dy: 120, dur: 0.85 },
  hammer:    { dx: -120, dy: 60,  dur: 0.80 },
  phone:     { dx: 120,  dy: 60,  dur: 0.80 },
  link:      { dx: 90,   dy: 70,  dur: 0.85 },
};
export const EXIT = {
  pain:      { dx: 180,  dy: -80, dur: 0.32 },
  title:     { dx: 0,    dy: -120, dur: 0.32 },
  capture:   { dx: 200,  dy: -60, dur: 0.32 },
  intercept: { dx: -210, dy: 80,  dur: 0.32 },
  repeater:  { dx: -180, dy: -50, dur: 0.30 },
  attack:    { dx: 200,  dy: -50, dur: 0.30 },
  authz:     { dx: 0,    dy: -130, dur: 0.30 },
  hammer:    { dx: 160,  dy: -80, dur: 0.30 },
  phone:     { dx: -160, dy: -70, dur: 0.30 },
  link:      { dx: 0,    dy: -140, dur: 0.34 },
};
export function cardOffset(id, t, t0, t1) {
  let ox = 0, oy = 0;
  const e = ENTRY[id], x = EXIT[id];
  if (e) { const k = 1 - glide(seg(t, t0, t0 + e.dur)); ox += e.dx * k; oy += e.dy * k; }
  if (x) { const k = ease.inCubic(seg(t, t1 - x.dur, t1)); ox += x.dx * k; oy += x.dy * k; }
  return { ox, oy };
}

// ── 版面：主元素中心/宽度（设计坐标 1920×1080）与源裁切（1440×900 截图坐标）──
export const LAYOUT = {
  pain:      { cx: 960, cy: 690, w: 1120 },
  title:     { cx: 960, cy: 660, w: 1100 },
  capture:   { cx: 790, cy: 668, w: 940, crop: [0, 0, 1440, 900],
               mini: { cx: 1545, cy: 342, w: 430, crop: [0, 0, 1440, 900] } },
  intercept: { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  repeater:  { cx: 890, cy: 700, w: 1020, crop: [0, 0, 1440, 900],
               panel: { cx: 1660, cy: 476, w: 440, crop: [628, 56, 796, 560] } },
  attack:    { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  authz:     { cx: 960, cy: 655, w: 1200 },
  hammer:    { cx: 800, cy: 690, w: 980, crop: [0, 0, 1440, 900] },
  phone:     { cx: 960, cy: 660, w: 1180 },
  link:      { cx: 960, cy: 660, w: 1220 },
};

// 高亮环（截图源坐标）；cue 时间从 timeline CUES 的 ring 字段读取。
export const RINGS = {
  capture:   { row1:    [14, 166, 762, 38] },
  intercept: { forward: [1322, 793, 108, 36] },
  repeater:  { send:    [686, 87, 74, 32] },
  attack:    { url:     [972, 114, 112, 22], param: [838, 252, 72, 24] },
};

/** 校验用：某镜内截图的有效放大倍率上界（≤1.30 见 check-motion）。 */
export function maxMagnification(id) {
  const L = LAYOUT[id];
  if (!L || !L.crop) return 0;
  const t = SHOTS.find(s => s.id === id);
  let zmax = 0;
  for (let tt = t.t0; tt < t.t1 - 1e-6; tt += 0.05) zmax = Math.max(zmax, camZoom(tt) + Math.abs(whipAt(tt).dz));
  return (L.w / L.crop[2]) * zmax;
}

/** 校验用：主卡中心的世界坐标（含入场/出场偏移）。 */
export function mainCardPoint(id, t, t0, t1) {
  const L = LAYOUT[id];
  if (!L) return null;
  const { ox, oy } = cardOffset(id, t, t0, t1);
  return { x: L.cx + ox, y: L.cy + oy };
}
