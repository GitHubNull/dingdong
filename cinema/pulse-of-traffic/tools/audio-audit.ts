import {spawn} from 'node:child_process';
import {mkdir, stat, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join, relative} from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SAMPLE_RATE = 48_000;
const CHANNELS = 2;
const WINDOW_SECONDS = 0.5;
const WINDOW_FRAMES = SAMPLE_RATE * WINDOW_SECONDS;
const EXPECTED_SECONDS = 102;
const EXPECTED_FRAMES = EXPECTED_SECONDS * SAMPLE_RATE;
const HIGH_PASS_HZ = 4_000;
const TOP_COUNT = 10;
const CLICK_ABSOLUTE_THRESHOLD = 0.1;
const CLICK_RMS_MULTIPLIER = 8;
const SOURCES = [
  {id: 'final', path: 'out/pulse-of-traffic-final.mp4'},
  {id: 'score', path: 'out/audio/score.wav'},
  {id: 'effects', path: 'out/audio/effects.wav'},
  {id: 'mix-24bit', path: 'out/audio/mix-24bit.wav'},
] as const;

interface WindowMetric {
  windowIndex: number;
  startSeconds: number;
  endSeconds: number;
  frameCount: number;
  finiteSampleCount: number;
  nonFiniteSampleCount: number;
  rms: number;
  rmsDbfs: number | null;
  highPassRms: number;
  highPassRmsDbfs: number | null;
  highPassRmsRatio: number | null;
  highPassEnergyRatio: number | null;
  samplePeak: number;
  samplePeakDbfs: number | null;
  diffPeak: number;
  diffPeakTimeSeconds: number | null;
  diffPeakChannel: 'L' | 'R' | null;
  diffToRmsRatio: number | null;
  suspectedClickCount: number;
  suspectedClickThreshold: number;
  firstSuspectedClickTimeSeconds: number | null;
}

interface RankedWindow extends WindowMetric {source: string}
interface SourceResult {
  source: string;
  input: string;
  inputBytes: number;
  decodedFrames: number;
  durationSeconds: number;
  windowCount: number;
  coverageComplete: boolean;
  overallRms: number;
  overallHighPassRms: number;
  overallHighPassRmsRatio: number | null;
  overallHighPassEnergyRatio: number | null;
  samplePeak: number;
  samplePeakWindowStartSeconds: number | null;
  nonFiniteSamples: number;
  suspectedClickCount: number;
  windows: WindowMetric[];
  rankings: {
    highPassRmsRatio: RankedWindow[];
    diffToRmsRatio: RankedWindow[];
    diffPeak: RankedWindow[];
  };
}

function dbfs(value: number): number | null {
  return value > 0 && Number.isFinite(value) ? 20 * Math.log10(value) : null;
}

function decode(path: string): Promise<Float32Array> {
  const child = spawn('ffmpeg', [
    '-nostdin', '-hide_banner', '-v', 'error', '-xerror', '-i', path,
    '-map', '0:a:0', '-vn', '-sn', '-dn', '-t', String(EXPECTED_SECONDS),
    '-ar', String(SAMPLE_RATE),
    '-ac', String(CHANNELS), '-c:a', 'pcm_f32le', '-f', 'f32le', 'pipe:1',
  ], {stdio: ['ignore', 'pipe', 'pipe']});
  const chunks: Buffer[] = [];
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => {stderr = `${stderr}${chunk}`.slice(-32_000);});
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => {
      if (code !== 0) {
        reject(new Error(`ffmpeg 解码失败（${code}）：${path}\n${stderr}`));
        return;
      }
      const bytes = Buffer.concat(chunks);
      if (bytes.byteLength % 4 !== 0) {
        reject(new Error(`float PCM 字节数不是 4 的倍数：${path}`));
        return;
      }
      const aligned = bytes.byteOffset % 4 === 0
        ? bytes
        : Uint8Array.prototype.slice.call(bytes) as Buffer;
      resolve(new Float32Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 4));
    });
  });
}

