// timeline.js — 全片唯一时间源：画面（index.html）与配乐（score.mjs）都从这里读数。
// 96 BPM × 18 小节（4/4）= 45.000s；所有切点落在小节线。
export const BPM = 96;
export const BEAT = 60 / BPM; // 0.625s
export const BAR = BEAT * 4;  // 2.5s
/** beat number → seconds (fractions allowed) */
export const b = n => n * BEAT;
export const revealOn = (hit, dur, reveal = 0) => hit - reveal * dur;

export const DUR = b(72); // 45.000s

export const SHOTS = [
  { id: 'history',    t0: b(0),  t1: b(8)  },  //  0.0– 5.0  抓包
  { id: 'detail',     t0: b(8),  t1: b(16) },  //  5.0–10.0  报文详情（同一张图连续推入）
  { id: 'intercept',  t0: b(16), t1: b(24) },  // 10.0–15.0  拦截
  { id: 'repeater',   t0: b(24), t1: b(32) },  // 15.0–20.0  重放
  { id: 'hammer',     t0: b(32), t1: b(36) },  // 20.0–22.5  并发抽象
  { id: 'intruder',   t0: b(36), t1: b(44) },  // 22.5–27.5  攻击
  { id: 'filter',     t0: b(44), t1: b(52) },  // 27.5–32.5  高级过滤
  { id: 'toolkit',    t0: b(52), t1: b(56) },  // 32.5–35.0  工具箱快镜
  { id: 'quickstart', t0: b(56), t1: b(64) },  // 35.0–40.0  快速开始
  { id: 'endcard',    t0: b(64), t1: b(72) },  // 40.0–45.0  品牌落版
];

// 画面事件 → 声音 + 高亮环。ring 字段由 scene.js 读取，sfx 由 score.mjs 读取。
export const CUES = [
  { t: b(0),  sfx: 'bell' },
  { t: b(1),  sfx: 'bell' },
  { t: 1.25,  sfx: 'shimmer', ring: 'row1' },
  { t: b(8),  sfx: 'shimmer' },
  { t: 6.25,  sfx: 'tick', ring: 'json' },
  { t: 11.25, sfx: 'click', ring: 'editline' },
  { t: 13.75, sfx: 'tick', ring: 'forward' },
  { t: b(24), sfx: 'whoosh' },
  { t: 16.875, sfx: 'tick', ring: 'send' },
  { t: b(32), sfx: 'impact' },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ t: 20 + i * 0.1875, sfx: 'tick' })),
  { t: 23.75, sfx: 'tick', ring: 'url' },
  { t: 24.4,  sfx: 'tick', ring: 'param' },
  { t: 26.25, sfx: 'tick' },
  { t: 28.75, sfx: 'tick', ring: 'expr' },
  { t: 30.0,  sfx: 'tick', ring: 'apply' },
  { t: b(52), sfx: 'whoosh' },
  { t: 33.1,  sfx: 'shimmer' },
  { t: b(56), sfx: 'tick' },
  { t: b(64), sfx: 'impact' },
  { t: 42.5,  sfx: 'shimmer' },
  { t: 43.75, sfx: 'bell' },
];

// 本片承诺「无静止切」：相机永不停，故没有刻意的静止段。
export const HOLDS = [];
// 40.0 落版前的呼吸（39.4–40.0 静白），audio check 会量 drop 前凹陷与落版抬升。
export const DROPS = [b(64)];
