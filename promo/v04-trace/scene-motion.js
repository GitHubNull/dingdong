// scene-motion.js — v04 相机 / 切点速度契约 / 版面锚点。纯函数，无 DOM。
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

const KT = [0, 25, 77.5, 122.5, 167.5, 232.5, 297.5, 342.5, 397.5, 447.5, 505, 550, 570];
const KZ = [1.02, 1.00, 1.02, 1.00, 1.02, 1.00, 1.02, 1.00, 1.02, 1.00, 1.02, 1.16, 1.34];
const KX = [12, -12, 10, -10, 12, -10, 10, -10, 12, -8, 10, 50, 90];
const KY = [4, -4, 4, -4, 4, -4, 4, -4, 4, -4, 4, 10, 24];
export const camZoom = t => catmull(t, KT, KZ);
export const camPanX = t => catmull(t, KT, KX);
export const camPanY = t => catmull(t, KT, KY);

export const CUTS = [
  { t: 25.0,  ax: 55, az: 0.012 },
  { t: 77.5,  ax: -58, az: 0.012 },
  { t: 122.5, ax: 56, az: 0.012 },
  { t: 167.5, ax: -55, az: 0.012 },
  { t: 232.5, ax: 58, az: 0.012 },
  { t: 297.5, ax: -56, az: 0.012 },
  { t: 342.5, ax: 55, az: 0.014 },
  { t: 397.5, ax: -58, az: 0.014 },
  { t: 447.5, ax: 52, az: 0.012 },
  { t: 505.0, ax: -48, az: 0.012 },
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

export const ENTRY = {
  cold:       { dx: 220, dy: 40, dur: 0.60 },
  baseline:   { dx: -220, dy: 40, dur: 0.60 },
  anomaly:    { dx: 220, dy: 40, dur: 0.60 },
  redherring: { dx: -220, dy: 40, dur: 0.60 },
  reversal:   { dx: 220, dy: 40, dur: 0.60 },
  confession: { dx: -220, dy: 40, dur: 0.60 },
  phone:      { dx: 220, dy: 40, dur: 0.60 },
  proof:      { dx: -220, dy: 40, dur: 0.60 },
  report:     { dx: 220, dy: 40, dur: 0.60 },
  reconcile:  { dx: -220, dy: 40, dur: 0.60 },
  close:      { dx: 220, dy: 40, dur: 0.60 },
};
export const EXIT = {
  cold:       { dx: 240, dy: -40, dur: 0.30 },
  baseline:   { dx: -240, dy: 40, dur: 0.30 },
  anomaly:    { dx: 240, dy: 40, dur: 0.30 },
  redherring: { dx: -240, dy: 40, dur: 0.30 },
  reversal:   { dx: 240, dy: -40, dur: 0.30 },
  confession: { dx: -240, dy: -40, dur: 0.30 },
  phone:      { dx: 240, dy: 40, dur: 0.30 },
  proof:      { dx: -240, dy: 40, dur: 0.30 },
  report:     { dx: 240, dy: -40, dur: 0.30 },
  reconcile:  { dx: -240, dy: -40, dur: 0.30 },
  close:      { dx: 240, dy: 30, dur: 0.30 },
};
export function cardOffset(id, t, t0, t1) {
  let ox = 0, oy = 0;
  const e = ENTRY[id], x = EXIT[id];
  if (e) { const k = 1 - glide(seg(t, t0, t0 + e.dur)); ox += e.dx * k; oy += e.dy * k; }
  if (x) { const k = ease.inCubic(seg(t, t1 - x.dur, t1)); ox += x.dx * k; oy += x.dy * k; }
  return { ox, oy };
}

export const LAYOUT = {
  cold:       { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  reversal:   { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  close:      { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  baseline:   { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  anomaly:    { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  redherring: { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  confession: { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  phone:      { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  proof:      { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  report:     { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
  reconcile:  { cx: 1180, cy: 580, w: 980, crop: [0, 0, 1440, 900] },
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
