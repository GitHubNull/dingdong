import {spawn} from 'node:child_process';
import {rename, rm, stat} from 'node:fs/promises';
import type {FilmSession} from './browser';
import {
  chunkPaths, sha256File, writeJsonAtomic,
  type ChunkJob, type ChunkManifest, type RenderConfig,
} from './chunks';

interface EncodeJob {output: string; frames: number; fps: number}
interface RenderJob {
  session: FilmSession;
  chunksDir: string;
  job: ChunkJob;
  config: RenderConfig;
  hashes: {sourceHash: string; assetHash: string};
  onProgress?: (frame: number, total: number) => void;
}

function pngSize(png: Buffer): {width: number; height: number} {
  const signature = '89504e470d0a1a0a';
  if (png.length < 24 || png.subarray(0, 8).toString('hex') !== signature) throw new Error('Chrome 未返回 PNG');
  return {width: png.readUInt32BE(16), height: png.readUInt32BE(20)};
}

async function encodePipe(frames: number, fps: number, output: string, produce: (write: (png: Buffer) => Promise<void>) => Promise<void>): Promise<void> {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(fps), '-i', 'pipe:0',
    '-frames:v', String(frames), '-an', '-c:v', 'libx264rgb', '-preset', 'medium',
    '-crf', '0', '-pix_fmt', 'rgb24', '-movflags', '+faststart', output,
  ];
  const child = spawn('ffmpeg', args, {stdio: ['pipe', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data.toString()}`.slice(-24000); });
  let failure: Error | undefined;
  const done = new Promise<void>((resolve, reject) => {
    child.once('error', error => { failure = error; reject(error); });
    child.once('close', code => {
      if (code === 0) resolve();
      else {
        failure = new Error(`ffmpeg 退出码 ${code ?? 'unknown'}\n${stderr}`);
        reject(failure);
      }
    });
  });
  const write = async (png: Buffer) => {
    if (failure || child.exitCode !== null || child.signalCode !== null) throw failure ?? new Error(`ffmpeg 提前退出\n${stderr}`);
    if (child.stdin.write(png)) return;
    await new Promise<void>((resolveDrain, rejectDrain) => {
      const cleanup = () => {
        child.stdin.off('drain', onDrain); child.stdin.off('error', onError); child.off('close', onClose);
      };
      const onDrain = () => { cleanup(); resolveDrain(); };
      const onError = (error: Error) => { cleanup(); rejectDrain(error); };
      const onClose = () => { cleanup(); rejectDrain(failure ?? new Error(`ffmpeg 在 PNG 写入期间退出\n${stderr}`)); };
      child.stdin.once('drain', onDrain); child.stdin.once('error', onError); child.once('close', onClose);
    });
  };
  try {
    await produce(write);
    child.stdin.end();
    await done;
  } catch (error) {
    child.stdin.destroy();
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await done.catch(() => undefined);
    throw error;
  }
}

export async function renderChunk(options: RenderJob): Promise<ChunkManifest> {
  const {session, job, config, hashes, chunksDir} = options;
  const paths = chunkPaths(chunksDir, job.index);
  const temporary = `${paths.video}.tmp-${process.pid}.mp4`;
  await rm(temporary, {force: true});
  const locator = session.page.locator('#film');
  try {
    await encodePipe(job.end - job.start, config.fps, temporary, async write => {
      for (let frame = job.start; frame < job.end; frame++) {
        await session.page.evaluate(async value => { await window.renderFrame(value); }, frame);
        if (session.errors.length) throw new Error(`页面渲染异常: ${session.errors.join('\n')}`);
        const png = await locator.screenshot({type: 'png', animations: 'disabled', scale: 'css', timeout: 120000});
        const size = pngSize(png);
        if (size.width !== config.width || size.height !== config.height) {
          throw new Error(`帧 ${frame} PNG 为 ${size.width}x${size.height}，预期 ${config.width}x${config.height}`);
        }
        await write(png);
        options.onProgress?.(frame, job.end - job.start);
      }
    });
    const info = await stat(temporary);
    await rename(temporary, paths.video);
    const manifest: ChunkManifest = {
      schema: 1, status: 'complete', chunk: job.index, start: job.start, end: job.end,
      frameCount: job.end - job.start, config, ...hashes,
      video: {file: `${paths.video.split('/').pop()}`, sha256: await sha256File(paths.video), bytes: info.size},
      createdAt: new Date().toISOString(),
    };
    await writeJsonAtomic(paths.json, manifest);
    return manifest;
  } catch (error) {
    await rm(temporary, {force: true});
    throw error;
  }
}

export function validateEncoderJob(job: EncodeJob): void {
  if (!Number.isInteger(job.frames) || job.frames <= 0 || !Number.isFinite(job.fps)) throw new Error('编码任务无效');
}
