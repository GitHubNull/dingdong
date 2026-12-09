import {FPS, SHOTS} from '../film/timeline';
import {LENGTH, SR, Stem, createStem, finish, midi, reverb, tone} from './dsp';
import {bass, bell, hat, impact, kick, pad, snare, sweep} from './instruments';

const CHORDS = [
  [50, 57, 62, 65], [50, 57, 62, 65], [48, 55, 60, 64], [48, 55, 60, 64],
  [46, 53, 58, 62], [45, 52, 57, 60], [43, 50, 55, 58], [50, 55, 58, 62],
  [45, 52, 57, 61], [52, 57, 61, 64], [50, 57, 62, 65], [50, 57, 62, 69],
  [46, 53, 58, 62], [48, 55, 60, 64], [50, 57, 62, 65], [45, 52, 57, 61],
  [50, 57, 62, 65], [46, 53, 58, 62], [45, 52, 57, 60], [48, 55, 60, 64],
  [50, 57, 62, 65], [43, 50, 55, 58], [46, 53, 58, 62], [45, 52, 57, 61],
];
const ROOTS = [
  38, 38, 36, 36, 34, 33, 31, 31, 33, 33, 38, 38,
  34, 36, 38, 33, 38, 34, 33, 36, 38, 31, 34, 33,
];
const ARP = [0, 1, 2, 1, 3, 2, 1, 2];

function energy(t: number): number {
  if (t < 8) return 0.08;
  if (t < 20) return 0.28;
  if (t < 32) return 0.43;
  if (t < 48) return 0.58;
  if (t < 56) return 0.95;
  if (t < 64) return 1;
  if (t < 78) return 0.62;
  if (t < 88) return 0.38;
  if (t < 96) return 0.25;
  return 0.12;
}

function atmosphere(stem: Stem): void {
  let d = 0;
  let a = 0;
  for (let i = 0; i < LENGTH; i++) {
    const t = i / SR;
    d += Math.PI * 2 * midi(38) / SR;
    a += Math.PI * 2 * midi(45) / SR;
    const breathe = 0.68 + 0.2 * Math.sin(t * 0.19) + 0.12 * Math.sin(t * 0.071);
    const level = (0.052 + energy(t) * 0.025) * breathe;
    const sub = Math.sin(d) + 0.27 * Math.sin(a) + 0.08 * Math.sin(d * 2.003);
    const air = Math.sin(a * 1.501 + Math.sin(t * 0.11)) * 0.004;
    stem.l[i] += sub * level + air;
    stem.r[i] += sub * level * 0.97 + air * 0.86;
  }
}

function harmony(stem: Stem): void {
  CHORDS.forEach((chord, index) => {
    const at = index * 4;
    const gain = 0.085 + energy(at) * 0.11;
    pad(stem, at, chord, 5.6, gain);
    if (at >= 32 && at < 64) pad(stem, at, chord.slice(1).map(n => n + 12), 4.8, 0.025);
  });
  pad(stem, 96, [38, 45, 50, 57, 62, 65, 69], 6, 0.18);
  bass(stem, 96, 38, 5.6, 0.22);
  bell(stem, 0.9, 38, 5.8, 0.13, -0.1);
}

function rhythm(stem: Stem): void {
  for (let t = 8, beat = 0; t < 94; t += 0.5, beat++) {
    const e = energy(t);
    const climax = t >= 48 && t < 64;
    const sparse = t < 20 || t >= 78;
    if (climax || (!sparse && beat % 2 === 0) || (sparse && beat % 4 === 0)) {
      kick(stem, t, 0.19 + e * 0.18);
    }
    if (!climax && t >= 20 && t < 48 && beat % 8 === 7) kick(stem, t, 0.15);
    if (t >= 20 && t < 78 && beat % 4 === 2) snare(stem, t, 0.12 + e * 0.12, 0.08);
    if (!sparse || beat % 2 === 0) {
      const chord = Math.min(ROOTS.length - 1, Math.floor(t / 4));
      const note = ROOTS[chord] + (climax && beat % 4 === 3 ? 12 : 0);
      bass(stem, t, note, climax ? 0.43 : 0.62, 0.075 + e * 0.085);
    }
  }
  for (let t = 20; t < 78; t += 0.125) {
    const climax = t >= 48 && t < 64;
    const step = Math.round(t * 8);
    if (!climax && step % 2) continue;
    if (t < 32 && step % 4) continue;
    const accent = step % 8 === 0;
    hat(stem, t, (accent ? 0.1 : 0.065) * (0.7 + energy(t) * 0.5),
      Math.sin(t * 1.7) * 0.55, climax && step % 8 === 6);
  }
}

function ostinato(stem: Stem): void {
  for (let t = 12; t < 94; t += 0.125) {
    const step = Math.round(t * 8);
    const climax = t >= 48 && t < 64;
    if (!climax && step % 2) continue;
    if (t < 20 && step % 4) continue;
    if (t >= 78 && step % 4) continue;
    const chord = CHORDS[Math.min(CHORDS.length - 1, Math.floor(t / 4))];
    const arpStep = Math.round(t * (climax ? 8 : 4));
    const note = chord[ARP[arpStep % ARP.length]] + 12 + (climax && step % 4 === 3 ? 12 : 0);
    const gain = 0.025 + energy(t) * 0.035;
    tone(stem, t, midi(note), climax ? 0.2 : 0.34, gain,
      Math.sin(t * 0.83) * 0.65, climax ? 0.65 : 0.38);
    if (climax && step % 4 === 0) {
      tone(stem, t, midi(note - 12), 0.32, 0.035, -Math.sin(t * 0.83) * 0.7, 0.25);
    }
  }
}

function transitions(stem: Stem): void {
  for (const shot of SHOTS) {
    const at = shot.start / FPS;
    if ([20, 32, 48, 64, 78, 88, 96].includes(at)) {
      impact(stem, at, at === 48 ? 0.24 : at === 96 ? 0.2 : 0.11);
    }
  }
  sweep(stem, 46, 2, 0.075, true, -0.3);
  sweep(stem, 62, 2, 0.09, false, 0.3);
  tone(stem, 63.75, midi(74), 0.5, 0.06, 0, 0.7);
}

export function renderScore(): Stem {
  const stem = createStem();
  atmosphere(stem);
  harmony(stem);
  rhythm(stem);
  ostinato(stem);
  transitions(stem);
  reverb(stem, 0.24, 2.65);
  finish(stem, 0.92);
  return stem;
}
