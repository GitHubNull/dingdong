import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {FPS, SHOTS} from '../src/film/timeline';
import {PROJECT_ROOT, outputDir, parseArgs, writeJsonAtomic} from './chunks';

function run(command: string, args: string[]): Promise<void> {
  const child = spawn(command, args, {stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data}`.slice(-20000); });
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? done() : reject(new Error(`${command} 退出码 ${code}\n${stderr}`)));
  });
}

function filterText(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll(':', '\\:').replaceAll("'", "\\'");
}

export interface QaFramesResult {
  frames: Array<{id: string; index: number; frame: number; seconds: number; path: string}>;
  contactSheet: string;
  poster: string;
}

export async function makeQaFrames(video: string, out: string): Promise<QaFramesResult> {
  const qaDir = resolve(out, 'qa');
  const framesDir = resolve(qaDir, 'frames');
  await mkdir(framesDir, {recursive: true});
  const frames: QaFramesResult['frames'] = [];
  for (const shot of SHOTS) {
    const frame = Math.floor((shot.start + shot.end - 1) / 2);
    const seconds = frame / FPS;
    const path = resolve(framesDir, `${String(shot.index + 1).padStart(2, '0')}-${shot.id}.png`);
    await run('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-ss', seconds.toFixed(6), '-i', video,
      '-map', '0:v:0', '-frames:v', '1', path,
    ]);
    frames.push({id: shot.id, index: shot.index, frame, seconds, path});
  }
  const font = resolve(PROJECT_ROOT, 'assets/fonts/NotoSansCJK-Regular.ttc');
  const filters = frames.map((item, index) => {
    const label = `${String(index + 1).padStart(2, '0')}  ${item.id}  ${item.seconds.toFixed(2)}s`;
    return `[${index}:v]scale=640:270:flags=lanczos,drawtext=fontfile='${filterText(font)}':text='${filterText(label)}':fontcolor=white:fontsize=24:box=1:boxcolor=black@0.65:boxborderw=8:x=16:y=16[v${index}]`;
  });
  const layout = frames.map((_, index) => `${(index % 3) * 640}_${Math.floor(index / 3) * 270}`).join('|');
  const contactSheet = resolve(qaDir, 'contact-sheet.jpg');
  await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', ...frames.flatMap(item => ['-i', item.path]),
    '-filter_complex', `${filters.join(';')};${frames.map((_, i) => `[v${i}]`).join('')}xstack=inputs=9:layout=${layout}[sheet]`,
    '-map', '[sheet]', '-frames:v', '1', '-q:v', '2', '-update', '1', contactSheet,
  ]);
  const result = {frames, contactSheet, poster: frames.at(-1)?.path ?? ''};
  await writeJsonAtomic(resolve(qaDir, 'frames.json'), result);
  return result;
}

async function main() {
  const args = parseArgs();
  if (args.help) { console.log('用法：tsx tools/qa-frames.ts --out /绝对路径 [--video /绝对/final.mp4]'); return; }
  const out = await outputDir(args);
  const videoArg = typeof args.video === 'string' ? args.video : undefined;
  const video = videoArg ?? resolve(out, 'pulse-of-traffic-final.mp4');
  const result = await makeQaFrames(video, out);
  console.log(`九镜抽帧与联系表完成: ${result.contactSheet}`);
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) main().catch(error => { console.error(error instanceof Error ? error.stack : error); process.exitCode = 1; });
