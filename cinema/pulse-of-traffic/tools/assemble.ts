import {spawn} from 'node:child_process';
import {SHOTS} from '../src/film/timeline';
import {access, mkdir, rename, rm, stat, writeFile} from 'node:fs/promises';
import {isAbsolute, resolve} from 'node:path';
import {
  PROJECT_ROOT, chunkJobs, chunkName, chunkPaths, outputDir, parseArgs, profileArg,
  readManifest, sha256File, stringArg, writeJsonAtomic, type ChunkManifest, type RenderConfig,
} from './chunks';

async function run(command: string, args: string[]): Promise<string> {
  const child = spawn(command, args, {stdio: ['ignore', 'pipe', 'pipe']});
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (data: Buffer) => { stdout += data.toString(); });
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data}`.slice(-30000); });
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? done(stdout) : reject(new Error(`${command} 退出码 ${code}\n${stderr}`)));
  });
}

function concatQuote(path: string): string {
  return `file '${path.replaceAll("'", "'\\''")}'`;
}

async function loadChunks(chunksDir: string, config: RenderConfig, changedShot?: string) {
  const jobs = chunkJobs(config, 0, config.totalFrames);
  const manifests: ChunkManifest[] = [];
  const shot = changedShot ? SHOTS.find(item => item.id === changedShot) : undefined;
  if (changedShot && !shot) throw new Error(`未知重制镜头: ${changedShot}`);
  let reference = '';
  let changedReference = '';
  for (const job of jobs) {
    const paths = chunkPaths(chunksDir, job.index);
    let manifest: ChunkManifest;
    try { manifest = await readManifest(paths.json); }
    catch { throw new Error(`缺少完整分块 ${paths.json}；请先完成渲染`); }
    if (manifest.status !== 'complete' || manifest.start !== job.start || manifest.end !== job.end ||
        manifest.frameCount !== job.end - job.start || manifest.video.file !== `${chunkName(job.index)}.mp4` ||
        JSON.stringify(manifest.config) !== JSON.stringify(config)) {
      throw new Error(`分块 ${job.index} 配置或帧范围不一致`);
    }
    const fingerprint = JSON.stringify([manifest.sourceHash, manifest.assetHash, manifest.config]);
    const changed = shot && job.start >= shot.start && job.end <= shot.end;
    if (changed) {
      if (changedReference && changedReference !== fingerprint) throw new Error(`重制镜头 ${shot.id} 内的分块哈希不一致`);
      changedReference = fingerprint;
    } else {
      if (reference && reference !== fingerprint) throw new Error(`分块 ${job.index} 的源码/资产哈希与基准块不一致`);
      reference ||= fingerprint;
    }
    const info = await stat(paths.video);
    if (info.size !== manifest.video.bytes || await sha256File(paths.video) !== manifest.video.sha256) {
      throw new Error(`分块 ${job.index} 视频哈希与清单不一致`);
    }
    manifests.push(manifest);
  }
  if (shot && (!changedReference || changedReference === reference)) {
    throw new Error(`镜头 ${shot.id} 没有完整、可区分的新版分块`);
  }
  return manifests;
}

async function verifyVideo(path: string, config: RenderConfig): Promise<void> {
  const output = await run('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height,r_frame_rate,nb_frames', '-of', 'json', path,
  ]);
  const stream = JSON.parse(output).streams?.[0];
  const expectedFrames = config.totalFrames;
  if (!stream || stream.codec_name !== 'h264' || stream.width !== config.width || stream.height !== config.height ||
      stream.r_frame_rate !== `${config.fps}/1` || Number(stream.nb_frames) !== expectedFrames) {
    throw new Error(`合成视频规格校验失败: ${output}`);
  }
}

async function encodeChecked(args: string[], output: string): Promise<void> {
  const temporary = `${output}.tmp-${process.pid}.mp4`;
  await rm(temporary, {force: true});
  try { await run('ffmpeg', [...args, temporary]); await rename(temporary, output); }
  catch (error) { await rm(temporary, {force: true}); throw error; }
}

async function main() {
  const args = parseArgs();
  if (args.help) {
    console.log('用法：pnpm assemble -- --profile final --out /绝对路径 [--audio /绝对/mix-24bit.wav] [--allow-shot-change hammer]');
    return;
  }
  const profile = profileArg(args);
  const out = await outputDir(args);
  const audioArg = stringArg(args, 'audio');
  const changedShot = stringArg(args, 'allow-shot-change');
  if (audioArg && !isAbsolute(audioArg)) throw new Error('--audio 必须是绝对路径');
  const audio = audioArg ?? resolve(out, 'audio/mix-24bit.wav');
  if (profile === 'final') await access(audio).catch(() => { throw new Error(`缺少最终混音: ${audio}`); });
  const hasAudio = await access(audio).then(() => true, () => false);
  if (!hasAudio) console.warn(`预览未混音（未找到 ${audio}）`);
  const chunksDir = resolve(out, 'chunks', profile);
  const firstPath = chunkPaths(chunksDir, 0).json;
  const first = await readManifest(firstPath).catch(() => { throw new Error(`没有可合成的 ${profile} 分块`); });
  const config = first.config;
  const manifests = await loadChunks(chunksDir, config, changedShot);
  const listPath = resolve(chunksDir, 'concat.txt');
  await writeFile(listPath, `${manifests.map(item => concatQuote(resolve(chunksDir, item.video.file))).join('\n')}\n`);
  const lossless = resolve(chunksDir, 'joined-lossless.mp4');
  const reusable = !changedShot && await access(lossless).then(() => true, () => false);
  if (reusable) {
    await verifyVideo(lossless, config);
    console.log('复用已完整的无损母版');
  } else {
    await encodeChecked([
      '-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listPath,
      '-map', '0:v:0', '-an', '-c:v', 'copy',
    ], lossless);
  }
  const name = profile === 'final' ? 'pulse-of-traffic-final.mp4' : 'pulse-of-traffic-preview.mp4';
  const master = resolve(out, name);
  const duration = config.totalFrames / config.fps;
  const audioArgs = hasAudio ? ['-i', audio] : [];
  const mapArgs = hasAudio ? ['-map', '0:v:0', '-map', '1:a:0'] : ['-map', '0:v:0'];
  const soundArgs = hasAudio ? ['-af', 'aresample=48000:async=1:first_pts=0', '-c:a', 'aac', '-b:a', '384k', '-ar', '48000'] : ['-an'];
  await encodeChecked([
    '-hide_banner', '-loglevel', 'error', '-y', '-i', lossless, ...audioArgs,
    ...mapArgs, '-t', String(duration), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
    '-profile:v', 'high', '-level:v', '5.1', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-pix_fmt', 'yuv420p', ...soundArgs, '-movflags', '+faststart',
  ], master);
  await verifyVideo(master, config);
  let compat: string | undefined;
  if (profile === 'final') {
    compat = resolve(out, 'pulse-of-traffic-compat.mp4');
    await encodeChecked([
      '-hide_banner', '-loglevel', 'error', '-y', '-i', lossless, ...audioArgs,
      ...mapArgs, '-t', String(duration), '-vf', 'scale=1920:810:flags=lanczos',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-level:v', '4.2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      ...soundArgs, '-movflags', '+faststart',
    ], compat);
    await verifyVideo(compat, {...config, width: 1920, height: 810});
  }
  const report = {
    schema: 1, profile, config, master, compat, lossless, audio: hasAudio ? audio : null,
    chunks: manifests.map(item => ({chunk: item.chunk, start: item.start, end: item.end, sha256: item.video.sha256})),
    sourceHash: changedShot ? 'mixed' : first.sourceHash, assetHash: first.assetHash,
    sourceChange: changedShot ? {shot: changedShot, frames: [SHOTS.find(item => item.id === changedShot)!.start, SHOTS.find(item => item.id === changedShot)!.end]} : null,
    createdAt: new Date().toISOString(),
  };
  await mkdir(resolve(out, 'qa'), {recursive: true});
  await writeJsonAtomic(resolve(out, 'qa/assemble.json'), report);
  console.log(`主成片: ${master}${compat ? `\n兼容版: ${compat}` : ''}`);
}

main().catch(error => { console.error(error instanceof Error ? error.stack : error); process.exitCode = 1; });
