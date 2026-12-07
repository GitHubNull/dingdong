// score-sfx.mjs — v03 音效层：聊天收发 / 通知 / 打字 / 窗口 / 金笔划掉 / 扫码飞线 / 盖章铃音。
import { DUR, BPM, CUES, CHAT_EVENTS } from './timeline.js';
import { CUTS } from './scene-motion.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  const bus = S.bus('sfx', { gain: 0.85, reverb: 0.16 });

  for (const c of CUTS) bus.add(S.whoosh(0.5), c.t - 0.34, { gain: 0.32 });
  for (const e of CHAT_EVENTS) {
    if (e.sfx === 'msgIn') bus.add(S.pop('E6'), e.t, { gain: 0.34, pan: -0.2 });
    else if (e.sfx === 'msgOut') bus.add(S.pop('A6'), e.t, { gain: 0.28, pan: 0.25 });
    else if (e.sfx === 'notify') { bus.add(S.bell('E6', 1.2), e.t, { gain: 0.3 }); bus.add(S.tick(), e.t + 0.12, { gain: 0.2 }); }
  }
  for (const c of CUES) {
    switch (c.sfx) {
      case 'winOpen': bus.add(S.whoosh(0.3, { from: 500, to: 2400 }), c.t - 0.1, { gain: 0.3 }); bus.add(S.click(), c.t + 0.05, { gain: 0.2 }); break;
      case 'glitch': bus.add(S.click({ tone: 1.6 }), c.t, { gain: 0.22 }); bus.add(S.tick(), c.t + 0.07, { gain: 0.26 }); break;
      case 'impact': bus.add(S.impact({ size: 0.5 }), c.t, { gain: 0.5 }); break;
      case 'shimmer': bus.add(S.shimmer(1.4), c.t, { gain: 0.32 }); break;
      case 'tick': bus.add(S.tick(), c.t, { gain: 0.28, pan: Math.sin(c.t * 5) * 0.4 }); break;
      case 'pop': bus.add(S.pop('G6'), c.t, { gain: 0.3, pan: 0.2 }); break;
      case 'strike': bus.add(S.whoosh(0.22, { from: 1200, to: 3000, peak: 0.4 }), c.t - 0.04, { gain: 0.3 }); break;
      case 'swipe': bus.add(S.whoosh(0.45, { from: 800, to: 6000, peak: 0.5 }), c.t - 0.2, { gain: 0.32, pan: -0.2 }); break;
      case 'type': bus.add(S.click({ tone: 1.3 }), c.t, { gain: 0.2 }); break;
      case 'click': bus.add(S.click(), c.t, { gain: 0.3 }); break;
      case 'riser': bus.add(S.riser(0.9), c.t - 0.2, { gain: 0.36 }); break;
      case 'blip': bus.add(S.pop('G6'), c.t, { gain: 0.3, pan: 0.25 }); break;
      case 'stamp': bus.add(S.impact({ size: 0.22 }), c.t, { gain: 0.5 }); bus.add(S.click({ tone: 0.7 }), c.t + 0.01, { gain: 0.22 }); break;
      case 'sticky': bus.add(S.pop('D6'), c.t, { gain: 0.2, pan: -0.15 }); bus.add(S.tick(), c.t + 0.05, { gain: 0.18 }); break;
      case 'tab': bus.add(S.tick(), c.t, { gain: 0.2, pan: 0.3 }); bus.add(S.pop('B6'), c.t + 0.02, { gain: 0.1 }); break;
      case 'whoosh': bus.add(S.whoosh(0.5), c.t - 0.3, { gain: 0.3 }); break;
      case 'bell': bus.add(S.bell('C6', 1.8), c.t, { gain: 0.26 }); break;
      default: break;
    }
  }
}
