// score.mjs — v02《叮咚实验室》音乐层：96 BPM × 48 小节。
// C 大调俏皮实验室气质：拨弦/marimba 8 分律动随回合加层；95–102.5s 剥离为心跳 sub；
// 每回合结论「叮—咚」动机逐层升调 C5-A4 → D5-B4 → E5-C5 → F5-D5 → G5-E5 → A5-F5 → 终局 C6-A5。
import { DUR, BPM } from './timeline.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  S.space({ room: 0.72, damp: 0.26 });

  const pad = S.bus('pad', { gain: 0.4, reverb: 0.4, highpass: 160 });
  const arp = S.bus('arp', { gain: 0.26, reverb: 0.26, highpass: 300, duck: 0.5 });
  const bassB = S.bus('bass', { gain: 0.3, lowpass: 190, duck: 0.6 });
  const bell = S.bus('bell', { gain: 0.5, reverb: 0.42, delay: 0.1, delayTime: 0.9375 });
  const perc = S.bus('perc', { gain: 0.34, duck: 0.5 });

  // 每 2 小节一个和声单元（48 小节 = 24 单元）
  const prog = [
    ['C3', 'maj7'], ['A2', 'min7'], ['F2', 'maj7'], ['G2', '7'],
    ['C3', 'maj7'], ['A2', 'min7'], ['F2', 'maj7'], ['G2', '7'],
    ['C3', 'maj7'], ['E2', 'min7'], ['F2', 'maj7'], ['G2', '7'],
    ['C3', 'maj7'], ['A2', 'min7'], ['D3', 'min7'], ['G2', '7'],
    ['C3', 'maj7'], ['A2', 'min7'], ['F2', 'maj7'], ['G2', '7'],
    ['F2', 'maj7'], ['G2', '7'], ['C3', 'maj9'], ['C3', 'maj9'],
  ];

  for (let u = 0; u < 24; u++) {
    const [root, q] = prog[u], t = S.bar(u * 2), last = u === 23, thin = u < 5;
    // 94.3–95.0 与 112.0–112.5 留「呼吸」（手机入场/落版前）：pad 与 sub 提前收，
    // 下一拍由 crash + sub 落点接住，形成 drop 前后的明暗对比。
    const breath = u === 18 ? 94.3 - S.bar(36) : u === 22 ? 112.0 - S.bar(44) : 0;
    const dur = last ? 7.2 : breath || S.bar(2) * 0.99;
    pad.add(S.pad(S.chord(root, q), dur, { cutoff: thin ? 850 : 1050 + u * 55, attack: thin ? 1.1 : 0.3, release: last ? 1.8 : breath ? 0.25 : 1.1 }), t, { gain: thin ? 0.7 : 1 });
    if (!thin && u !== 19) bassB.add(S.sub(S.midi(root) - 12, (breath || dur) * 0.96, { release: breath ? 0.2 : 0.6 }), u === 20 ? 102.5 : t, { gain: breath ? 0.55 : 0.85 });
  }

  // 拨弦/marimba：痛点段稀疏 → 立项入律动 → 回合 8 分跑动 → 95s 剥离 → 102.5s 回归
  const arpUnit = (u, density, gain) => {
    const t0 = S.bar(u * 2), notes = S.chord(prog[u][0], prog[u][1]).map(n => n + 12);
    for (let k = 0; k < density; k++) {
      const at = t0 + k * (S.beat(1) / 2);
      if (u === 19) continue;
      if (u === 20 && at < 102.5) continue;
      if (u === 18 && at >= 94.3) continue;
      if (u === 22 && at >= 112.0) continue;
      if (at >= 112.4) continue;
      arp.add(S.mallet(notes[k % notes.length], 1.0, { material: k % 8 === 0 ? 'vibes' : 'marimba', bright: 0.5 }), at,
        { gain: gain * (0.75 + 0.25 * (k % 4 === 0 ? 1 : 0)), pan: Math.sin(k * 0.9 + u) * 0.32 });
    }
  };
  for (let u = 0; u < 5; u++) arpUnit(u, 2, 0.5);          // 0–12.5 只留两下拨弦
  arpUnit(5, 8, 0.42); arpUnit(6, 8, 0.46);                // 12.5–17.5 立项
  for (let u = 7; u <= 18; u++) arpUnit(u, 16, 0.4 + (u - 7) * 0.012); // 17.5–95 逐回合加厚
  for (let u = 20; u <= 22; u++) arpUnit(u, 16, 0.44);     // 102.5–112.5 联动回归
  arpUnit(23, 4, 0.35);                                    // 落版稀疏

  // 打击：kick 四拍轻 → clap → tom 过门 → shaker 16 分 → 95s 心跳 → 102.5 回归
  for (let u = 7; u <= 18; u++) {
    const t0 = S.bar(u * 2);
    for (let b = 0; b < 8; b++) {
      const at = t0 + S.beat(b);
      if (at >= (u === 18 ? 94.3 : 95)) break;
      perc.add(S.kick({ decay: 0.3, click: 0.2 }), at, { gain: u < 9 ? 0.28 : 0.36 });
      if (u >= 9 && b % 2 === 1) perc.add(S.clap({ decay: 0.18 }), at, { gain: 0.3 });
    }
    if (u >= 11 && u <= 13) {
      perc.add(S.tom('G2', { decay: 0.22 }), t0 + S.beat(6.5), { gain: 0.3 });
      perc.add(S.tom('D2', { decay: 0.26 }), t0 + S.beat(7), { gain: 0.34 });
      perc.add(S.tom('A2', { decay: 0.2 }), t0 + S.beat(7.5), { gain: 0.26 });
    }
    if (u >= 16) for (let k = 0; k < 16; k++) {
      const at = t0 + k * (S.beat(1) / 2);
      if (at >= (u === 18 ? 94.3 : 95)) continue;
      perc.add(S.shaker({ decay: 0.05 }), at, { gain: k % 2 ? 0.09 : 0.14, pan: 0.35 });
    }
  }
  // 95–102.5：心跳 sub（每拍一下，极轻 kick 打出脉搏）
  for (let b = 0; b < 12; b++) {
    const at = 95 + b * S.beat(1);
    if (at >= 102.4) break;
    bassB.add(S.sub('C2', 0.11, { harm: 0.1 }), at, { gain: 0.55 });
    if (b % 2 === 0) perc.add(S.kick({ decay: 0.22, click: 0.05 }), at, { gain: 0.26 });
  }
  // 呼吸后的落点：95 手机入场与 112.5 落版各落一记 crash + sub（入场再补一记 impact 增重）
  perc.add(S.crash({ dur: 2.2 }), 95, { gain: 0.34 });
  perc.add(S.impact({ size: 0.42 }), 95, { gain: 0.45 });
  bassB.add(S.sub('C2', 1.1, { release: 0.5 }), 95, { gain: 0.75 });
  // 102.5 起回归律动 + crash
  perc.add(S.crash({ dur: 2.2 }), 102.5, { gain: 0.3 });
  for (let u = 20; u <= 22; u++) {
    const t0 = u === 20 ? 102.5 : S.bar(u * 2);
    for (let b = 0; b < 8; b++) {
      const at = t0 + S.beat(b);
      if (at >= (u === 22 ? 112.0 : 112.4)) break;
      perc.add(S.kick({ decay: 0.3, click: 0.2 }), at, { gain: 0.34 });
      if (b % 2 === 1) perc.add(S.clap({ decay: 0.18 }), at, { gain: 0.3 });
    }
  }
  perc.add(S.crash({ dur: 2.8 }), 112.5, { gain: 0.26 });
  bassB.add(S.sub('F2', 1.4, { release: 0.6 }), 112.5, { gain: 0.5 });

  // 「叮—咚」结论动机：逐回合升调；落版 C6-G5
  const motif = (t, a, b, g = 1) => {
    bell.add(S.bell(a, 2.2), t, { gain: 0.75 * g });
    bell.add(S.bell(b, 1.8), t + S.beat(1) * 0.9, { gain: 0.58 * g });
  };
  motif(0.6, 'C5', 'A4', 0.5);
  const pass = [
    [29.0, 'C5', 'A4'], [41.2, 'D5', 'B4'], [52.7, 'E5', 'C5'], [67.7, 'F5', 'D5'],
    [81.2, 'G5', 'E5'], [92.7, 'A5', 'F5'], [102.6, 'C6', 'A5'],
  ];
  for (const [t, a, b] of pass) motif(t, a, b);
  motif(112.6, 'C6', 'G5', 0.8);
}
