import {DURATION, SAMPLE_RATE} from '../film/timeline';

export const SR = SAMPLE_RATE;
export const LENGTH = Math.round(DURATION * SR);
export const TAU = Math.PI * 2;

export interface Stem {
  l: Float32Array;
  r: Float32Array;
}

export function createStem(): Stem {
  return {l: new Float32Array(LENGTH), r: new Float32Array(LENGTH)};
}

export function midi(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

export function panGains(pan = 0): [number, number] {
  const angle = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

export function envelope(t: number, duration: number, attack: number, release: number): number {
  if (t < 0 || t >= duration) return 0;
  const a = attack > 0 ? Math.min(1, t / attack) : 1;
  const r = release > 0 ? Math.min(1, (duration - t) / release) : 1;
  return a * r;
}

export function tone(
  stem: Stem, at: number, frequency: number, duration: number,
  gain: number, pan = 0, timbre = 0.35, attack = 0.008,
): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  const [lg, rg] = panGains(pan);
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    phase += TAU * frequency * (1 + 0.0012 * Math.sin(t * 5.1)) / SR;
    const wave = Math.sin(phase) + timbre * 0.34 * Math.sin(phase * 2.002)
      + timbre * 0.13 * Math.sin(phase * 3.007);
    const value = wave * envelope(t, duration, attack, Math.min(0.16, duration / 2))
      * Math.exp(-1.4 * t / duration) * gain / (1 + timbre * 0.47);
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}

export function reverb(stem: Stem, mix = 0.2, rt60 = 2.2): void {
  const sources = [new Float32Array(stem.l), new Float32Array(stem.r)];
  const outputs = [stem.l, stem.r];
  const delays = [[1301, 1747, 2131, 2539], [1429, 1861, 2237, 2707]];
  for (let channel = 0; channel < 2; channel++) {
    const source = sources[channel];
    const other = sources[1 - channel];
    const output = outputs[channel];
    output.set(source);
    for (const [seconds, gain] of [[0.037, 0.2], [0.061, 0.15], [0.089, 0.1]]) {
      const delay = Math.round(seconds * SR);
      for (let i = delay; i < LENGTH; i++) output[i] += other[i - delay] * gain * mix;
    }
    const buffers = delays[channel].map(size => new Float32Array(size));
    const positions = delays[channel].map(() => 0);
    const damping = delays[channel].map(() => 0);
    for (let i = 0; i < LENGTH; i++) {
      const input = (source[i] * 0.88 + other[i] * 0.12) * 0.32;
      let wet = 0;
      for (let c = 0; c < buffers.length; c++) {
        const buffer = buffers[c];
        const position = positions[c];
        const delayed = buffer[position];
        damping[c] += 0.24 * (delayed - damping[c]);
        const feedback = 10 ** (-3 * delays[channel][c] / (rt60 * SR));
        buffer[position] = input + damping[c] * feedback;
        positions[c] = (position + 1) % buffer.length;
        wet += damping[c];
      }
      output[i] += wet * mix * 0.25;
    }
  }
}

export function finish(stem: Stem, ceiling = 0.94): number {
  const fadeIn = Math.round(0.04 * SR);
  const fadeOut = Math.round(1.8 * SR);
  let peak = 0;
  for (let i = 0; i < LENGTH; i++) {
    let fade = Math.min(1, i / fadeIn);
    if (i >= LENGTH - fadeOut) {
      const x = (LENGTH - i) / fadeOut;
      fade *= 0.5 - 0.5 * Math.cos(Math.PI * x);
    }
    stem.l[i] *= fade;
    stem.r[i] *= fade;
    peak = Math.max(peak, Math.abs(stem.l[i]), Math.abs(stem.r[i]));
  }
  const scale = peak > ceiling ? ceiling / peak : 1;
  if (scale < 1) {
    for (let i = 0; i < LENGTH; i++) {
      stem.l[i] *= scale;
      stem.r[i] *= scale;
    }
  }
  return peak * scale;
}

export function rms(stem: Stem): number {
  let sum = 0;
  for (let i = 0; i < LENGTH; i++) sum += (stem.l[i] ** 2 + stem.r[i] ** 2) / 2;
  return Math.sqrt(sum / LENGTH);
}
