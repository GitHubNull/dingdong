import {LENGTH, SR, TAU, Stem, envelope, midi, panGains} from './dsp';

export function pad(
  stem: Stem, at: number, notes: number[], duration: number, gain: number,
): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  notes.forEach((note, index) => {
    for (let side = 0; side < 2; side++) {
      const frequency = midi(note) * (side ? 1.0027 : 0.9973);
      const pan = notes.length === 1 ? 0 : (index / (notes.length - 1) - 0.5) * 1.25;
      const [lg, rg] = panGains(pan + (side ? 0.08 : -0.08));
      let phase = side * 0.7;
      for (let i = start; i < end; i++) {
        const t = i / SR - at;
        phase += TAU * frequency * (1 + 0.0018 * Math.sin(t * 0.73 + index)) / SR;
        const wave = Math.sin(phase) + 0.24 * Math.sin(phase * 2)
          + 0.09 * Math.sin(phase * 3) + 0.035 * Math.sin(phase * 4.01);
        const env = envelope(t, duration, Math.min(1.1, duration / 4), Math.min(1.5, duration / 3));
        const value = wave * env * gain / (notes.length * 1.38);
        stem.l[i] += value * lg * (side ? 0.72 : 1);
        stem.r[i] += value * rg * (side ? 1 : 0.72);
      }
    }
  });
}

export function bell(
  stem: Stem, at: number, note: number, duration: number, gain: number, pan = 0,
): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  const [lg, rg] = panGains(pan);
  const ratios = [1, 2.004, 2.756, 4.072, 5.404, 6.813];
  const weights = [1, 0.47, 0.3, 0.17, 0.1, 0.055];
  const frequency = midi(note);
  const phases = ratios.map(() => 0);
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    let value = 0;
    for (let p = 0; p < ratios.length; p++) {
      phases[p] += TAU * frequency * ratios[p] / SR;
      const decay = Math.exp(-t * (0.7 + ratios[p] * 0.19));
      value += Math.sin(phases[p]) * weights[p] * decay;
    }
    const strike = Math.sin(TAU * frequency * 5.011 * t) * Math.exp(-t * 95) * 0.12;
    const env = envelope(t, duration, 0.003, Math.min(0.45, duration / 3));
    const sample = (value + strike) * env * gain / 1.95;
    stem.l[i] += sample * lg;
    stem.r[i] += sample * rg;
  }
}

export function bass(
  stem: Stem, at: number, note: number, duration: number, gain: number,
): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    phase += TAU * midi(note) / SR;
    const wave = Math.sin(phase) + 0.28 * Math.sin(phase * 2) + 0.08 * Math.sin(phase * 3);
    const value = wave * envelope(t, duration, 0.012, 0.13)
      * Math.exp(-t * 1.8) * gain / 1.35;
    stem.l[i] += value * 0.707;
    stem.r[i] += value * 0.707;
  }
}

export function kick(stem: Stem, at: number, gain: number): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + 0.62) * SR));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    phase += TAU * (45 + 105 * Math.exp(-t * 25)) / SR;
    const body = Math.sin(phase) * Math.exp(-t * 7.2);
    const click = Math.sin(TAU * 1400 * t) * Math.exp(-t * 110) * 0.07;
    const value = (body + click) * envelope(t, 0.62, 0.002, 0.16) * gain;
    stem.l[i] += value * 0.72;
    stem.r[i] += value * 0.72;
  }
}

export function snare(stem: Stem, at: number, gain: number, pan = 0): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + 0.38) * SR));
  const [lg, rg] = panGains(pan);
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    phase += TAU * 185 / SR;
    const wire = (Math.sin(TAU * 1470 * t) + 0.6 * Math.sin(TAU * 2317 * t)
      + 0.4 * Math.sin(TAU * 3181 * t)) * Math.exp(-t * 19) * 0.25;
    const body = Math.sin(phase) * Math.exp(-t * 20) * 0.45;
    const value = (wire + body) * envelope(t, 0.38, 0.002, 0.1) * gain * 0.55;
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}

export function hat(stem: Stem, at: number, gain: number, pan = 0, open = false): void {
  const duration = open ? 0.28 : 0.09;
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  const [lg, rg] = panGains(pan);
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    const metal = Math.sin(TAU * 6327 * t) * 0.18 + Math.sin(TAU * 8191 * t) * 0.12
      + Math.sin(TAU * 10411 * t) * 0.07 + Math.sin(TAU * 12311 * t) * 0.05;
    const value = metal * Math.exp(-t * (open ? 15 : 48))
      * envelope(t, duration, 0.003, duration / 2) * gain * 0.38;
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}

export function wood(
  stem: Stem, at: number, note: number, gain: number, pan = 0,
): void {
  const duration = 0.42;
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  const [lg, rg] = panGains(pan);
  const frequency = midi(note);
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    const modes = Math.sin(TAU * frequency * t) * Math.exp(-t * 18)
      + 0.46 * Math.sin(TAU * frequency * 2.317 * t) * Math.exp(-t * 25)
      + 0.2 * Math.sin(TAU * frequency * 4.251 * t) * Math.exp(-t * 34);
    const strike = Math.sin(TAU * frequency * 6.13 * t) * Math.exp(-t * 100) * 0.12;
    const value = (modes + strike)
      * envelope(t, duration, 0.001, 0.09) * gain * 0.55;
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}

export function impact(stem: Stem, at: number, gain: number): void {
  const duration = 2.6;
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    phase += TAU * (35 + 32 * Math.exp(-t * 5)) / SR;
    const sub = Math.sin(phase) * Math.exp(-t * 2.1);
    const air = Math.sin(TAU * (180 * t + 12 * t * t)) * Math.exp(-t * 3.8) * 0.08;
    const metal = Math.sin(TAU * 213 * t) * Math.exp(-t * 4) * 0.08;
    const value = (sub + air + metal) * envelope(t, duration, 0.008, 0.65) * gain;
    stem.l[i] += value * 0.7;
    stem.r[i] += value * 0.7;
  }
}

export function sweep(
  stem: Stem, at: number, duration: number, gain: number,
  upward = true, pan = 0,
): void {
  const start = Math.max(0, Math.floor(at * SR));
  const end = Math.min(LENGTH, Math.ceil((at + duration) * SR));
  let phase = 0;
  let overtone = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - at;
    const progress = Math.max(0, Math.min(1, t / duration));
    const shaped = upward ? progress * progress : (1 - progress) ** 2;
    const frequency = 130 * 2 ** (shaped * 4.5);
    phase += TAU * frequency / SR;
    overtone += TAU * frequency * 1.503 / SR;
    const movingPan = Math.max(-1, Math.min(1, pan + (progress - 0.5) * 1.1));
    const [lg, rg] = panGains(movingPan);
    const value = (Math.sin(phase) * 0.18 + Math.sin(overtone) * 0.065
      + Math.sin(phase * 2.01) * 0.03) * Math.sin(Math.PI * progress) ** 1.4 * gain;
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}
