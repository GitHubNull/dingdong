// 校验「无静止切」契约与防糊上限。用法: node check-motion.mjs <version-dir>
import { pathToFileURL } from 'node:url';
const V = process.argv[2];
if (!V) { console.error('usage: node check-motion.mjs <version-dir>'); process.exit(2); }
const M = await import(pathToFileURL(`${V}/scene-motion.js`).href);
const { SHOTS } = await import(pathToFileURL(`${V}/timeline.js`).href);
const W = 1920, H = 1080;

const camPt = t => M.worldToScreen({ x: 1200, y: 860 }, M.cardCameraAt(t, W, H), W, H);
const cardPt = t => {
  const s = M.shotAt(t);
  const p = M.mainCardPoint(s.id, t, s.t0, s.t1);
  if (!p) return camPt(t);
  return M.worldToScreen(p, M.cardCameraAt(t, W, H), W, H);
};
const move = (fn, t0, t1) => { const a = fn(t0), b = fn(t1); return Math.hypot(b.x - a.x, b.y - a.y); };

const fails = [];
// 1) 每个切点 ±3 帧内任意相邻帧位移 ≥3px（相机层，含 whip 与 zoom）
for (const c of M.CUTS) {
  for (let dt = -3; dt <= 1; dt++) {
    const d = move(camPt, c.t + dt / 30, c.t + (dt + 1) / 30);
    if (d < 3) fails.push(`切点 ${c.t}s: ${dt}/30→${dt + 1}/30 仅 ${d.toFixed(2)}px/帧`);
  }
}
// 2) 入镜已在动：每镜前 0.2s 平均 ≥250px/s
for (const s of SHOTS) {
  if (s.id === 'endcard' || s.id === 'finale') continue;
  const v = move(cardPt, s.t0, s.t0 + 0.2) / 0.2;
  if (v < 250) fails.push(`镜头 ${s.id} 入镜速度 ${v.toFixed(0)}px/s < 250`);
}
// 3) 出场加速：每镜最后 0.2s 平均 ≥300px/s
for (const s of SHOTS) {
  if (s.id === 'endcard' || s.id === 'finale') continue;
  const v = move(cardPt, s.t1 - 0.2, s.t1 - 1 / 60) / (0.2 - 1 / 60);
  if (v < 300) fails.push(`镜头 ${s.id} 出场速度 ${v.toFixed(0)}px/s < 300`);
}
// 4) 截图有效放大 ≤1.30（防糊）
for (const id of Object.keys(M.LAYOUT)) {
  const m = M.maxMagnification(id);
  if (m > 1.3) fails.push(`镜头 ${id} 有效放大 ${m.toFixed(2)} > 1.30`);
}
// 5) 落版仍在动：末镜内每 0.5s 相机参考点位移 >0.5px
const lastShot = SHOTS[SHOTS.length - 1];
for (let t = lastShot.t0 + 0.5; t < lastShot.t1 - 0.5; t += 0.5) {
  const d = move(camPt, t, t + 0.5);
  if (d < 0.5) fails.push(`落版 ${t}s→${t + 0.5}s 几乎静止 (${d.toFixed(2)}px)`);
}
if (fails.length) { console.error('✗ check-motion:\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`✓ check-motion: ${M.CUTS.length} 个切点全部带速；入镜 ≥250px/s、出场 ≥300px/s；有效放大 ≤1.30；落版持续推近`);
