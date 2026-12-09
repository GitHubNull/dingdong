import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const SR = 44100, DUR = 90, N = SR * DUR;
const BPM = 72, BEAT = 60 / BPM, BAR = BEAT * 4;
const CUT = 73.19;

const F = { D2: 73.42, Bb2: 116.54, G2: 98.0, A2: 110.0, F2: 87.31, C2: 65.41,
  D3: 146.83, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63, D4: 293.66, E4: 329.63,
  F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, Csharp5: 554.37, D5: 587.33,
  E5: 659.26, F5: 698.46, A5: 880.0 };

const CHORDS = {
  Dm: { root: F.D2, pad: [F.D3, F.A3, F.D4], notes: [F.A4, F.F4, F.D5, F.A4, F.C5, F.F4, F.D4, F.A4] },
  Bb: { root: F.Bb2, pad: [F.Bb3, F.F3, F.D4], notes: [F.Bb4, F.F4, F.D5, F.Bb4, F.C5, F.F4, F.D4, F.F4] },
  Gm: { root: F.G2, pad: [F.G3, F.Bb3, F.D4], notes: [F.G4, F.D5, F.Bb4, F.G4, F.D5, F.F4, F.Bb4, F.D5] },
  A: { root: F.A2, pad: [F.A3, F.Csharp5 / 2, F.E4], notes: [F.A4, F.E5, F.Csharp5, F.A4, F.E5, F.G4, F.Csharp5, F.E5] },
  F: { root: F.F2, pad: [F.F3, F.A3, F.C4], notes: [F.F4, F.C5, F.A4, F.F5, F.C5, F.A4, F.F4, F.A4] },
  C: { root: F.C2, pad: [F.C4, F.E4, F.G4], notes: [F.C5, F.G4, F.E5, F.C5, F.G4, F.E4, F.G4, F.C5] },
};

