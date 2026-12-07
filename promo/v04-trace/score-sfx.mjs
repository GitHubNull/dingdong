// score-sfx.mjs — v04 音效层：来电/接通/挂断、聊天收发、拦截、并发、日志、领券、落版。
import { DUR, BPM, CUES, CHAT_EVENTS } from './timeline.js';
import { CUTS } from './scene-motion.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  const bus = S.bus('sfx', { gain: 0.85, reverb: 0.16 });

  for (const c of CUTS) bus.add(S.whoosh(0.5), c.t - 0.34, { gain: 0.28 });
  for (const e of CHAT_EVENTS) {
    if (e.sfx === 'msgIn') bus.add(S.pop('E6'), e.t, { gain: 0.3, pan: -0.2 });
    else if (e.sfx === 'msgOut') bus.add(S.pop('A6'), e.t, { gain: 0.26, pan: 0.25 });
  }
  for (const c of CUES) {
    switch (c.sfx) {
      case 'ring':
        for (let i = 0; i < 6; i++) bus.add(S.bell('E6', 0.9), c.t + i * 1.9, { gain: 0.26 });
        break;
      case 'connect': bus.add(S.bell('A5', 1.1), c.t, { gain: 0.3 }); bus.add(S.pop('E6'), c.t + 0.14, { gain: 0.2 }); break;
      case 'hangup': bus.add(S.pop('E4'), c.t, { gain: 0.3 }); bus.add(S.click({ tone: 0.8 }), c.t + 0.06, { gain: 0.2 }); break;
      case 'winOpen': bus.add(S.whoosh(0.3, { from: 500, to: 2400 }), c.t - 0.1, { gain: 0.28 }); bus.add(S.click(), c.t + 0.05, { gain: 0.18 }); break;
      case 'impact': bus.add(S.impact({ size: 0.5 }), c.t, { gain: 0.45 }); break;
      case 'shimmer': bus.add(S.shimmer(1.4), c.t, { gain: 0.3 }); break;
      case 'tick': bus.add(S.tick(), c.t, { gain: 0.26, pan: Math.sin(c.t * 5) * 0.4 }); break;
      case 'pop': bus.add(S.pop('G6'), c.t, { gain: 0.28, pan: 0.2 }); break;
      case 'swipe': bus.add(S.whoosh(0.45, { from: 800, to: 6000, peak: 0.5 }), c.t - 0.2, { gain: 0.3, pan: -0.2 }); break;
      case 'type': bus.add(S.click({ tone: 1.3 }), c.t, { gain: 0.18 }); break;
      case 'click': bus.add(S.click(), c.t, { gain: 0.28 }); break;
      case 'riser': bus.add(S.riser(0.9), c.t - 0.2, { gain: 0.34 }); break;
      case 'bell': bus.add(S.bell('C6', 1.8), c.t, { gain: 0.24 }); break;
      case 'whoosh': bus.add(S.whoosh(0.5), c.t - 0.3, { gain: 0.26 }); break;
      default: break;
    }
  }
}