class HighPass {
  private readonly b0: number;
  private readonly b1: number;
  private readonly b2: number;
  private readonly a1: number;
  private readonly a2: number;
  private readonly z1 = [0, 0];
  private readonly z2 = [0, 0];

  constructor() {
    // RBJ Butterworth high-pass, Q=1/sqrt(2); coefficients and state are deterministic.
    const omega = 2 * Math.PI * HIGH_PASS_HZ / SAMPLE_RATE;
    const cosine = Math.cos(omega);
    const alpha = Math.sin(omega) / (2 * (1 / Math.sqrt(2)));
    const a0 = 1 + alpha;
    this.b0 = ((1 + cosine) / 2) / a0;
    this.b1 = (-(1 + cosine)) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cosine) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(input: number, channel: number): number {
    // Transposed direct form II; independent state for each channel.
    const output = this.b0 * input + this.z1[channel];
    this.z1[channel] = this.b1 * input - this.a1 * output + this.z2[channel];
    this.z2[channel] = this.b2 * input - this.a2 * output;
    return output;
  }
}

function analyzeWindows(samples: Float32Array): WindowMetric[] {
  const filter = new HighPass();
  const previous = [Number.NaN, Number.NaN];
  const windows: WindowMetric[] = [];
  for (let startFrame = 0; startFrame < EXPECTED_FRAMES; startFrame += WINDOW_FRAMES) {
    const endFrame = Math.min(startFrame + WINDOW_FRAMES, EXPECTED_FRAMES);
    const frameCount = endFrame - startFrame;
    const differences = [new Float64Array(frameCount), new Float64Array(frameCount)];
    let sumSquares = 0;
    let highPassSumSquares = 0;
    let finiteSampleCount = 0;
    let nonFiniteSampleCount = 0;
    let samplePeak = 0;
    let diffPeak = 0;
    let diffPeakTimeSeconds: number | null = null;
    let diffPeakChannel: 'L' | 'R' | null = null;
    for (let channel = 0; channel < CHANNELS; channel++) {
      for (let frame = startFrame; frame < endFrame; frame++) {
        const raw = samples[frame * CHANNELS + channel];
        const finite = Number.isFinite(raw);
        const value = finite ? raw : 0;
        const filtered = filter.process(value, channel);
        if (finite) {
          finiteSampleCount++;
          sumSquares += raw * raw;
          highPassSumSquares += filtered * filtered;
          samplePeak = Math.max(samplePeak, Math.abs(raw));
        } else {
          nonFiniteSampleCount++;
        }
        const difference = finite && Number.isFinite(previous[channel])
          ? Math.abs(raw - previous[channel])
          : 0;
        differences[channel][frame - startFrame] = difference;
        if (difference > diffPeak) {
          diffPeak = difference;
          diffPeakTimeSeconds = frame / SAMPLE_RATE;
          diffPeakChannel = channel === 0 ? 'L' : 'R';
        }
        previous[channel] = finite ? raw : Number.NaN;
      }
    }
    const rms = Math.sqrt(sumSquares / finiteSampleCount);
    const highPassRms = Math.sqrt(highPassSumSquares / finiteSampleCount);
    const highPassRmsRatio = rms > 0 ? highPassRms / rms : null;
    const highPassEnergyRatio = sumSquares > 0 ? highPassSumSquares / sumSquares : null;
    const suspectedClickThreshold = Math.max(
      CLICK_ABSOLUTE_THRESHOLD, CLICK_RMS_MULTIPLIER * rms,
    );
    let suspectedClickCount = 0;
    let firstSuspectedClickTimeSeconds: number | null = null;
    for (let channel = 0; channel < CHANNELS; channel++) {
      for (let index = 0; index < frameCount; index++) {
        if (differences[channel][index] >= suspectedClickThreshold) {
          suspectedClickCount++;
          const time = (startFrame + index) / SAMPLE_RATE;
          firstSuspectedClickTimeSeconds = firstSuspectedClickTimeSeconds === null
            ? time
            : Math.min(firstSuspectedClickTimeSeconds, time);
        }
      }
    }
    windows.push({
      windowIndex: windows.length,
      startSeconds: startFrame / SAMPLE_RATE,
      endSeconds: endFrame / SAMPLE_RATE,
      frameCount,
      finiteSampleCount,
      nonFiniteSampleCount,
      rms,
      rmsDbfs: dbfs(rms),
      highPassRms,
      highPassRmsDbfs: dbfs(highPassRms),
      highPassRmsRatio,
      highPassEnergyRatio,
      samplePeak,
      samplePeakDbfs: dbfs(samplePeak),
      diffPeak,
      diffPeakTimeSeconds,
      diffPeakChannel,
      diffToRmsRatio: rms > 0 ? diffPeak / rms : null,
      suspectedClickCount,
      suspectedClickThreshold,
      firstSuspectedClickTimeSeconds,
    });
  }
  return windows;
}

