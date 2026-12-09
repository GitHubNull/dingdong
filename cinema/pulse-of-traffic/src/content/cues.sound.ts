import type {SoundCue} from '../film/types';

const cues: SoundCue[] = [
  {at: 0.9, kind: 'bell', note: 38, gain: 0.8},
  {at: 6, kind: 'impact', gain: 0.65},
  {at: 8, kind: 'whoosh', gain: 0.45},
  {at: 10, kind: 'scan', gain: 0.5},
  {at: 12, kind: 'tick', note: 74, pan: -0.4},
  {at: 13, kind: 'tick', note: 77, pan: 0},
  {at: 14, kind: 'tick', note: 81, pan: 0.4},
  {at: 17.5, kind: 'impact', gain: 0.85},
  {at: 20, kind: 'scan', gain: 0.55},
  {at: 22, kind: 'bell', note: 62, gain: 0.35, pan: -0.4},
  {at: 24, kind: 'bell', note: 69, gain: 0.35, pan: 0.4},
  {at: 26, kind: 'bell', note: 74, gain: 0.35},
  {at: 30, kind: 'impact', gain: 0.6},
  {at: 34, kind: 'bell', note: 50, gain: 0.4},
  {at: 38, kind: 'bell', note: 57, gain: 0.4},
  {at: 42, kind: 'bell', note: 65, gain: 0.45},
  {at: 46, kind: 'impact', gain: 0.55},
  {at: 48, kind: 'impact', gain: 0.9},
  {at: 62, kind: 'scan', gain: 0.45},
  {at: 64, kind: 'bell', note: 62, gain: 0.3},
  {at: 78, kind: 'archive', gain: 0.6},
  {at: 88, kind: 'archive', gain: 0.55},
  {at: 90, kind: 'bell', note: 57, gain: 0.35},
  {at: 93, kind: 'archive', gain: 0.65},
  {at: 96, kind: 'bell', note: 62, gain: 0.9},
  {at: 96.75, kind: 'bell', note: 69, gain: 0.75},
];

for (let at = 2; at < 94; at += 0.5) {
  if (at >= 8 && at < 17) continue;
  cues.push({at, kind: 'pulse', gain: at >= 48 && at < 64 ? 0.52 : 0.28});
}
for (let at = 49; at < 63; at += 0.5) cues.push({at, kind: 'queue', note: 62 + Math.round(at) % 5, pan: Math.sin(at) * 0.6});

export const SOUND_CUES = cues.sort((a, b) => a.at - b.at);
