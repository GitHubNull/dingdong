import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {DURATION, FPS, TOTAL_FRAMES} from '../src/film/timeline';
import {PROJECT_ROOT, outputDir, parseArgs, stringArg, writeJsonAtomic} from './chunks';
import {makeQaFrames} from './qa-frames';

interface Check {name: string; pass: boolean; detail: string}
interface ProbeStream {
  codec_type?: string; codec_name?: string; width?: number; height?: number;
  r_frame_rate?: string; nb_read_frames?: string; nb_frames?: string;
  duration?: string; sample_rate?: string; bit_rate?: string; channels?: number; pix_fmt?: string;
}
interface ProbeData {streams: ProbeStream[]; format: {duration?: string; size?: string; bit_rate?: string}}
interface CommandResult {stdout: string; stderr: string}

async function run(command: string, args: string[], cwd?: string): Promise<CommandResult> {
  const child = spawn(command, args, {cwd, stdio: ['ignore', 'pipe', 'pipe']});
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (data: Buffer) => { stdout += data.toString(); });
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data}`.slice(-60000); });
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? done({stdout, stderr}) : reject(new Error(`${command} 退出码 ${code}\n${stderr}`)));
  });
}

async function probe(path: string): Promise<ProbeData> {
  const {stdout} = await run('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path,
  ]);
  return JSON.parse(stdout) as ProbeData;
}

function frameRate(value?: string): number {
  const [a, b] = (value ?? '').split('/').map(Number);
  return a && b ? a / b : 0;
}

function inspect(data: ProbeData, width: number, height: number, label: string, checks: Check[]) {
  const video = data.streams.find(stream => stream.codec_type === 'video');
  const audio = data.streams.find(stream => stream.codec_type === 'audio');
  const add = (name: string, pass: boolean, detail: unknown) => checks.push({name: `${label}: ${name}`, pass, detail: String(detail)});
  add('视频流', !!video && video.codec_name === 'h264', video ? `${video.codec_name}/${video.pix_fmt}` : '缺失');
  add('尺寸', video?.width === width && video.height === height, `${video?.width}x${video?.height}`);
  add('帧率', Math.abs(frameRate(video?.r_frame_rate) - FPS) < 0.001, video?.r_frame_rate);
  const count = Number(video?.nb_read_frames ?? video?.nb_frames);
  add('总帧数', count === TOTAL_FRAMES, count);
  const duration = Number(data.format.duration);
  add('时长', Math.abs(duration - DURATION) <= 1 / FPS + 0.05, duration);
  add('AAC 音轨', audio?.codec_name === 'aac' && Number(audio.sample_rate) === 48000, audio ? `${audio.codec_name} ${audio.sample_rate}Hz ${audio.channels}ch` : '缺失');
  add('AAC 码率（编码目标 384k）', Number(audio?.bit_rate) >= 128000, `${audio?.bit_rate} bit/s（AAC 为目标码率，非恒定码率）`);
}

async function decodeCheck(path: string): Promise<void> {
  await run('ffmpeg', ['-hide_banner', '-v', 'error', '-xerror', '-i', path, '-map', '0', '-f', 'null', '-']);
}

async function loudness(path: string) {
  const {stderr} = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', path, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-',
  ]);
  const value = (pattern: RegExp) => Number(stderr.match(pattern)?.[1]);
  return {
    integratedLufs: value(/\n\s*I:\s*(-?[\d.]+) LUFS/),
    loudnessRangeLu: value(/\n\s*LRA:\s*(-?[\d.]+) LU/),
    truePeakDbtp: value(/\n\s*Peak:\s*(-?[\d.]+) dBFS/),
  };
}

async function blackFrames(path: string) {
  const {stderr} = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', path, '-map', '0:v:0',
    '-vf', 'blackdetect=d=0.5:pix_th=0.02', '-an', '-f', 'null', '-',
  ]);
  const result: Array<{start: number; end: number; duration: number}> = [];
  for (const match of stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)) {
    result.push({start: Number(match[1]), end: Number(match[2]), duration: Number(match[3])});
  }
  return result;
}

async function frozenFrames(path: string) {
  const {stderr} = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', path, '-map', '0:v:0',
    '-vf', 'freezedetect=d=0.75:n=0.001', '-an', '-f', 'null', '-',
  ]);
  return [...stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].map(match => Number(match[1]));
}

async function chromePlayback(path: string) {
  const browser = await chromium.launch({executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path).href);
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= 2;
    });
    return await page.evaluate(async () => {
      const video = document.querySelector('video')!;
      video.muted = true;
      await video.play();
      await new Promise(done => setTimeout(done, 1200));
      video.pause();
      return {duration: video.duration, currentTime: video.currentTime, width: video.videoWidth, height: video.videoHeight};
    });
  } finally { await browser.close(); }
}

async function vlcPlayback(path: string) {
  await run('vlc', ['--intf', 'dummy', '--avcodec-hw=none', '--no-video-title-show', '--play-and-exit', '--stop-time', '3', path]);
  return {playedSeconds: 3, mode: 'VLC dummy interface'};
}

async function main() {
  const args = parseArgs();
  if (args.help) { console.log('用法：pnpm qa -- --out /绝对路径 [--play chrome|vlc|all]'); return; }
  const out = await outputDir(args);
  const master = stringArg(args, 'video') ?? resolve(out, 'pulse-of-traffic-final.mp4');
  const compat = resolve(out, 'pulse-of-traffic-compat.mp4');
  const checks: Check[] = [];
  const add = (name: string, pass: boolean, detail: unknown) => checks.push({name, pass, detail: String(detail)});
  for (const script of ['tools/check-facts.ts', 'tools/check-assets.ts', 'tools/check-qr.ts']) {
    try {
      const result = await run(process.execPath, ['node_modules/tsx/dist/cli.mjs', script], PROJECT_ROOT);
      add(`工程门禁 ${script}`, true, result.stdout.trim());
    } catch (error) { add(`工程门禁 ${script}`, false, error instanceof Error ? error.message : error); }
  }
  const masterProbe = await probe(master);
  const compatProbe = await probe(compat);
  inspect(masterProbe, 2560, 1080, '主成片', checks);
  inspect(compatProbe, 1920, 810, '兼容版', checks);
  for (const [label, path] of [['主成片', master], ['兼容版', compat]] as const) {
    try { await decodeCheck(path); add(`${label}: 全流解码`, true, '无错误'); }
    catch (error) { add(`${label}: 全流解码`, false, error instanceof Error ? error.message : error); }
  }
  const sound = await loudness(master);
  add('综合响度 -16 LUFS-I ±0.5', Number.isFinite(sound.integratedLufs) && Math.abs(sound.integratedLufs + 16) <= .5, sound.integratedLufs);
  add('真峰值 ≤ -1.5 dBTP', sound.truePeakDbtp <= -1.5, sound.truePeakDbtp);
  const black = await blackFrames(master);
  const unexpectedBlack = black.filter(item => item.end > 1.25 && item.start < DURATION - .7);
  add('非设计黑帧检查（>=0.5s）', unexpectedBlack.length === 0, unexpectedBlack.length ? JSON.stringify(unexpectedBlack) : '未发现');
  const frozen = await frozenFrames(master);
  add('异常静止检查（>=0.75s）', frozen.length === 0, frozen.length ? JSON.stringify(frozen) : '未发现');
  const frames = await makeQaFrames(master, out);
  const playback: Record<string, unknown> = {};
  if (args.play) {
    const requested = args.play === true ? 'chrome' : String(args.play);
    const modes = requested === 'all' ? ['chrome', 'vlc'] : [requested];
    for (const mode of modes) {
      try {
        playback[mode] = mode === 'vlc' ? await vlcPlayback(master) : await chromePlayback(master);
        add(`播放检查（${mode}，无键鼠注入）`, true, JSON.stringify(playback[mode]));
      } catch (error) { add(`播放检查（${mode}）`, false, error instanceof Error ? error.message : error); }
    }
  }
  const report = {
    schema: 1, createdAt: new Date().toISOString(), pass: checks.every(check => check.pass),
    expected: {width: 2560, height: 1080, compatWidth: 1920, compatHeight: 810, fps: FPS, totalFrames: TOTAL_FRAMES, duration: DURATION},
    master, compat, probes: {master: masterProbe, compat: compatProbe}, loudness: sound,
    blackFrames: black, frozenFrames: frozen, checks, frames, playback,
  };
  await mkdir(resolve(out, 'qa'), {recursive: true});
  await writeJsonAtomic(resolve(out, 'qa/report.json'), report);
  for (const check of checks) console.log(`${check.pass ? 'PASS' : 'FAIL'} ${check.name}: ${check.detail}`);
  console.log(`QA: ${report.pass ? 'PASS' : 'FAIL'}；报告 ${resolve(out, 'qa/report.json')}`);
  if (!report.pass) process.exitCode = 1;
}

main().catch(error => { console.error(error instanceof Error ? error.stack : error); process.exitCode = 1; });
