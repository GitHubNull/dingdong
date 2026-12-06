// 禁色：紫 260–300° / 品红 300–340° / 橙 20–45°。零依赖（Node + ffmpeg rawvideo 管道）。
// 品牌金带（#C9A45C / #E8C97A 及其透明合成）为 v02 实验记录层授权色：H 32–46°、S 0.24–0.68、
// V 0.55–0.98；高饱和橙/琥珀（S>0.68，如 #F97316）仍被禁。
//   node check-palette.mjs --source <version-dir>   源码色值审计（设计 token，S≥0.20 即 FAIL）
//   node check-palette.mjs --dir <audit-stills-dir> 权威审计：?audit=1 遮罩截图后的设计层，任一帧 >0.05% FAIL
//   node check-palette.mjs --mp4 <final.mp4>        成片抽查（真实素材豁免，0.4% / 片尾 3% 阈值，仅防整屏事故）
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const mode = args[0];
if (!mode) { console.error('usage: check-palette.mjs --source|--dir|--mp4 <path>'); process.exit(2); }

function hsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const v = max / 255, s = max ? d / max : 0;
  let h = 0;
  if (d) h = max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return [h, s, v];
}
// 品牌金带（#C9A45C / #E8C97A 及其透明/阴影合成）为 v02 实验记录层授权色：
// H 33–46° 且（V<0.30 的暗金阴影任意 S；或 S 0.18–0.72 的亮金）。高饱和亮橙/琥珀
// （S>0.72 且照亮，如 #F97316/#F59E0B）与低色相橙（H<33，如 #B45309）仍被禁。
const brandGold = (h, s, v) => h >= 33 && h <= 46 && (v < 0.30 || (s >= 0.18 && s <= 0.72 && v <= 0.99));
const banned = (h, s, v, sMin, vMin) => !brandGold(h, s, v) && ((h >= 20 && h <= 45) || (h >= 260 && h <= 340)) && s >= sMin && v >= vMin;
const scan = (buf, sMin, vMin) => {
  let n = 0;
  for (let i = 0; i < buf.length; i += 3) {
    const [h, s, v] = hsv(buf[i], buf[i + 1], buf[i + 2]);
    if (banned(h, s, v, sMin, vMin)) n++;
  }
  return n / (buf.length / 3);
};
const rawFrame = file => execFileSync('ffmpeg',
  ['-v', 'error', '-i', file, '-vf', 'scale=480:270:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
  { maxBuffer: 8 * 1024 * 1024 });

function walk(dir) {
  const out = [];
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.name === 'node_modules' || f.name.startsWith('.')) continue;
    const p = join(dir, f.name);
    if (f.isDirectory()) out.push(...walk(p));
    else if (/\.(js|html)$/.test(f.name)) out.push(p);
  }
  return out;
}

if (mode === '--source') {
  const dir = args[1];
  const bad = [];
  for (const f of walk(dir)) {
    const hexes = new Set(readFileSync(f, 'utf8').match(/#[0-9a-fA-F]{6}\b/g) || []);
    for (const hx of hexes) {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16));
      const [h, s, v] = hsv(r, g, b);
      if (banned(h, s, v, 0.2, 0.2)) bad.push(`${f.replace(`${dir}/`, '')}: ${hx} (h=${h.toFixed(0)}° s=${s.toFixed(2)})`);
    }
  }
  if (bad.length) { console.error('✗ 源码含禁色：\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log('✓ 源码色值无紫/品红/橙');
} else if (mode === '--dir') {
  const dir = args[1];
  const files = readdirSync(dir).filter(f => f.endsWith('.png')).sort();
  if (!files.length) { console.error('✗ 目录没有 PNG（先运行 audit.sh 的审计静帧渲染）'); process.exit(1); }
  const worst = files.map(f => [scan(rawFrame(join(dir, f)), 0.25, 0.12), f]).sort((a, b) => b[0] - a[0]);
  const over = worst.filter(([frac]) => frac > 0.0005);
  console.log(`  审计帧 ${files.length} 张，最差 3 帧：` + worst.slice(0, 3).map(([f, n]) => `${n} ${(f * 100).toFixed(3)}%`).join('；'));
  if (over.length) {
    console.error('✗ 设计层出现禁色（>0.05%）：\n  ' + over.slice(0, 10).map(([f, n]) => `${n} ${(f * 100).toFixed(3)}%`).join('\n  '));
    process.exit(1);
  }
  console.log('✓ 审计静帧设计层无禁色（全部 ≤0.05%）');
} else if (mode === '--mp4') {
  const file = args[1];
  const buf = execFileSync('ffmpeg',
    ['-v', 'error', '-i', file, '-vf', 'fps=3,scale=480:270:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
    { maxBuffer: 400 * 1024 * 1024 });
  const frame = 480 * 270 * 3, nFrames = Math.floor(buf.length / frame);
  const hits = [];
  for (let f = 0; f < nFrames; f++) {
    const t = f / 3;
    const frac = scan(buf.subarray(f * frame, (f + 1) * frame), 0.3, 0.15);
    const limit = t >= 40 ? 0.03 : 0.004;
    if (frac > limit) hits.push([t, frac]);
  }
  const worst = Array.from({ length: 5 }, (_, i) => i).map(i => hits[i]).filter(Boolean);
  console.log(`  成片抽帧 ${nFrames} 张（3fps，含真实截图与金色 logo 豁免阈值）` +
    (most => (most.length ? `；超阈值 ${hits.length} 帧，最差：${worst.map(([t, f]) => `t=${t.toFixed(1)}s ${(f * 100).toFixed(2)}%`).join('；')}` : ''))(hits));
  if (hits.length) { console.error('✗ 成片禁色抽查超阈值（<40s 0.4% / ≥40s 3%）'); process.exit(1); }
  console.log('✓ 成片禁色抽查通过');
} else {
  console.error('unknown mode', mode); process.exit(2);
}
