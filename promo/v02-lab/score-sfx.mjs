// score-sfx.mjs — v02 音效层（与音乐层分离，便于旁白 ducking）：切点 whoosh、砸章、打字、扫码、飞线、玩梗。
import { DUR, BPM, CUES } from './timeline.js';
import { CUTS } from './scene-motion.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  const bus = S.bus('sfx', { gain: 0.85, reverb: 0.16 });

  for (const c of CUTS) {
    bus.add(S.whoosh(0.55), c.t - 0.38, { gain: c.t === 112.5 ? 0.2 : 0.4 });
  }
  for (const c of CUES) {
    switch (c.sfx) {
      case 'pop':
        bus.add(S.pop('E6'), c.t, { gain: 0.4, pan: Math.sin(c.t * 3) * 0.3 });
        break;
      case 'stamp':
        bus.add(S.impact({ size: 0.2 }), c.t, { gain: 0.5 });
        bus.add(S.click({ tone: 0.7 }), c.t + 0.01, { gain: 0.22 });
        break;
      case 'glitch':
        bus.add(S.click({ tone: 1.6 }), c.t, { gain: 0.24 });
        bus.add(S.tick(), c.t + 0.07, { gain: 0.28 });
        break;
      case 'type':
        bus.add(S.click({ tone: 1.3 }), c.t, { gain: 0.2 });
        break;
      case 'tick':
        bus.add(S.tick(), c.t, { gain: 0.3, pan: Math.sin(c.t * 5) * 0.4 });
        break;
      case 'click':
        bus.add(S.click(), c.t, { gain: 0.32 });
        break;
      case 'whoosh':
        bus.add(S.whoosh(0.5), c.t - 0.3, { gain: 0.32 });
        break;
      case 'impact':
        bus.add(S.impact({ size: 0.5 }), c.t, { gain: 0.55 });
        break;
      case 'riser':
        bus.add(S.riser(0.9), c.t - 0.22, { gain: 0.38 });
        break;
      case 'swipe':
        bus.add(S.whoosh(0.5, { from: 800, to: 6000, peak: 0.5 }), c.t - 0.25, { gain: 0.32, pan: -0.2 });
        break;
      case 'blip':
        bus.add(S.pop('G6'), c.t, { gain: 0.3, pan: 0.25 });
        break;
      case 'shimmer':
        bus.add(S.shimmer(1.4), c.t, { gain: 0.32 });
        break;
      case 'count':
        bus.add(S.tick(), c.t, { gain: 0.28 });
        break;
      case 'bell':
        bus.add(S.bell('C6', 1.8), c.t, { gain: 0.26 });
        break;
      default:
        break;
    }
  }
}
