// score.mjs — v03《交付倒计时》音乐层：96 BPM × 144 小节 = 360s。
// 一间屋子的音乐：薄开场 → 随幕加层（白天轻 / 傍晚稳 / 深夜心跳 / 黎明铺底）→ Finale tutti。
// 「叮—咚」模块动机八连升 C5-A4 → … → C6-A5；落版 C6-G5。
import { DUR, BPM, MODULE_AT } from './timeline.js';
export { DUR };

const PASS_TIMES = [49.6, 84.6, 119.6, 159.6, 199.8, 233.6, 273.6, 316.6];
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
  const units = 72; // 每 2 小节一个和声单元
  for (let u = 0; u < units; u++) {
    const [root, q] = prog[u % 4], t = S.bar(u * 2);
    const thin = t < 25 || (t >= 285 && t < 300);
    pad.add(S.pad(S.chord(root, q), S.bar(2) * 0.99, { cutoff: thin ? 800 : 1000 + (u % 8) * 70, attack: thin ? 1.0 : 0.35 }), t, { gain: thin ? 0.7 : 1 });
    if (t >= 55 && t < 330) bassB.add(S.sub(S.midi(root) - 12, S.bar(2) * 0.94, { release: 0.7 }), t, { gain: 0.8 });
  }

  // 拨弦：开场三下 → 25s 起 8 分律动 → 285–330 拨一半 → 330 后稀疏
  const pluckUnit = (u, density, gain) => {
    const t0 = S.bar(u * 2), notes = S.chord(prog[u % 4][0], prog[u % 4][1]).map(n => n + 12);
    for (let k = 0; k < density; k++) {
      const at = t0 + k * (S.beat(1) / 2);
      arp.add(S.mallet(notes[k % notes.length], 1.0, { material: k % 8 === 0 ? 'vibes' : 'marimba', bright: 0.5 }), at,
        { gain: gain * (k % 4 === 0 ? 1 : 0.8), pan: Math.sin(k * 0.8 + u) * 0.3 });
    }
  };
  for (let u = 0; u < 10; u++) pluckUnit(u, 1, 0.4);          // 0–25 稀疏
  for (let u = 10; u < 52; u++) pluckUnit(u, 8, 0.34 + (u % 4) * 0.02); // 25–130
  for (let u = 52; u < 66; u++) pluckUnit(u, 16, 0.4);        // 130–165 加密
  for (let u = 66; u < 100; u++) pluckUnit(u, 8, 0.36);       // 165–250
  for (let u = 100; u < 114; u++) pluckUnit(u, 4, 0.34);      // 250–285
  for (let u = 114; u < 132; u++) pluckUnit(u, 2, 0.36);      // 285–330 黎明铺底
  for (let u = 132; u < 144; u++) pluckUnit(u, 4, 0.34);      // Finale

  // 打击：25s 起轻 kick；95s 起 clap；130–170 加 tom；210–250 16 分 shaker；285–300 心跳
  for (let u = 10; u < 132; u++) {
    const t0 = S.bar(u * 2);
    const quiet = (t0 >= 285 && t0 < 330);
    for (let b = 0; b < 8; b++) {
      const at = t0 + S.beat(b);
      if (quiet && b % 2 === 1) continue;
      perc.add(S.kick({ decay: 0.28, click: 0.15 }), at, { gain: quiet ? 0.18 : t0 < 60 ? 0.2 : 0.3 });
      if (t0 >= 95 && t0 < 330 && b % 2 === 1) perc.add(S.clap({ decay: 0.16 }), at, { gain: quiet ? 0.16 : 0.26 });
    }
    if (t0 >= 130 && t0 < 170 && u % 2 === 1) {
      perc.add(S.tom('G2', { decay: 0.2 }), t0 + S.beat(7), { gain: 0.26 });
      perc.add(S.tom('D2', { decay: 0.24 }), t0 + S.beat(7.5), { gain: 0.3 });
    }
    if (t0 >= 210 && t0 < 250) for (let k = 0; k < 16; k++) {
      perc.add(S.shaker({ decay: 0.05 }), t0 + k * (S.beat(1) / 2), { gain: k % 2 ? 0.07 : 0.12, pan: 0.35 });
    }
  }
  for (let b = 0; b < 24; b++) { // 285–300 心跳
    const at = 285 + b * S.beat(1);
    if (at >= 300) break;
    bassB.add(S.sub('C2', 0.1, { harm: 0.08 }), at, { gain: 0.4 });
  }
  perc.add(S.riser(1.6), 231.0, { gain: 0.3 });
  perc.add(S.crash({ dur: 2.4 }), 337.0, { gain: 0.26 });
  perc.add(S.crash({ dur: 2.8 }), 344.0, { gain: 0.3 });

  // 模块铃（八连升）与落版
  const motif = (t, a, b, g = 1) => {
    bell.add(S.bell(a, 2.0), t, { gain: 0.7 * g });
    bell.add(S.bell(b, 1.6), t + S.beat(1) * 0.9, { gain: 0.52 * g });
  };
  PASS_TIMES.forEach((t, i) => motif(t, PASS_NOTES[i][0], PASS_NOTES[i][1]));
  motif(0.6, 'C5', 'A4', 0.45);
  motif(344.2, 'C6', 'G5', 0.85);
  bell.add(S.bell('C6', 1.6), 357.0, { gain: 0.5 });
  void MODULE_AT;
}
