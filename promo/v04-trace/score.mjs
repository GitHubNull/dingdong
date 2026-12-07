// score.mjs — v04《留痕》音乐层：96 BPM × 228 小节 = 570s。
// 一间屋子的夜：薄冷开 → 正常律动 → 异常不安 → 误判抽层 → 反转心跳 → 并发推进 → 天亮收束。
import { DUR, BPM } from './timeline.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  S.space({ room: 0.72, damp: 0.28 });

  const pad = S.bus('pad', { gain: 0.34, reverb: 0.4, highpass: 150 });
  const arp = S.bus('arp', { gain: 0.24, reverb: 0.26, highpass: 300, duck: 0.45 });
  const bassB = S.bus('bass', { gain: 0.27, lowpass: 190, duck: 0.55 });
  const bell = S.bus('bell', { gain: 0.5, reverb: 0.42, delay: 0.1, delayTime: 0.9375 });
  const perc = S.bus('perc', { gain: 0.3, duck: 0.45 });

  const prog = [['C3', 'maj7'], ['A2', 'min7'], ['F2', 'maj7'], ['G2', '7']];
  const units = 114;
  for (let u = 0; u < units; u++) {
    const [root, q] = prog[u % 4], t = S.bar(u * 2);
    const thin = t < 25 || (t >= 505 && t < 550);
    pad.add(S.pad(S.chord(root, q), S.bar(2) * 0.99, { cutoff: thin ? 820 : 1000 + (u % 8) * 70, attack: thin ? 1.0 : 0.35 }), t, { gain: thin ? 0.7 : 1 });
    if (t >= 36 && t < 505) bassB.add(S.sub(S.midi(root) - 12, S.bar(2) * 0.94, { release: 0.7 }), t, { gain: 0.8 });
  }

  const density = t => {
    if (t < 25) return 1;
    if (t < 77.5) return 4;
    if (t < 122.5) return 6;
    if (t < 167.5) return 3;
    if (t < 232.5) return 6;
    if (t < 252.5) return 1;
    if (t < 342.5) return 4;
    if (t < 397.5) return 8;
    if (t < 447.5) return 3;
    if (t < 505) return 2;
    if (t < 550) return 1;
    return 2;
  };
  for (let u = 0; u < units; u++) {
    const t0 = S.bar(u * 2), den = density(t0);
    const notes = S.chord(prog[u % 4][0], prog[u % 4][1]).map(n => n + 12);
    for (let k = 0; k < den; k++) {
      const at = t0 + k * (S.beat(1) / 2);
      arp.add(S.mallet(notes[k % notes.length], 1.0, { material: k % 8 === 0 ? 'vibes' : 'marimba', bright: 0.5 }), at,
        { gain: (t0 < 25 ? 0.36 : 0.34) * (k % 4 === 0 ? 1 : 0.8), pan: Math.sin(k * 0.8 + u) * 0.3 });
    }
  }

  for (let u = 0; u < units; u++) {
    const t0 = S.bar(u * 2);
    if (t0 < 40 || t0 >= 505) continue;
    if (t0 >= 232.5 && t0 < 252.5) continue;
    if (t0 >= 447.5 && t0 < 480) continue;
    const soft = t0 < 77.5;
    for (let b = 0; b < 8; b++) {
      const at = t0 + S.beat(b);
      if (t0 >= 480 && b % 2) continue;
      perc.add(S.kick({ decay: 0.28, click: 0.15 }), at, { gain: soft ? 0.18 : 0.28 });
      if (t0 >= 167.5 && b % 2 === 1) perc.add(S.clap({ decay: 0.16 }), at, { gain: 0.22 });
    }
    if (t0 >= 342.5 && t0 < 397.5) for (let k = 0; k < 16; k++) {
      perc.add(S.shaker({ decay: 0.05 }), t0 + k * (S.beat(1) / 2), { gain: k % 2 ? 0.06 : 0.1, pan: 0.35 });
    }
  }
  for (let b = 0; b < 20; b++) { // 反转段心跳
    const at = 200 + b * S.beat(1);
    if (at >= 232.5) break;
    bassB.add(S.sub('C2', 0.1, { harm: 0.08 }), at, { gain: 0.38 });
  }
  perc.add(S.riser(1.6), 380.0, { gain: 0.3 });
  perc.add(S.crash({ dur: 2.6 }), 397.5, { gain: 0.22 });
  perc.add(S.crash({ dur: 2.6 }), 549.6, { gain: 0.3 });

  const motif = (t, a, b, g = 1) => {
    bell.add(S.bell(a, 2.0), t, { gain: 0.7 * g });
    bell.add(S.bell(b, 1.6), t + S.beat(1) * 0.9, { gain: 0.52 * g });
  };
  motif(0.8, 'C5', 'A4', 0.4);
  motif(25.2, 'D5', 'B4', 0.5);
  motif(90.0, 'E5', 'C5', 0.45);
  motif(200.0, 'F5', 'D5', 0.5);
  motif(350.0, 'G5', 'E5', 0.5);
  motif(450.0, 'A5', 'F5', 0.55);
  motif(550.6, 'C6', 'G5', 0.85);
  bell.add(S.bell('C6', 1.6), 559.0, { gain: 0.5 });
}
