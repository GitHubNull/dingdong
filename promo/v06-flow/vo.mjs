#!/usr/bin/env node
// Review only: no picture, formal timeline, speed changes, trims, or video output.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { VO } from './copy.js';

const PROJECT = dirname(fileURLToPath(import.meta.url));
const AUDIO = resolve(PROJECT, 'audio');
const PYTHON = resolve(PROJECT, '../.venv/bin/python');
const GENERATOR = resolve(PROJECT, '../scripts/vo_gen.py');
const VOICE = 'zh-CN-YunxiNeural';
const RATE = '+0%';
const SAMPLE_RATE = 48000;
const CHANNELS = 2;
const GAP_SECONDS = 0.35;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const json = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function run(command, args, { binary = false, inherit = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: PROJECT,
    encoding: binary ? null : 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 600000,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`${command} failed (${result.status ?? result.signal ?? 'spawn'}): `
      + `${result.error?.message ?? result.stderr?.toString() ?? 'see subprocess output'}`);
  }
  return result.stdout;
}

function inspect(file) {
  const probe = JSON.parse(run('ffprobe', [
    '-v', 'error', '-count_frames', '-select_streams', 'a:0',
    '-show_entries',
    'stream=codec_name,sample_rate,channels,bits_per_sample,nb_read_frames:format=duration,size,bit_rate',
    '-of', 'json', file,
  ]));
  const stream = probe.streams?.[0];
  const durationSeconds = Number(probe.format?.duration);
  if (!stream || stream.codec_name !== 'pcm_s16le'
      || Number(stream.sample_rate) !== SAMPLE_RATE || stream.channels !== CHANNELS
      || stream.bits_per_sample !== 16 || !(durationSeconds > 0)) {
    throw new Error(`Unexpected audio format: ${file}: ${JSON.stringify(probe)}`);
  }
  // Decode every sample; do not silently conceal damaged frames or transcode format.
  const pcm = run('ffmpeg', [
    '-v', 'error', '-xerror', '-nostdin', '-i', file, '-map', '0:a:0',
    '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1',
  ], { binary: true });
  const sampleFrames = pcm.length / (CHANNELS * 2);
  if (!Number.isInteger(sampleFrames) || sampleFrames <= 0
      || Math.abs(sampleFrames / SAMPLE_RATE - durationSeconds) > 1 / SAMPLE_RATE) {
    throw new Error(`Decoded duration does not match ffprobe: ${file}`);
  }
  return {
    pcm,
    info: {
      file,
      sha256: sha256(readFileSync(file)),
      codec: stream.codec_name,
      sampleRateHz: Number(stream.sample_rate),
      channels: stream.channels,
      bitsPerSample: stream.bits_per_sample,
      durationSeconds,
      sizeBytes: Number(probe.format.size),
      bitRate: Number(probe.format.bit_rate),
      ffprobeReadFrames: Number(stream.nb_read_frames),
      decodedSampleFrames: sampleFrames,
      decodable: true,
    },
  };
}