function rank(windows: WindowMetric[], source: string, key: 'highPassRmsRatio' | 'diffToRmsRatio' | 'diffPeak') {
  return windows.filter(window => window[key] !== null)
    .map(window => ({...window, source}))
    .sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1) || a.startSeconds - b.startSeconds)
    .slice(0, TOP_COUNT);
}

async function analyzeSource(source: typeof SOURCES[number]): Promise<SourceResult> {
  const path = join(ROOT, source.path);
  const [samples, info] = await Promise.all([decode(path), stat(path)]);
  const decodedFrames = samples.length / CHANNELS;
  if (!Number.isInteger(decodedFrames) || decodedFrames !== EXPECTED_FRAMES) {
    throw new Error(`${source.id} 解码得到 ${decodedFrames} 帧，预期 ${EXPECTED_FRAMES} 帧（102 秒）`);
  }
  const windows = analyzeWindows(samples);
  const finiteSamples = windows.reduce((sum, window) => sum + window.finiteSampleCount, 0);
  const energy = windows.reduce((sum, window) => sum + window.rms ** 2 * window.finiteSampleCount, 0);
  const highPassEnergy = windows.reduce(
    (sum, window) => sum + window.highPassRms ** 2 * window.finiteSampleCount, 0,
  );
  const peakWindow = windows.reduce((peak, window) => window.samplePeak > peak.samplePeak ? window : peak);
  const overallRms = Math.sqrt(energy / finiteSamples);
  const overallHighPassRms = Math.sqrt(highPassEnergy / finiteSamples);
  return {
    source: source.id,
    input: source.path,
    inputBytes: info.size,
    decodedFrames,
    durationSeconds: decodedFrames / SAMPLE_RATE,
    windowCount: windows.length,
    coverageComplete: true,
    overallRms,
    overallHighPassRms,
    overallHighPassRmsRatio: overallRms > 0 ? overallHighPassRms / overallRms : null,
    overallHighPassEnergyRatio: energy > 0 ? highPassEnergy / energy : null,
    samplePeak: peakWindow.samplePeak,
    samplePeakWindowStartSeconds: peakWindow.startSeconds,
    nonFiniteSamples: windows.reduce((sum, window) => sum + window.nonFiniteSampleCount, 0),
    suspectedClickCount: windows.reduce((sum, window) => sum + window.suspectedClickCount, 0),
    windows,
    rankings: {
      highPassRmsRatio: rank(windows, source.id, 'highPassRmsRatio'),
      diffToRmsRatio: rank(windows, source.id, 'diffToRmsRatio'),
      diffPeak: rank(windows, source.id, 'diffPeak'),
    },
  };
}

const CSV_COLUMNS: Array<keyof WindowMetric> = [
  'windowIndex', 'startSeconds', 'endSeconds', 'frameCount', 'finiteSampleCount',
  'nonFiniteSampleCount', 'rms', 'rmsDbfs', 'highPassRms', 'highPassRmsDbfs',
  'highPassRmsRatio', 'highPassEnergyRatio', 'samplePeak', 'samplePeakDbfs',
  'diffPeak', 'diffPeakTimeSeconds', 'diffPeakChannel', 'diffToRmsRatio',
  'suspectedClickCount', 'suspectedClickThreshold', 'firstSuspectedClickTimeSeconds',
];

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'number' ? value.toPrecision(12) : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function fixed(value: number | null, digits = 4): string {
  return value === null ? 'n/a' : value.toFixed(digits);
}

