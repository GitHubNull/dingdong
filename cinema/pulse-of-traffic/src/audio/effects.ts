import {SOUND_CUES} from '../content/cues.sound';
import type {SoundCue} from '../film/types';
import {LENGTH, SR, Stem, createStem, finish, midi, panGains, reverb, tone} from './dsp';
import {bell, impact, sweep, wood} from './instruments';

function tunnel(stem: Stem): void {
  const start = 8 * SR;
  const end = 20 * SR;
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / SR - 8;
    const progress = t / 12;
    phase += Math.PI * 2 * (54 + 8 * Math.sin(t * 0.41)) / SR;
    const freeze = t > 9.5 ? Math.min(1, 0.25 + Math.abs(t - 9.5) * 1.5) : 1;
    const env = Math.min(1, t / 0.8, (12 - t) / 1.2) * freeze;
    const [lg, rg] = panGains(Math.sin(t * 0.37) * 0.72);
    const body = Math.sin(phase) * (0.017 + Math.sin(progress * Math.PI) * 0.008);
    const value = (body + Math.sin(phase * 1.5) * 0.004
      + Math.sin(phase * 2.01) * 0.003) * env;
    stem.l[i] += value * lg;
    stem.r[i] += value * rg;
  }
}

function constellation(stem: Stem): void {
  const notes = [74, 77, 81, 86, 81, 77, 74, 79];
  for (let t = 20.4, index = 0; t < 47.5; t += 1.5, index++) {
    const prism = t >= 32;
    const note = notes[index % notes.length] + (prism && index % 3 === 0 ? 12 : 0);
    const pan = Math.sin(index * 2.17) * 0.82;
    if (prism) bell(stem, t, note, 1.7, 0.038, pan);
    else tone(stem, t, midi(note), 0.42, 0.035, pan, 0.65);
  }
}

function concurrentAir(stem: Stem): void {
  let phase = 0;
  for (let i = 48 * SR; i < 64 * SR; i++) {
    const t = i / SR - 48;
    phase += Math.PI * 2 * (86 + 12 * Math.sin(t * 0.4)) / SR;
    const gate = Math.exp(-((t * 8) % 1) * 5);
    const toneValue = Math.sin(phase) + 0.2 * Math.sin(phase * 2.01);
    const value = toneValue * gate * 0.009 * Math.min(1, t / 0.5, (16 - t) / 0.8);
    stem.l[i] += value * (0.7 + 0.3 * Math.sin(t * 2.1));
    stem.r[i] += value * (0.7 - 0.3 * Math.sin(t * 2.1));
  }
}

function archive(stem: Stem, at: number, gain: number, pan: number): void {
  sweep(stem, at, 0.85, gain * 0.17, false, pan);
  wood(stem, at + 0.03, 45, gain * 0.3, pan);
  for (let k = 0; k < 6; k++) {
    wood(stem, at + 0.11 + k * 0.072, 81 + (k % 3) * 3, gain * 0.055, pan + (k - 3) * 0.08);
  }
  tone(stem, at + 0.18, midi(62), 1.2, gain * 0.07, pan, 0.22);
  tone(stem, at + 0.52, midi(69), 1.1, gain * 0.045, -pan, 0.18);
}

function scan(stem: Stem, cue: SoundCue): void {
  const gain = cue.gain ?? 0.5;
  const duration = cue.at === 62 ? 2 : 3.2;
  const tunnelScan = cue.at === 10 || cue.at === 20;
  sweep(stem, cue.at, duration, gain * (tunnelScan ? 0.09 : 0.24), true, cue.pan ?? -0.35);
  for (let k = 0; k < 12; k++) {
    const at = cue.at + k * duration / 12;
    tone(stem, at, midi(74 + (k % 5) * 2), 0.1, gain * 0.025,
      -0.75 + k / 11 * 1.5, 0.72, 0.002);
  }
}

function signature(stem: Stem, cue: SoundCue): void {
  const second = cue.at > 96;
  const gain = second ? 0.42 : 0.5;
  const pan = second ? 0.13 : -0.13;
  bell(stem, cue.at, cue.note ?? (second ? 69 : 62), 5.15, gain, pan);
  bell(stem, cue.at, (cue.note ?? 62) + 12, 4.6, gain * 0.19, -pan);
  tone(stem, cue.at, midi((cue.note ?? 62) - 12), 4.8, gain * 0.075, 0, 0.08, 0.012);
}

function renderCue(stem: Stem, cue: SoundCue): void {
  const gain = cue.gain ?? 0.5;
  const pan = cue.pan ?? 0;
  switch (cue.kind) {
    case 'bell':
      if (cue.at >= 96) signature(stem, cue);
      else bell(stem, cue.at, cue.note ?? 62, cue.at < 2 ? 5.5 : 3.1, gain * 0.26, pan);
      break;
    case 'impact':
      impact(stem, cue.at, gain * 0.42);
      tone(stem, cue.at, midi(50), 1.1, gain * 0.055, 0, 0.42);
      break;
    case 'whoosh':
      sweep(stem, cue.at, 2.2, gain * (cue.at === 8 ? 0.18 : 0.32), true, -0.65);
      break;
    case 'scan':
      scan(stem, cue);
      break;
    case 'tick':
      wood(stem, cue.at, cue.note ?? 74, 0.17, pan);
      tone(stem, cue.at, midi((cue.note ?? 74) + 12), 0.16, 0.035, pan, 0.6);
      break;
    case 'queue':
      wood(stem, cue.at, (cue.note ?? 62) + 12, 0.16, pan);
      break;
    case 'archive':
      archive(stem, cue.at, gain, pan);
      break;
    case 'pulse':
      tone(stem, cue.at, midi(cue.at >= 48 && cue.at < 64 ? 50 : 45), 0.15,
        gain * 0.075, Math.sin(cue.at) * 0.15, 0.2, 0.004);
      break;
  }
}

export function renderEffects(): Stem {
  const stem = createStem();
  tunnel(stem);
  constellation(stem);
  concurrentAir(stem);
  for (const cue of SOUND_CUES) renderCue(stem, cue);
  sweep(stem, 95.65, 0.32, 0.035, false, 0);
  reverb(stem, 0.19, 2.15);
  finish(stem, 0.9);
  if (stem.l.length !== LENGTH) throw new Error('音效采样长度错误');
  return stem;
}