function signalMetrics(pcm) {
  let peak = 0;
  let sumSquares = 0;
  let fullScaleSampleCount = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const value = pcm.readInt16LE(i);
    peak = Math.max(peak, Math.abs(value));
    sumSquares += value * value;
    if (value === -32768 || value === 32767) fullScaleSampleCount++;
  }
  const rms = Math.sqrt(sumSquares / (pcm.length / 2));
  const dbfs = (value) => value > 0 ? Number((20 * Math.log10(value / 32768)).toFixed(3)) : null;
  return {
    peakDbfs: dbfs(peak),
    rmsDbfs: dbfs(rms),
    fullScaleSampleCount,
    measurement: 'Decoded PCM, both channels; RMS includes all original silence and inserted gap.',
    limitation: 'Numerical checks only; not a listening, pronunciation, or distortion assessment.',
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--sample', '--measure'].includes(args[0])) {
    throw new Error('Usage: node /absolute/path/vo.mjs --sample | --measure (explicit opt-in only)');
  }
  if (!Array.isArray(VO) || VO.length < 2
      || VO.some((text) => typeof text !== 'string' || !text.trim())) {
    throw new Error('copy.js must export a non-empty VO string array with at least two sentences.');
  }
  const tag = args[0].slice(2);
  const texts = tag === 'sample' ? VO.slice(0, 2) : VO;
  const plan = texts.map((text, index) => ({
    id: `vo-${String(index + 1).padStart(2, '0')}`, text, at: 0, max: 90,
  }));
  mkdirSync(AUDIO, { recursive: true });
  const planFile = resolve(AUDIO, `vo-plan-${tag}.json`);
  const sourceFile = resolve(AUDIO, `vo-source-${tag}.json`);
  const measuredFile = resolve(AUDIO, `vo-measured-${tag}.json`);
  const source = {
    provenance: 'agent-drafted-user-approved',
    sourceFile: resolve(PROJECT, 'copy.js'),
    sourceExport: 'VO',
    hashEncoding: 'SHA-256 of UTF-8 text strings joined with LF, no trailing LF; no text normalization.',
    fullTextSha256: sha256(VO.join('\n')),
    textSha256: sha256(texts.join('\n')),
    selectedSentenceNumbers: texts.map((_, index) => index + 1),
    fullSentenceCount: VO.length,
    texts,
    segmentTextSha256: texts.map((text) => sha256(text)),
    engine: 'Edge TTS via existing promo/scripts/vo_gen.py',
    voice: VOICE,
    rate: RATE,
    purpose: tag === 'sample' ? 'voice-review-first-two-sentences' : 'full-script-duration-measurement-only',
    timingPolicy: 'at=0/max=90 are measurement placeholders, not formal timeline slots.',
    audioPolicy: 'Generator converts TTS to 48 kHz stereo PCM16; no speed, text, gain, or trim changes.',
    createdAt: new Date().toISOString(),
  };
  json(planFile, plan);
  json(sourceFile, source);
  run(PYTHON, [
    GENERATOR, '--project', PROJECT, '--plan', planFile,
    '--voice', VOICE, '--rate', RATE, '--tag', tag,
  ], { inherit: true });

  const measured = JSON.parse(readFileSync(measuredFile, 'utf8'));
  if (measured.voice !== VOICE || measured.rate !== RATE
      || measured.segments?.length !== plan.length) throw new Error('Generator result mismatch.');
  const parts = measured.segments.map((segment, index) => {
    if (['id', 'text', 'at', 'max'].some((key) => segment[key] !== plan[index][key])) {
      throw new Error(`Generator changed planned sentence ${index + 1}.`);
    }
    const file = resolve(PROJECT, segment.file);
    if (!file.startsWith(`${AUDIO}${sep}`)) throw new Error(`Audio outside owned directory: ${file}`);
    return { ...inspect(file), id: segment.id, text: segment.text };
  });
  const report = {
    mode: tag,
    voice: VOICE,
    rate: RATE,
    provenance: source.provenance,
    textSha256: source.textSha256,
    sourceRecord: sourceFile,
    planFile,
    generatorMeasurement: measuredFile,
    timingPolicy: source.timingPolicy,
    segments: parts.map(({ info, id, text }) => ({ id, text, ...info })),
    summedSentenceDurationSeconds: parts.reduce((sum, part) => sum + part.info.durationSeconds, 0),
    humanListeningPerformed: false,
    measuredAt: new Date().toISOString(),
  };
  if (tag === 'measure') {
    const file = resolve(AUDIO, 'voice-measure.json');
    json(file, report);
    console.log(`Full-script measurement only: ${report.summedSentenceDurationSeconds.toFixed(3)}s; ${file}`);
    return;
  }

  const output = resolve(AUDIO, 'voice-sample.wav');
  run('ffmpeg', [
    '-v', 'error', '-nostdin', '-y',
    '-i', parts[0].info.file,
    '-f', 'lavfi', '-t', String(GAP_SECONDS), '-i', 'anullsrc=r=48000:cl=stereo',
    '-i', parts[1].info.file,
    '-filter_complex', '[0:a:0][1:a:0][2:a:0]concat=n=3:v=0:a=1[out]',
    '-map', '[out]', '-ar', String(SAMPLE_RATE), '-ac', String(CHANNELS),
    '-c:a', 'pcm_s16le', output,
  ]);
  const sample = inspect(output);
  const gapFrames = Math.round(GAP_SECONDS * SAMPLE_RATE);
  const expectedPcm = Buffer.concat([
    parts[0].pcm, Buffer.alloc(gapFrames * CHANNELS * 2), parts[1].pcm,
  ]);
  if (!sample.pcm.equals(expectedPcm)) {
    throw new Error('Sample differs from original sentence PCM plus exactly 0.35 seconds of zero PCM.');
  }
  const outputJson = resolve(AUDIO, 'voice-sample.json');
  json(outputJson, {
    ...report,
    output: sample.info,
    insertedSilenceSeconds: GAP_SECONDS,
    insertedSilenceSampleFrames: gapFrames,
    originalSentencePcmPreserved: true,
    exactConcatenationVerified: true,
    silencePolicy: '0.35 seconds added between complete sentences; original leading/trailing silence retained.',
    quality: signalMetrics(sample.pcm),
  });
  console.log(`Sample verified: ${sample.info.durationSeconds.toFixed(3)}s, 48000 Hz, 2 channels, PCM16`);
  console.log(output);
  console.log(outputJson);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
