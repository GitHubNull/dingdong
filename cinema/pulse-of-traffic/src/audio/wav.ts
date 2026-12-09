import {writeFileSync} from 'node:fs';
import {LENGTH, SR, Stem} from './dsp';

export interface WavStats {
  bytes: number;
  peak: number;
  peakDbfs: number;
}

export function writeWav24(path: string, stem: Stem): WavStats {
  if (stem.l.length !== LENGTH || stem.r.length !== LENGTH) throw new Error('PCM 长度不匹配');
  const dataSize = LENGTH * 2 * 3;
  const buffer = Buffer.allocUnsafe(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 6, 28);
  buffer.writeUInt16LE(6, 32);
  buffer.writeUInt16LE(24, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  let offset = 44;
  let peak = 0;
  for (let i = 0; i < LENGTH; i++) {
    for (const sample of [stem.l[i], stem.r[i]]) {
      peak = Math.max(peak, Math.abs(sample));
      if (!Number.isFinite(sample)) throw new Error(`非法采样：${i}`);
      const clamped = Math.max(-1, Math.min(1, sample));
      const value = Math.round(clamped * 8388607);
      buffer[offset++] = value & 255;
      buffer[offset++] = value >> 8 & 255;
      buffer[offset++] = value >> 16 & 255;
    }
  }
  writeFileSync(path, buffer);
  return {bytes: buffer.length, peak, peakDbfs: 20 * Math.log10(Math.max(peak, 1e-9))};
}

export function mixdown(score: Stem, effects: Stem): Stem {
  const mix: Stem = {l: new Float32Array(LENGTH), r: new Float32Array(LENGTH)};
  for (let i = 0; i < LENGTH; i++) {
    mix.l[i] = score.l[i] + effects.l[i];
    mix.r[i] = score.r[i] + effects.r[i];
  }
  return mix;
}
