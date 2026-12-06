// vo-assemble.mjs — 把逐句旁白按 VO 排槽拼成片长精确的 narration.wav，并写 segments.json。
// 用法: node vo-assemble.mjs <version-dir> <tag> [duration]（缺省从版本 timeline.js 读 DUR）
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [, , project, tag, durArg] = process.argv;
if (!project || !tag) { console.error('usage: node vo-assemble.mjs <version-dir> <tag> [duration]'); process.exit(2); }
const root = path.resolve(project);
let DUR = Number(durArg || 0);
if (!DUR) {
  const timeline = await import(pathToFileURL(path.join(root, 'timeline.js')).href);
  DUR = Number(timeline.DUR);
}
if (!(DUR > 0 && DUR <= 1200)) { console.error(`✗ 无效片长 ${DUR}`); process.exit(1); }
const data = JSON.parse(readFileSync(path.join(root, 'audio', `vo-measured-${tag}.json`), 'utf8'));
const segs = data.segments;

const over = segs.filter(s => s.dur > Number(s.max) + 1e-6);
if (over.length) {
  console.error('✗ 超槽位：' + over.map(s => `${s.id} ${s.dur}s>${s.max}s`).join(', '));
  console.error('  以更高语速重跑（缓存按 text/voice/rate 分键），仍超则删字——只删不加。');
  process.exit(1);
}
for (let i = 0; i < segs.length; i++) {
  if (segs[i].at + segs[i].dur > DUR + 0.002) { console.error(`✗ ${segs[i].id} 结束超出片长 ${DUR}s`); process.exit(1); }
  if (i && segs[i].at < segs[i - 1].at + segs[i - 1].dur - 1e-6) { console.error(`✗ 排槽重叠：${segs[i - 1].id} → ${segs[i].id}`); process.exit(1); }
}

const args = ['-v', 'error', '-nostdin', '-y'];
for (const s of segs) args.push('-i', path.resolve(root, s.file));
args.push('-f', 'lavfi', '-t', String(DUR), '-i', 'anullsrc=r=48000:cl=stereo');
const filters = [], labels = [`[${segs.length}:a]`];
segs.forEach((s, i) => {
  const ms = Math.round(s.at * 1000);
  filters.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`);
  labels.push(`[v${i}]`);
});
filters.push(`${labels.join('')}amix=inputs=${labels.length}:duration=longest:normalize=0,atrim=duration=${DUR}[out]`);
const out = path.join(root, 'audio', 'narration.wav');
execFileSync('ffmpeg', [...args, '-filter_complex', filters.join(';'), '-map', '[out]', '-t', String(DUR),
  '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', out]);

const measured = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' }).trim());
if (Math.abs(measured - DUR) > 0.01) { console.error(`✗ narration.wav 时长 ${measured}s ≠ ${DUR}s`); process.exit(1); }

const segments = segs.map(s => ({ id: s.id, text: s.text, start: s.at, end: +(s.at + s.dur).toFixed(3) }));
writeFileSync(path.join(root, 'audio', 'segments.json'), JSON.stringify({ segments }, null, 2) + '\n');
console.log(`✓ narration.wav ${measured.toFixed(3)}s · ${segs.length} 句 → audio/segments.json`);
