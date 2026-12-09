import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir, readFile, readdir, rename, stat, writeFile} from 'node:fs/promises';
import {dirname, isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export const PROJECT_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const CHUNK_FRAMES = 120;
export const PROFILES = {
  preview: {width: 1280, height: 540},
  final: {width: 2560, height: 1080},
} as const;

export type ProfileName = keyof typeof PROFILES;
export type Args = Record<string, string | boolean>;
export interface FilmInfo {width: number; height: number; fps: number; totalFrames: number}
export interface RenderConfig extends FilmInfo {profile: ProfileName; chunkFrames: number}
export interface ChunkJob {index: number; start: number; end: number}
export interface ChunkManifest {
  schema: 1;
  status: 'complete';
  chunk: number;
  start: number;
  end: number;
  frameCount: number;
  config: RenderConfig;
  sourceHash: string;
  assetHash: string;
  video: {file: string; sha256: string; bytes: number};
  createdAt: string;
}

export function parseArgs(argv = process.argv.slice(2)): Args {
  const result: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) throw new Error(`无法识别位置参数: ${token}`);
    const equal = token.indexOf('=');
    if (equal > 2) {
      result[token.slice(2, equal)] = token.slice(equal + 1);
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      result[token.slice(2)] = argv[++i];
    } else {
      result[token.slice(2)] = true;
    }
  }
  return result;
}

export function stringArg(args: Args, name: string): string | undefined {
  const value = args[name];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value) throw new Error(`--${name} 需要一个值`);
  return value;
}

export function numberArg(args: Args, name: string, fallback: number): number {
  const raw = stringArg(args, name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) throw new Error(`--${name} 必须是整数`);
  return value;
}

export function profileArg(args: Args): ProfileName {
  const value = stringArg(args, 'profile') ?? 'final';
  if (value !== 'preview' && value !== 'final') throw new Error('--profile 仅支持 preview 或 final');
  return value;
}

export async function outputDir(args: Args, root = PROJECT_ROOT): Promise<string> {
  const supplied = stringArg(args, 'out');
  if (supplied && !isAbsolute(supplied)) throw new Error('--out 必须是绝对路径');
  const out = supplied ? resolve(supplied) : resolve(root, 'out');
  await mkdir(out, {recursive: true});
  return out;
}

export function chunkName(index: number): string {
  return `chunk-${String(index).padStart(4, '0')}`;
}

export function chunkJobs(config: RenderConfig, start: number, end: number): ChunkJob[] {
  if (start < 0 || end > config.totalFrames || start >= end) throw new Error('帧范围无效（end 为开区间）');
  if (start % config.chunkFrames !== 0 || (end % config.chunkFrames !== 0 && end !== config.totalFrames)) {
    throw new Error(`--start/--end 必须按 ${config.chunkFrames} 帧对齐（末尾除外）`);
  }
  const jobs: ChunkJob[] = [];
  for (let at = start; at < end; at += config.chunkFrames) {
    jobs.push({index: Math.floor(at / config.chunkFrames), start: at, end: Math.min(end, at + config.chunkFrames)});
  }
  return jobs;
}

export async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const data of createReadStream(path)) hash.update(data as Buffer);
  return hash.digest('hex');
}

async function filesUnder(root: string, entry: string): Promise<string[]> {
  const absolute = resolve(root, entry);
  let info;
  try { info = await stat(absolute); } catch { return []; }
  if (info.isFile()) return [absolute];
  if (!info.isDirectory()) throw new Error(`哈希输入不是文件或目录: ${entry}`);
  const result: string[] = [];
  for (const item of await readdir(absolute, {withFileTypes: true})) {
    if (item.isSymbolicLink()) throw new Error(`哈希输入不允许符号链接: ${relative(root, resolve(absolute, item.name))}`);
    result.push(...await filesUnder(root, relative(root, resolve(absolute, item.name))));
  }
  return result;
}

export async function hashEntries(root: string, entries: string[]): Promise<string> {
  const files = (await Promise.all(entries.map(entry => filesUnder(root, entry)))).flat();
  const unique = [...new Set(files)].sort((a, b) => a.localeCompare(b));
  const hash = createHash('sha256');
  for (const file of unique) {
    const name = relative(root, file).split(sep).join('/');
    hash.update(name); hash.update('\0');
    for await (const data of createReadStream(file)) hash.update(data as Buffer);
    hash.update('\0');
  }
  return hash.digest('hex');
}

export async function sourceHashes(root: string): Promise<{sourceHash: string; assetHash: string}> {
  const source = ['src', 'tools', 'index.html', 'render.html', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'vite.config.mts'];
  return {sourceHash: await hashEntries(root, source), assetHash: await hashEntries(root, ['assets'])};
}

export function chunkPaths(chunksDir: string, index: number) {
  const base = resolve(chunksDir, chunkName(index));
  return {video: `${base}.mp4`, json: `${base}.json`};
}

export async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), {recursive: true});
  const temporary = `${path}.tmp-${process.pid}-${Math.random().toString(16).slice(2)}`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, path);
}

export async function readManifest(path: string): Promise<ChunkManifest> {
  return JSON.parse(await readFile(path, 'utf8')) as ChunkManifest;
}

export async function resumeReason(
  chunksDir: string,
  job: ChunkJob,
  config: RenderConfig,
  hashes: {sourceHash: string; assetHash: string},
): Promise<string | undefined> {
  try {
    const paths = chunkPaths(chunksDir, job.index);
    const manifest = await readManifest(paths.json);
    const expected = JSON.stringify({job, config, hashes});
    const actual = JSON.stringify({
      job: {index: manifest.chunk, start: manifest.start, end: manifest.end},
      config: manifest.config,
      hashes: {sourceHash: manifest.sourceHash, assetHash: manifest.assetHash},
    });
    if (manifest.schema !== 1 || manifest.status !== 'complete' || expected !== actual ||
        manifest.frameCount !== job.end - job.start || manifest.video.file !== `${chunkName(job.index)}.mp4`) {
      return '清单配置、帧数或哈希已变化';
    }
    const info = await stat(paths.video);
    if (info.size !== manifest.video.bytes || await sha256File(paths.video) !== manifest.video.sha256) return '视频文件与清单不符';
    return undefined;
  } catch { return '清单或视频不存在/不可读'; }
}
