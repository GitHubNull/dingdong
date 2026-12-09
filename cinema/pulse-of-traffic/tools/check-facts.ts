import {readdir, readFile, stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {COPY_EN} from '../src/content/copy.en-US';
import {COPY_ZH} from '../src/content/copy.zh-CN';
import {FACTS, FORBIDDEN_COPY, UI_MACRO_SECONDS} from '../src/content/facts';
import {PICTURE_CUES} from '../src/content/cues.picture';
import {SOUND_CUES} from '../src/content/cues.sound';
import {CHUNK_FRAMES, DURATION, FPS, SHOTS, TOTAL_FRAMES, TOTAL_SAMPLES, validateTimeline} from '../src/film/timeline';
import {PROJECT_ROOT} from './chunks';

const REPO_ROOT = resolve(PROJECT_ROOT, '../..');

function sameShape(a: unknown, b: unknown, path = 'copy'): string[] {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) || Array.isArray(b)) {
    return typeof a === typeof b ? [] : [`${path} 中英类型不一致`];
  }
  const left = Object.keys(a).sort();
  const right = Object.keys(b).sort();
  const errors = left.join('|') === right.join('|') ? [] : [`${path} 中英键不一致`];
  for (const key of left) {
    if (key in b) errors.push(...sameShape((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`));
  }
  return errors;
}

async function checkContent(errors: string[]): Promise<number> {
  async function visit(dir: string): Promise<number> {
    let count = 0;
    for (const entry of await readdir(dir, {withFileTypes: true})) {
      const path = resolve(dir, entry.name);
      if (entry.isDirectory()) { count += await visit(path); continue; }
      if (!/\.tsx?$/.test(entry.name) || path.endsWith('/content/facts.ts')) continue;
      count++;
      const text = await readFile(path, 'utf8');
      for (const phrase of FORBIDDEN_COPY) {
        if (text.toLowerCase().includes(phrase.toLowerCase())) errors.push(`${path.slice(PROJECT_ROOT.length)} 含禁语「${phrase}」`);
      }
    }
    return count;
  }
  return visit(resolve(PROJECT_ROOT, 'src'));
}

async function checkEvidence(errors: string[]): Promise<void> {
  const ids = new Set<string>();
  for (const fact of FACTS) {
    if (!fact.id || ids.has(fact.id)) errors.push(`事实 ID 为空或重复: ${fact.id}`);
    ids.add(fact.id);
    if (!fact.claim.trim() || !fact.evidence.trim()) errors.push(`${fact.id} 缺少 claim/evidence`);
    for (const phrase of FORBIDDEN_COPY) if (fact.claim.includes(phrase)) errors.push(`${fact.id} 的 claim 含禁语「${phrase}」`);
    for (const reference of fact.evidence.split(';').map(item => item.trim())) {
      const file = reference.replace(/:\d+(?::\d+)?$/, '');
      if (!file.includes('/')) continue;
      if (file.includes('..') || file.startsWith('/')) { errors.push(`${fact.id} 证据路径越界: ${file}`); continue; }
      await stat(resolve(REPO_ROOT, file)).catch(() => errors.push(`${fact.id} 证据不存在: ${file}`));
    }
  }
}

function checkCues(errors: string[]): void {
  if (FPS !== 60 || TOTAL_FRAMES !== 6120 || DURATION !== 102 || CHUNK_FRAMES !== 120) {
    errors.push(`时间轴规格应为 60fps/6120帧/102秒/120帧分块，实际 ${FPS}/${TOTAL_FRAMES}/${DURATION}/${CHUNK_FRAMES}`);
  }
  if (TOTAL_SAMPLES !== DURATION * 48000) errors.push('音频采样数与时长不一致');
  if (SHOTS.length !== 9) errors.push(`必须有九镜，实际 ${SHOTS.length}`);
  for (const [name, cues] of [['画面', PICTURE_CUES], ['声音', SOUND_CUES]] as const) {
    let previous = -Infinity;
    cues.forEach((cue, index) => {
      if (!Number.isFinite(cue.at) || cue.at < 0 || cue.at >= DURATION) errors.push(`${name} cue ${index} 越界: ${cue.at}`);
      if (cue.at < previous) errors.push(`${name} cue ${index} 未按时间排序`);
      previous = cue.at;
    });
  }
  if (UI_MACRO_SECONDS.some(value => !Number.isFinite(value) || value <= 0)) errors.push('UI_MACRO_SECONDS 必须全部为正数');
}

async function main() {
  const errors = validateTimeline();
  checkCues(errors);
  errors.push(...sameShape(COPY_ZH, COPY_EN));
  const contentFiles = await checkContent(errors);
  await checkEvidence(errors);
  if (errors.length) {
    for (const error of errors) console.error(`FAIL ${error}`);
    throw new Error(`事实/文案/时间轴检查共 ${errors.length} 项失败`);
  }
  console.log(`PASS 事实 ${FACTS.length} 条、禁语 ${FORBIDDEN_COPY.length} 条、内容文件 ${contentFiles} 个、九镜时间轴与声画 cue 均有效`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
