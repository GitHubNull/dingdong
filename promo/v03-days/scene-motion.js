// scene-motion.js — v03 相机 / 切点速度契约 / 版面锚点。纯函数，无 DOM，
// 页面（scene.js）与 Node 审计脚本（check-motion.mjs）共用同一套公式。
import { SHOTS } from './timeline.js';
import { seg, glide, ease, clamp } from './motion.js';

export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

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

// 桌面前景保持"锁定"：只做小幅推拉/横移；切点仍带速度。
const KT = [0, 40, 90, 140, 195, 250, 305, 355, 400, 455, 474, 480];
const KZ = [1.02, 1.00, 1.02, 1.00, 1.02, 1.00, 1.02, 1.00, 1.03, 1.00, 1.10, 1.16];
const KX = [12, -12, 10, -10, 12, -10, 10, -10, 10, -6, 26, 44];
const KY = [4, -4, 4, -4, 4, -4, 4, -4, 4, -4, 10, 16];
export const camZoom = t => catmull(t, KT, KZ);
export const camPanX = t => catmull(t, KT, KX);
export const camPanY = t => catmull(t, KT, KY);

export const CUTS = [
  { t: 40.0,  ax: 55, az: 0.012 },
  { t: 90.0,  ax: -58, az: 0.012 },
  { t: 140.0, ax: 56, az: 0.012 },
  { t: 195.0, ax: -55, az: 0.012 },
  { t: 250.0, ax: 58, az: 0.012 },
  { t: 305.0, ax: -56, az: 0.012 },
  { t: 355.0, ax: 55, az: 0.014 },
  { t: 400.0, ax: -58, az: 0.014 },
  { t: 455.0, ax: 48, az: 0.012 },
];
const WHIP_HALF = 0.23;
export function whipAt(t) {
  let dx = 0, dz = 0;
  for (const c of CUTS) {
    const k = (t - c.t) / WHIP_HALF;
    if (k > -1 && k < 1) { const s = Math.sin(Math.PI * k); dx += c.ax * s; dz += c.az * s; }
  }
  return { dx, dz };
}

export function cardCameraAt(t, W = DESIGN_W, H = DESIGN_H) {
  const w = whipAt(t);
  return { sx: W / 2 + camPanX(t) + w.dx * 0.5, sy: H / 2 + camPanY(t), z: camZoom(t) + w.dz };
}
export function worldToScreen(p, cam, W = DESIGN_W, H = DESIGN_H) {
  return { x: cam.sx + cam.z * (p.x - W / 2), y: cam.sy + cam.z * (p.y - H / 2) };
}

// 入场（已在动）与出场（加速）：锚点 = 该幕主视窗中心。
export const ENTRY = {
  open:      { dx: 120, dy: 40, dur: 0.70 },
  capture:   { dx: -140, dy: 30, dur: 0.70 },
  intercept: { dx: -140, dy: 30, dur: 0.70 },
  repeater:  { dx: 140, dy: 30, dur: 0.70 },
  attack:    { dx: -140, dy: 30, dur: 0.70 },
  authz:     { dx: 140, dy: 40, dur: 0.70 },
  hammer:    { dx: -140, dy: 40, dur: 0.70 },
  plugin:    { dx: 150, dy: 30, dur: 0.65 },
  phone:     { dx: -150, dy: 40, dur: 0.65 },
};
export const EXIT = {
  open:      { dx: 180, dy: -50, dur: 0.30 },
  capture:   { dx: -180, dy: 50, dur: 0.30 },
  intercept: { dx: -180, dy: 50, dur: 0.30 },
  repeater:  { dx: 180, dy: 40, dur: 0.30 },
  attack:    { dx: -180, dy: 40, dur: 0.30 },
  authz:     { dx: 180, dy: -40, dur: 0.30 },
  hammer:    { dx: -180, dy: -40, dur: 0.30 },
  plugin:    { dx: 180, dy: 40, dur: 0.28 },
  phone:     { dx: -180, dy: 50, dur: 0.28 },
};
export function cardOffset(id, t, t0, t1) {
  let ox = 0, oy = 0;
  const e = ENTRY[id], x = EXIT[id];
  if (e) { const k = 1 - glide(seg(t, t0, t0 + e.dur)); ox += e.dx * k; oy += e.dy * k; }
  if (x) { const k = ease.inCubic(seg(t, t1 - x.dur, t1)); ox += x.dx * k; oy += x.dy * k; }
  return { ox, oy };
}

// 版面锚点（主视窗中心；crop 用于截图卡防糊校验）。
export const LAYOUT = {
  open:      { cx: 340, cy: 500, w: 600 },
  capture:   { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  intercept: { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  repeater:  { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  attack:    { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  authz:     { cx: 1250, cy: 540, w: 1100 },
  hammer:    { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  plugin:    { cx: 1250, cy: 540, w: 1050, crop: [0, 0, 1440, 900] },
  phone:     { cx: 1250, cy: 540, w: 1100 },
};

export function maxMagnification(id) {
  const L = LAYOUT[id];
  if (!L || !L.crop) return 0;
  const t = SHOTS.find(s => s.id === id);
  let zmax = 0;
  for (let tt = t.t0; tt < t.t1 - 1e-6; tt += 0.05) zmax = Math.max(zmax, camZoom(tt) + Math.abs(whipAt(tt).dz));
  return (L.w / L.crop[2]) * zmax;
}

export function mainCardPoint(id, t, t0, t1) {
  const L = LAYOUT[id];
  if (!L) return null;
  const { ox, oy } = cardOffset(id, t, t0, t1);
  return { x: L.cx + ox, y: L.cy + oy };
}
