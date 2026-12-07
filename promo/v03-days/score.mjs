// score.mjs — v03《交付倒计时》音乐层：96 BPM × 192 小节 = 480s。
// 一间屋子的音乐：薄开场 → 随幕加层（白天轻 / 傍晚稳 / 深夜心跳 / 黎明铺底）→ Finale tutti。
// 「叮—咚」模块动机八连升 C5-A4 → … → C6-A5，与便签打勾同步；落版 C6-G5。
import { DUR, BPM, STICKY } from './timeline.js';
export { DUR };

const PASS_TIMES = STICKY.map(it => it.at + 0.4);
const PASS_NOTES = [['C5', 'A4'], ['D5', 'B4'], ['E5', 'C5'], ['F5', 'D5'], ['G5', 'E5'], ['A5', 'F5'], ['B5', 'G5'], ['C6', 'A5']];

export default function score(S) {
  S.tempo(BPM);
  S.space({ room: 0.7, damp: 0.28 });

  const pad = S.bus('pad', { gain: 0.34, reverb: 0.38, highpass: 150 });
  const arp = S.bus('arp', { gain: 0.24, reverb: 0.24, highpass: 300, duck: 0.45 });
  const bassB = S.bus('bass', { gain: 0.27, lowpass: 190, duck: 0.55 });
  const bell = S.bus('bell', { gain: 0.5, reverb: 0.42, delay: 0.1, delayTime: 0.9375 });
  const perc = S.bus('perc', { gain: 0.3, duck: 0.45 });

  const prog = [['C3', 'maj7'], ['A2', 'min7'], ['F2', 'maj7'], ['G2', '7']];
  const units = 96; // 每 2 小节一个和声单元
  for (let u = 0; u < units; u++) {
    const [root, q] = prog[u % 4], t = S.bar(u * 2);
    const thin = t < 40 || (t >= 108 && t < 126) || t >= 466;
    pad.add(S.pad(S.chord(root, q), S.bar(2) * 0.99, { cutoff: thin ? 820 : 1000 + (u % 8) * 70, attack: thin ? 1.0 : 0.35 }), t, { gain: thin ? 0.7 : 1 });
    if (t >= 40 && t < 455) bassB.add(S.sub(S.midi(root) - 12, S.bar(2) * 0.94, { release: 0.7 }), t, { gain: 0.8 });
  }

  // 拨弦：密度按幕推进；108–126 等待段抽掉一半，466 后收尾
  const densityAt = t => {
    if (t < 40) return 1;
    if (t < 90) return 8;
    if (t < 108) return 4;
    if (t < 126) return 1;
    if (t < 140) return 4;
    if (t < 195) return 8;
    if (t < 250) return 10;
    if (t < 305) return 4;
    if (t < 355) return 8;
    if (t < 400) return 8;
    if (t < 455) return 8;
    if (t < 466) return 4;
    return 2;
  };
  for (let u = 0; u < units; u++) {
    const t0 = S.bar(u * 2), density = densityAt(t0);
    const notes = S.chord(prog[u % 4][0], prog[u % 4][1]).map(n => n + 12);
    for (let k = 0; k < density; k++) {
      const at = t0 + k * (S.beat(1) / 2);
      arp.add(S.mallet(notes[k % notes.length], 1.0, { material: k % 8 === 0 ? 'vibes' : 'marimba', bright: 0.5 }), at,
        { gain: (t0 < 40 ? 0.4 : 0.36) * (k % 4 === 0 ? 1 : 0.8), pan: Math.sin(k * 0.8 + u) * 0.3 });
    }
  }

  // 打击：40 起轻 kick；108–126 等待段静音；140 起 clap；195–250 16 分 shaker；250–272 心跳
  for (let u = 0; u < units; u++) {
    const t0 = S.bar(u * 2);
    if (t0 < 40 || t0 >= 455) continue;
    if (t0 >= 108 && t0 < 126) continue;
    const soft = t0 < 90 || (t0 >= 466);
    for (let b = 0; b < 8; b++) {
      const at = t0 + S.beat(b);
      perc.add(S.kick({ decay: 0.28, click: 0.15 }), at, { gain: soft ? 0.18 : 0.3 });
      if (t0 >= 140 && b % 2 === 1) perc.add(S.clap({ decay: 0.16 }), at, { gain: 0.25 });
    }
    if (t0 >= 195 && t0 < 250) for (let k = 0; k < 16; k++) {
      perc.add(S.shaker({ decay: 0.05 }), t0 + k * (S.beat(1) / 2), { gain: k % 2 ? 0.07 : 0.12, pan: 0.35 });
    }
    if (t0 >= 305 && t0 < 326 && u % 2 === 1) {
      perc.add(S.tom('G2', { decay: 0.2 }), t0 + S.beat(7), { gain: 0.24 });
      perc.add(S.tom('D2', { decay: 0.24 }), t0 + S.beat(7.5), { gain: 0.28 });
    }
  }
  for (let b = 0; b < 22; b++) { // 250–272 心跳
    const at = 250 + b * S.beat(1);
    if (at >= 272) break;
    bassB.add(S.sub('C2', 0.1, { harm: 0.08 }), at, { gain: 0.4 });
  }
  perc.add(S.riser(1.6), 326.0, { gain: 0.3 });
  perc.add(S.crash({ dur: 2.4 }), 455.6, { gain: 0.24 });
  perc.add(S.crash({ dur: 2.8 }), 473.4, { gain: 0.3 });

  // 模块铃（八连升）与落版
  const motif = (t, a, b, g = 1) => {
    bell.add(S.bell(a, 2.0), t, { gain: 0.7 * g });
    bell.add(S.bell(b, 1.6), t + S.beat(1) * 0.9, { gain: 0.52 * g });
  };
  PASS_TIMES.forEach((t, i) => motif(t, PASS_NOTES[i][0], PASS_NOTES[i][1]));
  motif(0.6, 'C5', 'A4', 0.45);
  motif(474.6, 'C6', 'G5', 0.85);
  bell.add(S.bell('C6', 1.6), 477.0, { gain: 0.5 });
}