const BARS = [
  { ch: 'Dm', pad: 0.030, pluck: [0, 0, 0, 0, 0.5, 0, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.030, pluck: [0, 0, 0.4, 0, 0, 0, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.032, pluck: [0, 0, 0, 0, 0, 0.45, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.034, pluck: [0, 0.4, 0, 0, 0, 0, 0.5, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.036, pluck: [0.4, 0, 0.5, 0, 0, 0.45, 0, 0.5], tick: 0.004, bass: 'half' },
  { ch: 'Bb', pad: 0.040, pluck: [0.45, 0, 0.5, 0, 0.4, 0, 0.5, 0.3], tick: 0.005, bass: 'half' },
  { ch: 'Gm', pad: 0.042, pluck: [0.45, 0, 0.55, 0, 0.45, 0, 0.55, 0.35], tick: 0.006, bass: 'half' },
  { ch: 'A', pad: 0.046, pluck: [0.5, 0.3, 0.55, 0.3, 0.5, 0.35, 0.6, 0.35], tick: 0.008, bass: 'quarters' },
  { ch: 'Dm', pad: 0.050, pluck: [0.55, 0.35, 0.6, 0.35, 0.55, 0.4, 0.65, 0.4], tick: 0.009, bass: 'quarters' },
  { ch: 'Bb', pad: 0.048, pluck: [0.5, 0.3, 0.55, 0.3, 0.5, 0.35, 0.6, 0.35], tick: 0.008, bass: 'quarters' },
  { ch: 'Gm', pad: 0.046, pluck: [0.45, 0.3, 0.5, 0.3, 0.45, 0.3, 0.55, 0.3], tick: 0.007, bass: 'quarters' },
  { ch: 'Dm', pad: 0.045, pluck: [0, 0, 0, 0, 0, 0, 0, 0], tick: 0.002, bass: 'heart' },
  { ch: 'Dm', pad: 0.040, pluck: [0, 0, 0.4, 0, 0, 0, 0, 0], tick: 0.002, bass: 'heart' },
  { ch: 'Gm', pad: 0.050, pluck: [0.4, 0, 0.5, 0, 0.45, 0, 0.5, 0.3], tick: 0.008, bass: 'quarters' },
  { ch: 'A', pad: 0.055, pluck: [0.5, 0.3, 0.55, 0.3, 0.5, 0.35, 0.6, 0.35], tick: 0.010, bass: 'eighths' },
  { ch: 'Gm', pad: 0.050, pluck: [0.5, 0.3, 0.55, 0.3, 0.5, 0.35, 0.6, 0.35], tick: 0.011, bass: 'eighths' },
  { ch: 'A', pad: 0.058, pluck: [0.55, 0.35, 0.6, 0.35, 0.55, 0.4, 0.65, 0.4], tick: 0.012, bass: 'eighths' },
  { ch: 'F', pad: 0.060, pluck: [0.6, 0.4, 0.65, 0.4, 0.6, 0.45, 0.7, 0.45], tick: 0.014, bass: 'eighths', oct: true },
  { ch: 'C', pad: 0.062, pluck: [0.65, 0.45, 0.7, 0.45, 0.65, 0.5, 0.75, 0.5], tick: 0.015, bass: 'eighths', oct: true },
  { ch: 'Dm', pad: 0.064, pluck: [0.7, 0.5, 0.75, 0.5, 0.7, 0.55, 0.8, 0.55], tick: 0.016, bass: 'eighths', oct: true },
  { ch: 'Bb', pad: 0.060, pluck: [0.6, 0.4, 0.65, 0.4, 0.6, 0.45, 0.7, 0.45], tick: 0.014, bass: 'eighths', oct: true },
  { ch: 'Bb', pad: 0.050, pluck: [0, 0, 0, 0, 0, 0, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'F', pad: 0.050, pluck: [0, 0, 0.4, 0, 0, 0, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'C', pad: 0.050, pluck: [0, 0, 0, 0, 0, 0.4, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.055, pluck: [0, 0, 0, 0, 0, 0, 0, 0], tick: 0, bass: 'drone' },
  { ch: 'Dm', pad: 0.050, pluck: [0, 0, 0, 0, 0, 0, 0, 0], tick: 0, bass: 'drone' },
];

let seed = 20261209;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const bgm = new Float32Array(N);
const sfx = new Float32Array(N);
const add = (start, dur, fn) => {
  const s0 = Math.max(0, Math.round(start * SR));
  const s1 = Math.min(N, Math.round((start + dur) * SR));
  for (let i = s0; i < s1; i++) bgm[i] += fn((i - s0) / SR);
};
const addSfx = (start, dur, fn) => {
  const s0 = Math.max(0, Math.round(start * SR));
  const s1 = Math.min(N, Math.round((start + dur) * SR));
  for (let i = s0; i < s1; i++) sfx[i] += fn((i - s0) / SR);
};

function sfxClick(t) {
  addSfx(t, 0.05, x => 0.07 * Math.exp(-x / 0.012) * (Math.sin(2 * Math.PI * 1400 * x) + 0.5 * (rnd() * 2 - 1)));
}
function sfxSwoosh(t, amp = 0.075, f0 = 500, f1 = 1500) {
  addSfx(t, 0.24, x => amp * Math.sin(Math.PI * x / 0.24) ** 2 * (rnd() * 2 - 1) * Math.sin(2 * Math.PI * (f0 + (f1 - f0) * (x / 0.24)) * x));
}
function sfxPop(t, freq = 900, amp = 0.07) {
  addSfx(t, 0.18, x => amp * Math.min(1, x / 0.004) * Math.exp(-x / 0.06) * Math.sin(2 * Math.PI * freq * (1 + 0.12 * Math.exp(-x / 0.02)) * x));
}
function sfxBeep(t) {
  addSfx(t, 0.09, x => 0.06 * Math.exp(-x / 0.05) * Math.sin(2 * Math.PI * 1568 * x));
  addSfx(t + 0.11, 0.1, x => 0.06 * Math.exp(-x / 0.05) * Math.sin(2 * Math.PI * 2093 * x));
}
function sfxBlip(t) {
  addSfx(t, 0.14, x => 0.055 * Math.exp(-x / 0.05) * Math.sin(2 * Math.PI * 660 * x));
}
function sfxChime(t) {
  addSfx(t, 0.2, x => 0.07 * Math.exp(-x / 0.09) * Math.sin(2 * Math.PI * 784 * x));
  addSfx(t + 0.14, 0.26, x => 0.07 * Math.exp(-x / 0.12) * Math.sin(2 * Math.PI * 1175 * x));
}
function sfxChord(t) {
  for (const f of [587.33, 698.46, 880.0]) addSfx(t, 0.6, x => 0.045 * Math.min(1, x / 0.02) * Math.exp(-x / 0.25) * Math.sin(2 * Math.PI * f * x));
}
function sfxStamp(t) {
  addSfx(t, 0.3, x => 0.17 * Math.exp(-x / 0.12) * Math.sin(2 * Math.PI * 90 * x) + 0.045 * Math.exp(-x / 0.02) * (rnd() * 2 - 1));
}
function sfxTick(t) {
  addSfx(t, 0.04, x => 0.05 * Math.exp(-x / 0.015) * ((rnd() * 2 - 1) - 0.5 * (rnd() * 2 - 1)));
}
function sfxLowSoft(t) {
  addSfx(t, 0.5, x => 0.055 * Math.min(1, x / 0.08) * Math.exp(-x / 0.3) * Math.sin(2 * Math.PI * 220 * x));
}

function pluck(start, freq, amp) {
  add(start, 0.9, t => {
    const a = Math.min(1, t / 0.006);
    return amp * a * Math.exp(-t / 0.22) * (Math.sin(2 * Math.PI * freq * t) + 0.32 * Math.sin(4 * Math.PI * freq * t) * Math.exp(-t / 0.09));
  });
}
function bass(start, freq, amp, dur) {
  add(start, dur, t => {
    const a = Math.min(1, t / 0.02);
    const r = Math.min(1, Math.max(0, (dur - t) / 0.12));
    return amp * a * r * (Math.sin(2 * Math.PI * freq * t) + 0.12 * Math.sin(4 * Math.PI * freq * t));
  });
}
function pad(start, dur, freqs, amp) {
  add(start, dur, t => {
    const a = Math.min(1, t / 0.8), r = Math.min(1, Math.max(0, (dur - t) / 1.0));
    let v = 0;
    for (const f of freqs) v += Math.sin(2 * Math.PI * f * t) + 0.55 * Math.sin(2 * Math.PI * f * 1.003 * t) + 0.3 * Math.sin(2 * Math.PI * f * 0.997 * t);
    return amp * a * r * v;
  });
}
function tick(start, amp) {
  add(start, 0.03, t => amp * Math.exp(-t / 0.006) * ((rnd() * 2 - 1) - 0.6 * (rnd() * 2 - 1)));
}
function whoosh(center, amp, dur = 0.7) {
  add(center - dur / 2, dur, t => {
    const env = Math.sin(Math.PI * (t / dur)) ** 2;
    return amp * env * (rnd() * 2 - 1);
  });
}
function riser(start, dur, amp) {
  add(start, dur, t => {
    const u = t / dur;
    return amp * u * u * ((rnd() * 2 - 1) * 0.7 + Math.sin(2 * Math.PI * (180 + 620 * u * u) * t));
  });
}
function impact(start, amp) {
  add(start, 1.4, t => amp * Math.exp(-t / 0.5) * Math.sin(2 * Math.PI * (66 - 26 * Math.min(1, t / 0.9)) * t));
}
function bell(start, freq, amp, decay) {
  add(start, decay * 4, t => amp * Math.min(1, t / 0.01) * Math.exp(-t / decay) * (Math.sin(2 * Math.PI * freq * t) + 0.4 * Math.sin(2 * Math.PI * freq * 2.01 * t) * Math.exp(-t / (decay * 0.5))));
}

const BASS_STYLE = {
  drone: [[0, 0.07, BAR]],
  half: [[0, 0.08, BEAT * 1.4], [2 * BEAT, 0.06, BEAT * 1.1]],
  quarters: [[0, 0.075, BEAT * 0.85], [BEAT, 0.06, BEAT * 0.8], [2 * BEAT, 0.07, BEAT * 0.85], [3 * BEAT, 0.06, BEAT * 0.8]],
  eighths: Array.from({ length: 8 }, (_, i) => [i * BEAT / 2, i % 2 ? 0.05 : 0.075, BEAT * 0.42]),
  heart: Array.from({ length: 4 }, (_, i) => [i * BEAT, 0.055, 0.18]),
};

BARS.forEach((bar, b) => {
  const t0 = b * BAR;
  if (t0 >= DUR) return;
  const plG = b <= 3 ? 0.55 : b >= 17 && b <= 20 ? 1.9 : b >= 7 && b <= 16 ? 0.88 : 1;
  const pdG = b <= 3 ? 0.5 : b === 11 || b === 12 ? 0.5 : b >= 7 && b <= 16 ? 0.9 : 1;
  const bassG = b >= 17 && b <= 20 ? 1.5 : b === 11 || b === 12 ? 0.75 : 1;
  const chord = CHORDS[bar.ch];
  pad(t0, BAR + 0.6, chord.pad, bar.pad * pdG);
  if (b >= 17 && b <= 20) pad(t0, BAR, [F.A4, F.D5], 0.022);
  for (const [off, amp, dur] of BASS_STYLE[bar.bass]) {
    const t = t0 + off;
    if (t < CUT + 0.2) bass(t, chord.root, amp * bassG, dur);
  }
  if (t0 >= CUT) return;
  for (let slot = 0; slot < 8; slot++) {
    const t = t0 + slot * (BAR / 8);
    const amp = bar.pluck[slot];
    if (amp && t < CUT) {
      const note = chord.notes[(slot + b) % 8];
      pluck(t, note, amp * 0.11 * plG);
      if (bar.oct) pluck(t + 0.004, note * 2, amp * 0.055 * plG);
    }
    if (bar.tick && t < CUT) {
      if (slot % 2 === 1) tick(t, bar.tick);
      if (bar.tick > 0.012) tick(t + BAR / 16, bar.tick * 0.55);
    }
  }
});
add(59.74, 1.2, t => 0.05 * Math.min(1, t / 0.01) * Math.exp(-t / 0.35) * (Math.sin(2 * Math.PI * F.F3 * t) + Math.sin(2 * Math.PI * F.A3 * t) + Math.sin(2 * Math.PI * F.C4 * t)));

riser(22.59, 2.0, 0.045);
impact(24.59, 0.16);
riser(57.24, 2.5, 0.06);
impact(59.74, 0.22);
impact(CUT, 0.10);
whoosh(14.72, 0.02);
whoosh(24.59, 0.02);
whoosh(59.74, 0.025);
bell(82.35, F.D5, 0.075, 0.9);
bell(82.37, F.A5, 0.035, 1.2);
bell(82.4, F.D3 * 2, 0.03, 2.0);

const cap = t => t * (3.4 / 4.6);
const con = t => 7.6 + t * (14.72 - 7.6) / 8;
const ses = t => 14.72 + 0.3 + t * (8.2 / 8);

sfxTick(4.4); sfxTick(5.4); sfxTick(6.4);
sfxSwoosh(cap(0.45)); sfxTick(cap(0.95)); sfxClick(cap(1.2)); sfxSwoosh(cap(1.7));
sfxPop(cap(2.1), 760, 0.04); sfxPop(cap(2.3), 980, 0.05); sfxTick(cap(2.85));
sfxSwoosh(2.7, 0.03, 900, 300);
sfxClick(con(0.55)); sfxPop(con(1.4), 880); sfxBeep(con(3)); sfxBlip(con(3.65));
sfxClick(con(4.15)); sfxLowSoft(con(4.4)); sfxChime(con(5.25)); sfxChord(con(5.8));
sfxClick(con(6.15)); sfxSwoosh(con(6.4)); sfxTick(con(6.85)); sfxPop(con(7.3), 1040, 0.05); sfxTick(con(7.8));
sfxClick(ses(1.25)); sfxTick(ses(2.05)); sfxClick(ses(3.65)); sfxTick(ses(4.45));
sfxSwoosh(ses(6), 0.06); sfxSwoosh(ses(6.9), 0.04, 900, 400);
for (let r = 0; r < 7; r++) { const t = 24.59 + 1.6 + r * 1.35; if (r % 2) sfxClick(t); else sfxTick(t); }
sfxSwoosh(37.78, 0.055); sfxChime(40.19);
sfxSwoosh(43.65, 0.055, 450, 1400); sfxSwoosh(44.12, 0.05, 520, 1600);
sfxPop(45.99, 980, 0.05); sfxPop(47.53, 740, 0.05);
sfxStamp(48.73); sfxStamp(49.59);
sfxSwoosh(52.1, 0.045, 700, 1200); sfxTick(52.9); sfxTick(53.6); sfxPop(54.3, 880, 0.045); sfxBlip(56.4);
sfxClick(61.94); sfxSwoosh(62.22, 0.07); sfxLowSoft(63.33);
for (let i = 0; i < 6; i++) sfxPop(64.38 + i * 0.312, i % 2 ? 880 : 1040, 0.045);
sfxTick(67.04); sfxTick(67.13);
sfxSwoosh(67.94, 0.045, 700, 1200); sfxTick(68.34); sfxTick(68.94); sfxPop(69.54, 880, 0.045); sfxBlip(70.34);

for (let i = 0; i < N; i++) {
  const t = i / SR;
  if (t < 0.8) bgm[i] *= t / 0.8;
  if (t > DUR - 2.6) bgm[i] *= Math.max(0, (DUR - t) / 2.6);
}

const dec = spawnSync('ffmpeg', ['-y', '-hide_banner', '-v', 'error', '-i', 'audio/完整配音E-自然庄重-加停顿.wav', '-f', 's16le', '-acodec', 'pcm_s16le', '-ar', String(SR), '-ac', '2', 'qa/vo-mix.raw'], { encoding: 'utf8' });
if (dec.status !== 0) throw new Error('VO decode failed: ' + dec.stderr);
const voBuf = readFileSync('qa/vo-mix.raw');
const vo = new Float32Array(N);
const voFrames = Math.min(N, voBuf.length / 4);
for (let i = 0; i < voFrames; i++) vo[i] = (voBuf.readInt16LE(i * 4) + voBuf.readInt16LE(i * 4 + 2)) / 65536;

const W = 2048, win = Math.ceil(N / W), duck = new Float32Array(N);
let g = 1;
for (let w = 0; w < win; w++) {
  let sum = 0;
  const s0 = w * W, s1 = Math.min(N, s0 + W);
  for (let i = s0; i < s1; i++) sum += vo[i] * vo[i];
  const rms = Math.sqrt(sum / Math.max(1, s1 - s0));
  const target = rms > 0.006 ? 0.52 : 1;
  g += (target - g) * (target < g ? 0.22 : 0.03);
  for (let i = s0; i < s1; i++) duck[i] = g;
}

const mix = new Float32Array(N);
let peak = 0;
for (let i = 0; i < N; i++) { const v = vo[i] * 0.95 + bgm[i] * 2.0 * duck[i] + sfx[i] * 2.3; mix[i] = v; peak = Math.max(peak, Math.abs(v)); }
const gain = peak > 0.98 ? 0.98 / peak : 1;
const out = Buffer.alloc(N * 4), bgm16 = Buffer.alloc(N * 4), sfx16 = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  const v = Math.round(Math.max(-1, Math.min(1, mix[i] * gain)) * 32767);
  out.writeInt16LE(v, i * 4); out.writeInt16LE(v, i * 4 + 2);
  const b = Math.round(Math.max(-1, Math.min(1, bgm[i])) * 32767);
  bgm16.writeInt16LE(b, i * 4); bgm16.writeInt16LE(b, i * 4 + 2);
  const s = Math.round(Math.max(-1, Math.min(1, sfx[i])) * 32767);
  sfx16.writeInt16LE(s, i * 4); sfx16.writeInt16LE(s, i * 4 + 2);
}
writeFileSync('qa/mix.raw', out); writeFileSync('qa/bgm.raw', bgm16); writeFileSync('qa/sfx.raw', sfx16);
for (const [raw, wav] of [['qa/mix.raw', 'audio/mix-preview-raw.wav'], ['qa/bgm.raw', 'audio/bgm.wav'], ['qa/sfx.raw', 'audio/sfx-actions.wav']]) {
  const enc = spawnSync('ffmpeg', ['-y', '-hide_banner', '-v', 'error', '-f', 's16le', '-ar', String(SR), '-ac', '2', '-i', raw, '-c:a', 'pcm_s16le', wav], { encoding: 'utf8' });
  if (enc.status !== 0) throw new Error('encode failed ' + wav);
}
const probe = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', 'audio/mix-preview-raw.wav', '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
const m = (probe.stderr || '').match(/\{[\s\S]*"input_i"[\s\S]*\}/);
if (!m) throw new Error('loudnorm analysis failed');
const v = JSON.parse(m[0]);
const apply = spawnSync('ffmpeg', ['-y', '-hide_banner', '-v', 'error', '-i', 'audio/mix-preview-raw.wav', '-af',
  `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${v.input_i}:measured_TP=${v.input_tp}:measured_LRA=${v.input_lra}:measured_thresh=${v.input_thresh}:offset=${v.target_offset}:linear=true`,
  '-ar', '44100', '-c:a', 'pcm_s16le', 'audio/mix-preview.wav'], { encoding: 'utf8' });
if (apply.status !== 0) throw new Error('loudnorm apply failed');
console.log(JSON.stringify({ mixPeak: +peak.toFixed(3), preI: v.input_i, preTp: v.input_tp }));
