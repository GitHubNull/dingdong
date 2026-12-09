import {spawn} from 'node:child_process';
import {access, rename, rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {PROJECT_ROOT} from './chunks';

async function run(args: string[]): Promise<void> {
  const child = spawn('ffmpeg', args, {stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data}`.slice(-20000); });
  await new Promise<void>((done, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? done() : reject(new Error(`ffmpeg 退出码 ${code}\n${stderr}`)));
  });
}

async function remux(path: string, audio: string): Promise<void> {
  const temporary = `${path}.audio-fix-${process.pid}.mp4`;
  await rm(temporary, {force: true});
  try {
    await run([
      '-hide_banner', '-loglevel', 'error', '-y', '-i', path, '-i', audio,
      '-map', '0:v:0', '-map', '1:a:0', '-t', '102',
      '-c:v', 'copy', '-af', 'aresample=48000:async=1:first_pts=0',
      '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-movflags', '+faststart', temporary,
    ]);
    await rename(temporary, path);
    console.log(`已替换音轨（视频码流复制）: ${path}`);
  } catch (error) {
    await rm(temporary, {force: true});
    throw error;
  }
}

const out = resolve(PROJECT_ROOT, 'out');
const audio = resolve(out, 'audio/mix-24bit.wav');
await access(audio).catch(() => { throw new Error('请先运行 pnpm audio:render'); });
for (const name of ['pulse-of-traffic-final.mp4', 'pulse-of-traffic-compat.mp4', 'pulse-of-traffic-preview.mp4']) {
  const path = resolve(out, name);
  if (await access(path).then(() => true, () => false)) await remux(path, audio);
}
