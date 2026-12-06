// vo-ab.mjs — 用已测量的三句样音拼 A/B 试听 mp3（n01/n10/n19 连播）。
// 用法: node vo-ab.mjs <version-dir> <tag>   → audio/ab-<tag>.mp3
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const [, , project, tag] = process.argv;
if (!project || !tag) { console.error('usage: node vo-ab.mjs <version-dir> <tag>'); process.exit(2); }
const root = path.resolve(project);
const data = JSON.parse(readFileSync(path.join(root, 'audio', `vo-measured-${tag}.json`), 'utf8'));
const files = data.segments.map(s => path.resolve(root, s.file));
const listFile = path.join(root, 'audio', `ab-${tag}.txt`);
writeFileSync(listFile, files.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
const out = path.join(root, 'audio', `ab-${tag}.mp3`);
execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
  '-c:a', 'libmp3lame', '-q:a', '2', out]);
console.log(`✓ ${out}`);
