import {spawnSync} from 'node:child_process';
import {mkdirSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SOUND_CUES} from '../src/content/cues.sound';
import {DURATION, SAMPLE_RATE} from '../src/film/timeline';
import {rms} from '../src/audio/dsp';
import {renderEffects} from '../src/audio/effects';
import {renderScore} from '../src/audio/score';
import {WavStats, writeWav24} from '../src/audio/wav';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'out', 'audio');
const SCORE = join(OUT, 'score.wav');
const EFFECTS = join(OUT, 'effects.wav');
const MIX = join(OUT, 'mix-24bit.wav');

interface LoudnessMeasurement {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

function command(binary: string, args: string[]): string {
  const result = spawnSync(binary, args, {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${binary} 失败：\n${result.stderr}`);
  return `${result.stdout}\n${result.stderr}`;
}

function measureForNormalization(): LoudnessMeasurement {
  const filter = '[0:a][1:a]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,'
    + 'loudnorm=I=-16:TP=-2:LRA=11:print_format=json';
  const log = command('ffmpeg', ['-hide_banner', '-nostdin', '-i', SCORE, '-i', EFFECTS,
    '-filter_complex', filter, '-f', 'null', '-']);
  const match = log.match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!match) throw new Error(`无法解析 loudnorm 测量：\n${log}`);
  return JSON.parse(match[0]) as LoudnessMeasurement;
}

function normalizeMix(measured: LoudnessMeasurement): void {
  const normalization = 'loudnorm=I=-16:TP=-2:LRA=11'
    + `:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}`
    + `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}`
    + `:offset=${measured.target_offset}:linear=true:print_format=summary`;
  const filter = `[0:a][1:a]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,${normalization}`;
  command('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-i', SCORE, '-i', EFFECTS,
    '-filter_complex', filter, '-ar', String(SAMPLE_RATE), '-ac', '2',
    '-c:a', 'pcm_s24le', MIX]);
}

function lastNumber(log: string, expression: RegExp): number {
  const matches = [...log.matchAll(expression)];
  if (!matches.length) throw new Error(`响度报告缺少字段：${expression}\n${log}`);
  return Number(matches[matches.length - 1][1]);
}

function verifyMix(): {integrated: number; truePeak: number; lra: number} {
  const log = command('ffmpeg', ['-hide_banner', '-nostdin', '-i', MIX,
    '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const integrated = lastNumber(log, /I:\s*(-?\d+(?:\.\d+)?)\s+LUFS/g);
  const truePeak = lastNumber(log, /Peak:\s*(-?\d+(?:\.\d+)?)\s+dBFS/g);
  const lra = lastNumber(log, /LRA:\s*(-?\d+(?:\.\d+)?)\s+LU/g);
  if (Math.abs(integrated + 16) > 0.15) throw new Error(`综合响度未达标：${integrated} LUFS`);
  if (truePeak > -1.5) throw new Error(`真峰值未达标：${truePeak} dBTP`);
  return {integrated, truePeak, lra};
}

function probeMix(): {duration: number; codec: string; sampleRate: number; channels: number} {
  const log = command('ffprobe', ['-v', 'error', '-show_entries',
    'stream=codec_name,sample_rate,channels:format=duration', '-of', 'json', MIX]);
  const data = JSON.parse(log) as {
    streams: {codec_name: string; sample_rate: string; channels: number}[];
    format: {duration: string};
  };
  const stream = data.streams[0];
  const result = {duration: Number(data.format.duration), codec: stream.codec_name,
    sampleRate: Number(stream.sample_rate), channels: stream.channels};
  if (Math.abs(result.duration - DURATION) > 0.002 || result.codec !== 'pcm_s24le'
    || result.sampleRate !== SAMPLE_RATE || result.channels !== 2) {
    throw new Error(`混音格式未达标：${JSON.stringify(result)}`);
  }
  return result;
}

function rawMixPeak(score: {l: Float32Array; r: Float32Array}, effects: typeof score): number {
  let peak = 0;
  for (let i = 0; i < score.l.length; i++) {
    peak = Math.max(peak, Math.abs(score.l[i] + effects.l[i]), Math.abs(score.r[i] + effects.r[i]));
  }
  return peak;
}

function db(value: number): number {
  return Math.round(20 * Math.log10(Math.max(value, 1e-9)) * 100) / 100;
}

function stemSummary(stats: WavStats, rmsValue: number): object {
  return {durationSeconds: DURATION, sampleRate: SAMPLE_RATE, channels: 2, bitDepth: 24,
    bytes: stats.bytes, peakDbfs: db(stats.peak), rmsDbfs: db(rmsValue)};
}

mkdirSync(OUT, {recursive: true});
console.log('[audio] 合成 102 秒 D 小调配乐与音效（48 kHz stereo）…');
const started = Date.now();
const score = renderScore();
const effects = renderEffects();
console.log('[audio] 写入原创 PCM 分轨…');
const scoreStats = writeWav24(SCORE, score);
const effectsStats = writeWav24(EFFECTS, effects);
const premasterPeak = rawMixPeak(score, effects);
console.log('[audio] ffmpeg 两遍 EBU R128 响度规整…');
const measured = measureForNormalization();
normalizeMix(measured);
const loudness = verifyMix();
const format = probeMix();
const summary = {
  title: '叮咚：流量之心',
  durationSeconds: DURATION,
  sampleRate: SAMPLE_RATE,
  channels: 2,
  bpm: 120,
  musicalKey: 'D minor',
  soundCueCount: SOUND_CUES.length,
  score: stemSummary(scoreStats, rms(score)),
  effects: stemSummary(effectsStats, rms(effects)),
  premaster: {samplePeakDbfs: db(premasterPeak), measuredIntegratedLufs: Number(measured.input_i),
    measuredTruePeakDbtp: Number(measured.input_tp)},
  mix: {file: 'mix-24bit.wav', codec: format.codec, bitDepth: 24, bytes: statSync(MIX).size,
    integratedLufs: loudness.integrated, truePeakDbtp: loudness.truePeak, lraLu: loudness.lra},
  renderSeconds: Math.round((Date.now() - started) / 100) / 10,
};
writeFileSync(join(OUT, 'render-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
console.log(`[audio] 完成：${SCORE}\n[audio] 完成：${EFFECTS}\n[audio] 完成：${MIX}`);
