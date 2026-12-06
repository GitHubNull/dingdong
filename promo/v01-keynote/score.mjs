// score.mjs — 45s 玻璃质感氛围乐：F 大调/Lydian 色彩、half-time、无四踩；
// 「叮—咚」F6→D6 动机贯穿；39.375–40.0 静白，40.0 玻璃落版。第 1 档内置合成器（零依赖）。
import { DUR, BPM, CUES } from './timeline.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  S.space({ room: 0.86, damp: 0.22 });

  const pad = S.bus('pad', { gain: 0.5, reverb: 0.4, highpass: 170 });
  const bass = S.bus('bass', { gain: 0.24, lowpass: 160 });
  const bell = S.bus('bell', { gain: 0.55, reverb: 0.45, delay: 0.12, delayTime: 0.9375 });
  const arp = S.bus('arp', { gain: 0.26, reverb: 0.3, highpass: 320 });
  const perc = S.bus('perc', { gain: 0.3 });
  const sfx = S.bus('sfx', { gain: 0.7, reverb: 0.22 });

  const prog = [
    ['F3', 'maj9'], ['D3', 'm9'], ['Bb2', 'maj7#11'], ['C3', 'sus4'],
    ['F3', 'maj9'], ['Bb2', 'maj7'], ['D3', 'm9'], ['C3', 'sus4'], ['F3', 'maj9'],
  ];

  // 铺底：每 2 小节一个和声单元；第 8 单元止于 39.375（静白），40.0 换终结和声
  for (let u = 0; u < prog.length; u++) {
    const [root, q] = prog[u];
    if (u < 8) {
      const dur = u === 7 ? 39.375 - 35 : S.bar(2) * 0.99;
      pad.add(S.pad(S.chord(root, q), dur, { cutoff: 900 + u * 120, attack: u === 0 ? 1.2 : 0.35, release: u === 7 ? 0.6 : 1.4 }), S.bar(u * 2));
      if (u >= 1) bass.add(S.sub(S.midi(root) - 12, u === 7 ? 4.3 : S.bar(2) * 0.96, { release: u === 7 ? 0.7 : 0.9 }), S.bar(u * 2), { gain: 0.8 });
    } else {
      pad.add(S.pad(S.chord(root, q), 5, { cutoff: 1500, attack: 0.6, release: 2.5 }), 40);
      bass.add(S.sub(S.midi(root) - 12, 4.6, { release: 1.4 }), 40, { gain: 0.9 });
    }
  }

  // 颤音琴 8 分琶音（单元 1–6；39.375 后停）
  for (let u = 1; u <= 6; u++) {
    const t = S.bar(u * 2), notes = S.chord(prog[u][0], prog[u][1]).map(n => n + 12);
    for (let k = 0; k < 16; k++) {
      const at = t + k * (S.beat(1) / 2);
      if (at >= 39.375) break;
      arp.add(S.mallet(notes[k % notes.length], 0.9, { material: 'vibes', bright: 0.55 }), at,
        { gain: 0.42 + (k % 4 === 0 ? 0.16 : 0), pan: Math.sin(k * 0.8) * 0.35 });
    }
  }

  // 极轻 kick（1、3 拍）与 8 分 shaker（单元 2–6）
  for (let u = 2; u <= 6; u++) {
    const t = S.bar(u * 2);
    for (const bt of [0, 2]) {
      if (t + S.beat(bt) < 39.375) perc.add(S.kick({ decay: 0.3, click: 0.2 }), t + S.beat(bt), { gain: 0.4 });
    }
    if (u >= 3) for (let k = 0; k < 16; k++) {
      const at = t + k * (S.beat(1) / 2);
      if (at >= 39.375) continue;
      perc.add(S.shaker({ decay: 0.05 }), at, { gain: k % 2 ? 0.1 : 0.16, pan: 0.35 });
    }
  }

  // 动机「叮—咚」
  const motif = (t, a, b) => {
    bell.add(S.bell(a, 2.2), t, { gain: 0.85 });
    bell.add(S.bell(b, 1.8), t + S.beat(1), { gain: 0.7 });
  };
  motif(0, 'F6', 'D6');
  motif(5.0, 'A5', 'F5');
  motif(20.0, 'C6', 'A5');
  motif(35.0, 'F6', 'D6');
  motif(40.0, 'F6', 'D6');

  // 切点音效（whoosh 峰值对准切点；5/10/22.5/27.5/35 用轻量 whoosh 补位）
  for (const t of [5, 10, 22.5, 27.5, 35]) sfx.add(S.whoosh(0.5), t - 0.5 * 0.7, { gain: 0.3 });
  // crash-zoom punch：两记软冲击（10.0 / 22.5）
  for (const t of [10.0, 22.5]) sfx.add(S.impact({ size: 0.32 }), t, { gain: 0.3 });
  for (const c of CUES) {
    if (c.sfx === 'tick') sfx.add(S.tick(), c.t, { gain: 0.3, pan: Math.sin(c.t * 5) * 0.4 });
    else if (c.sfx === 'click') sfx.add(S.click(), c.t, { gain: 0.32 });
    else if (c.sfx === 'shimmer') sfx.add(S.shimmer(1.6), c.t, { gain: 0.4 });
    else if (c.sfx === 'whoosh') sfx.add(S.whoosh(0.55), c.t - 0.55 * 0.7, { gain: 0.5 });
    else if (c.sfx === 'impact') {
      const big = c.t >= 40;
      sfx.add(S.impact({ size: big ? 0.45 : 0.6 }), c.t, { gain: 0.55 });
      if (big) { sfx.add(S.sub('F2', 1.2), c.t, { gain: 0.5 }); bell.add(S.bell('F4', 3.2), c.t, { gain: 0.5 }); }
    }
  }

  // 结尾单音与极低环境底噪
  bell.add(S.bell('F6', 1.3), 43.75, { gain: 0.55 });
  sfx.add(S.ambience(45, { kind: 'room', amount: 0.02 }), 0, { gain: 0.3 });
}
