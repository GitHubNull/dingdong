// scene-motion.js — 相机 / 切点速度契约 / 版面常量。纯函数，无 DOM，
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

// 切点时刻 = 小节线；数值为镜头连续推拉/横移的骨架（z ∈ [0.96, 1.16] 保证文字与截图不糊）。
const KT = [0, 5, 10, 15, 20, 22.5, 27.5, 32.5, 35, 40, 45];
const KZ = [1.06, 1.00, 1.05, 1.07, 1.13, 0.98, 1.04, 1.06, 0.98, 1.03, 1.10];
const KX = [20, -30, 25, -25, 30, -35, 20, -25, 30, -20, 10];
const KY = [10, -8, 6, -10, 8, 4, -6, -4, 6, -6, 4];
export const camZoom = t => catmull(t, KT, KZ);
export const camPanX = t => catmull(t, KT, KX);
export const camPanY = t => catmull(t, KT, KY);

// ── 切点速度凸包：位移在切点为 0、导数最大（whip 经过切点，配合 --subframes 产生真实拖影）──
export const CUTS = [
  { t: 5.0,  ax: -70, az: 0.00 },
  { t: 10.0, ax: 80,  az: 0.02, post: 0.07 },
  { t: 15.0, ax: -90, az: 0.03 },
  { t: 20.0, ax: -60, az: -0.03 },
  { t: 22.5, ax: 90,  az: 0.02, post: 0.09 },
  { t: 27.5, ax: -80, az: 0.02 },
  { t: 32.5, ax: 85,  az: 0.03 },
  { t: 35.0, ax: -70, az: -0.02 },
  { t: 40.0, ax: 0,   az: 0.06 },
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

// ── 每镜卡片的入场（已在动）与出场（加速）偏移 ──
export const ENTRY = {
  history:   { dx: 160,  dy: 40,  dur: 0.90 },
  detail:    { dx: 90,   dy: 30,  dur: 0.90 },
  intercept: { dx: 40,   dy: 130, dur: 0.80 },
  repeater:  { dx: -160, dy: 0,   dur: 0.85 },
  intruder:  { dx: 140,  dy: 30,  dur: 0.85 },
  filter:    { dx: -120, dy: 0,   dur: 0.85 },
  hammer:    { dx: 0,    dy: 110, dur: 0.70 },
  toolkit:   { dx: 0,    dy: 120, dur: 0.75 },
  quickstart:{ dx: 0,    dy: 90,  dur: 0.95 },
};
export const EXIT = {
  history:   { dx: 220,  dy: -60, dur: 0.32 },
  detail:    { dx: -200, dy: -40, dur: 0.30 },
  intercept: { dx: -220, dy: 90,  dur: 0.32 },
  repeater:  { dx: -180, dy: -50, dur: 0.30 },
  intruder:  { dx: 200,  dy: -50, dur: 0.30 },
  filter:    { dx: -190, dy: 0,   dur: 0.30 },
  hammer:    { dx: 0,    dy: -130, dur: 0.28 },
  toolkit:   { dx: 0,    dy: -110, dur: 0.30 },
  quickstart:{ dx: 0,    dy: -140, dur: 0.35 },
};
export function cardOffset(id, t, t0, t1) {
  let ox = 0, oy = 0;
  const e = ENTRY[id], x = EXIT[id];
  if (e) { const k = 1 - glide(seg(t, t0, t0 + e.dur)); ox += e.dx * k; oy += e.dy * k; }
  if (x) { const k = ease.inCubic(seg(t, t1 - x.dur, t1)); ox += x.dx * k; oy += x.dy * k; }
  return { ox, oy };
}

// ── 版面：卡片中心/宽度（设计坐标 1920×1080）与源裁切（1440×900 截图坐标）──
export const LAYOUT = {
  history:    { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  detail:     { cx: 960, cy: 680, wFrom: 1120, wTo: 760, cropFrom: [0, 0, 1440, 900], cropTo: [795, 100, 645, 470] },
  intercept:  { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  repeater:   { cx: 900, cy: 700, w: 1080, crop: [0, 0, 1440, 900],
                panel: { cx: 1655, cy: 500, w: 470, crop: [628, 56, 796, 560] } },
  intruder:   { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  filter:     { cx: 960, cy: 690, w: 1240, crop: [28, 55, 1372, 790] },
  quickstart: { cx: 960, cy: 690, w: 1120, crop: [0, 0, 1440, 900] },
  hammer:     { cx: 960, cy: 700, w: 1120 },
  toolkit:    { cx: 960, cy: 700, w: 1400 },
};

// 高亮环（截图源坐标）；cue 时间从 timeline CUES 的 ring 字段读取。
export const RINGS = {
  history:   { row1:     [14, 166, 762, 38] },
  detail:    { json:     [838, 334, 372, 94] },
  intercept: { editline: [740, 304, 320, 26], forward: [1322, 793, 108, 36] },
  repeater:  { send:     [686, 87, 74, 32] },
  intruder:  { url:      [972, 114, 112, 22], param: [838, 252, 72, 24] },
  filter:    { expr:     [78, 410, 418, 34], apply: [1333, 792, 76, 36] },
};

/** 校验用：某镜内截图的有效放大倍率上界（≤1.30 见 check-motion）。 */
export function maxMagnification(id) {
  const L = LAYOUT[id];
  if (!L || (!L.crop && !L.cropTo)) return 0;
  const t = SHOTS.find(s => s.id === id);
  let zmax = 0;
  for (let tt = t.t0; tt < t.t1 - 1e-6; tt += 0.05) zmax = Math.max(zmax, camZoom(tt) + Math.abs(whipAt(tt).dz));
  if (id === 'detail') return (L.wTo / L.cropTo[2]) * zmax;
  return (L.w / L.crop[2]) * zmax;
}

/** 校验用：主卡中心的世界坐标（含入场/出场偏移）。 */
export function mainCardPoint(id, t, t0, t1) {
  const L = LAYOUT[id];
  if (!L) return null;
  const { ox, oy } = cardOffset(id, t, t0, t1);
  return { x: L.cx + ox, y: L.cy + oy };
}