async function main() {
  const results: SourceResult[] = [];
  for (const source of SOURCES) {
    process.stdout.write(`解码并审计 ${source.id} ... `);
    results.push(await analyzeSource(source));
    process.stdout.write('完成\n');
  }
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    purpose: '客观定位，不因音乐高频或瞬态丰富而判定音频失败；本报告不给出质量通过/失败结论。',
    decode: {command: 'ffmpeg -map 0:a:0 -t 102 -ar 48000 -ac 2 -c:a pcm_f32le -f f32le', sampleRate: SAMPLE_RATE, channels: CHANNELS, sampleFormat: 'float32 little-endian', interval: '[0,102) seconds; excludes AAC padding beyond the 102-second timeline'},
    windowing: {seconds: WINDOW_SECONDS, frames: WINDOW_FRAMES, expectedDurationSeconds: EXPECTED_SECONDS, windowsPerSource: EXPECTED_FRAMES / WINDOW_FRAMES},
    highPass: {type: 'RBJ biquad Butterworth high-pass, transposed direct form II', cutoffHz: HIGH_PASS_HZ, q: 1 / Math.sqrt(2), state: 'continuous per source/channel, zero initialized'},
    difference: {definition: 'abs(x[n]-x[n-1]) independently per channel, including window boundaries', peakTime: 'timestamp of the latter sample', clickRule: `difference >= max(${CLICK_ABSOLUTE_THRESHOLD}, ${CLICK_RMS_MULTIPLIER} * window RMS)`, interpretation: 'suspected clicks are candidates only; musical transients can also match'},
    sources: results,
  };
  const outputDirectory = join(ROOT, 'out/qa');
  await mkdir(outputDirectory, {recursive: true});
  const jsonPath = join(outputDirectory, 'audio-audit.json');
  const csvPath = join(outputDirectory, 'audio-audit.csv');
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  const rows = [['source', ...CSV_COLUMNS].join(',')];
  for (const result of results) {
    for (const window of result.windows) {
      rows.push([result.source, ...CSV_COLUMNS.map(column => window[column])].map(csvCell).join(','));
    }
  }
  await writeFile(csvPath, `${rows.join('\n')}\n`);
  for (const result of results) {
    console.log(`\n[${result.source}] RMS=${dbfs(result.overallRms)?.toFixed(2)} dBFS, 峰值=${dbfs(result.samplePeak)?.toFixed(2)} dBFS, 非有限样本=${result.nonFiniteSamples}, 疑似 click=${result.suspectedClickCount}`);
    console.log('高频 RMS 占比 Top 3：');
    for (const window of result.rankings.highPassRmsRatio.slice(0, 3)) {
      console.log(`  ${fixed(window.startSeconds, 1)}–${fixed(window.endSeconds, 1)}s  ratio=${fixed(window.highPassRmsRatio)} energy=${fixed(window.highPassEnergyRatio)} HP=${fixed(window.highPassRmsDbfs, 2)}dBFS`);
    }
    console.log('差分/RMS Top 3：');
    for (const window of result.rankings.diffToRmsRatio.slice(0, 3)) {
      console.log(`  ${fixed(window.startSeconds, 1)}–${fixed(window.endSeconds, 1)}s  peak@${fixed(window.diffPeakTimeSeconds, 5)}s ${window.diffPeakChannel ?? '-'} diff=${fixed(window.diffPeak, 6)} ratio=${fixed(window.diffToRmsRatio, 2)} clicks=${window.suspectedClickCount}`);
    }
  }
  console.log(`\n已写入 ${relative(ROOT, jsonPath)} 与 ${relative(ROOT, csvPath)}`);
}

await main();
