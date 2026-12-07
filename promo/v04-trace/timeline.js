// timeline.js — v04《留痕》唯一时间源：画面 / 配乐 / 旁白排槽共用。
// 96 BPM × 228 小节（4/4）= 570.000s（9:30）；11 个分章构建单元。
export const BPM = 96;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const b = n => n * BEAT;

export const DUR = b(912); // 570.000s

export const SHOTS = [
  { id: 'cold',      t0: 0,     t1: 25    }, // 21:38 旧工具 / 来电
  { id: 'baseline',  t0: 25,    t1: 77.5  }, // 21:40 正常排查
  { id: 'anomaly',   t0: 77.5,  t1: 122.5 }, // 22:10 券被刷
  { id: 'redherring',t0: 122.5, t1: 167.5 }, // 22:40 先怀疑测试号
  { id: 'reversal',  t0: 167.5, t1: 232.5 }, // 23:10 预热页源码
  { id: 'confession',t0: 232.5, t1: 297.5 }, // 00:20 林工承认
  { id: 'phone',     t0: 297.5, t1: 342.5 }, // 01:10 手机复现
  { id: 'proof',     t0: 342.5, t1: 397.5 }, // 02:30 并发与修复
  { id: 'report',    t0: 397.5, t1: 447.5 }, // 04:40 证据与天光
  { id: 'reconcile', t0: 447.5, t1: 505   }, // 05:20 和解
  { id: 'close',     t0: 505,   t1: 570   }, // 05:40 收束 / 落版
];

export const CLOCKS = {
  cold:       { clock: '21:38', left: '12:22', tone: 'night' },
  baseline:   { clock: '21:40', left: '12:20', tone: 'night' },
  anomaly:    { clock: '22:10', left: '11:50', tone: 'night' },
  redherring: { clock: '22:40', left: '11:20', tone: 'night' },
  reversal:   { clock: '23:10', left: '10:50', tone: 'night' },
  confession: { clock: '00:20', left: '09:40', tone: 'night' },
  phone:      { clock: '01:10', left: '08:50', tone: 'night' },
  proof:      { clock: '02:30', left: '07:30', tone: 'night' },
  report:     { clock: '04:40', left: '05:20', tone: 'dawn' },
  reconcile:  { clock: '05:20', left: '04:40', tone: 'dawn' },
  close:      { clock: '05:40', left: '04:20', tone: 'morning' },
};

export const MODULES = [
  { id: 'history', n: 1, name: 'HTTP 历史', icon: 'history' },
  { id: 'intercept', n: 2, name: '拦截', icon: 'pause' },
  { id: 'repeater', n: 3, name: '重放 / 报文比较', icon: 'loop' },
  { id: 'attack', n: 4, name: '攻击', icon: 'section' },
  { id: 'authz', n: 5, name: '权限测试', icon: 'shield' },
  { id: 'hammer', n: 6, name: '并发测试', icon: 'bars' },
  { id: 'plugin', n: 7, name: 'WebSocket / Mock / 会话', icon: 'arrows' },
  { id: 'phone', n: 8, name: '移动端联动', icon: 'phone' },
];

export const STICKY = []; // v04 不使用便签（保留 screenworld 兼容）

// 真实并发结果（来自 /tmp/v04-stage/burst/*.json，拍摄时实测）
export const EVIDENCE = {
  burst: 12,
  applied: 12,
  safeOk: 1,
  safeRej: 11,
  code: 'RACE2026',
};

// 视频通话（抽象头像 + 声波 + 字幕）；who: lin / zhou
export const CALL_LINES = [
  { at: 27.0,  dur: 2.6, who: 'lin',  text: '明天十点开门。' },
  { at: 30.6,  dur: 3.2, who: 'lin',  text: '帮我最后扫一眼领券。' },
  { at: 34.8,  dur: 1.6, who: 'zhou', text: '行。' },
  { at: 44.0,  dur: 2.8, who: 'lin',  text: '先按正常流程走一遍。' },
  { at: 79.5,  dur: 2.8, who: 'lin',  text: '市场说券被刷了。' },
  { at: 83.4,  dur: 1.8, who: 'zhou', text: '我在看。' },
  { at: 125.0, dur: 2.2, who: 'lin',  text: '是不是黑产？' },
  { at: 128.4, dur: 1.4, who: 'zhou', text: '像。' },
  { at: 171.0, dur: 2.8, who: 'zhou', text: '这个测试号是谁的？' },
  { at: 175.0, dur: 1.8, who: 'lin',  text: '市场的。' },
  { at: 199.0, dur: 2.6, who: 'zhou', text: '这个页是谁做的？' },
  { at: 203.0, dur: 3.4, who: 'lin',  text: '……市场找的外包。' },
  { at: 207.6, dur: 2.8, who: 'zhou', text: '券码就写在里面。' },
  { at: 211.6, dur: 2.4, who: 'lin',  text: '我以为撤了。' },
  { at: 233.8, dur: 2.6, who: 'zhou', text: '页面还在发券。' },
  { at: 237.5, dur: 3.2, who: 'lin',  text: '我马上让市场下线。' },
  { at: 241.5, dur: 3.4, who: 'zhou', text: '先别动，我要留证据。' },
  { at: 247.0, dur: 1.8, who: 'lin', text: '要多久？' },
  { at: 249.5, dur: 1.6, who: 'zhou', text: '十分钟。' },
  { at: 298.5, dur: 2.4, who: 'lin',  text: '手机能复现吗？' },
  { at: 302.0, dur: 1.4, who: 'zhou', text: '能。' },
  { at: 344.0, dur: 1.6, who: 'lin',  text: '几张？' },
  { at: 347.0, dur: 2.8, who: 'zhou', text: '一张券，一屏记录。' },
  { at: 408.0, dur: 2.2, who: 'lin',  text: '先给我一版。' },
  { at: 411.5, dur: 1.6, who: 'zhou', text: '十分钟。' },
  { at: 436.0, dur: 1.4, who: 'lin',  text: '收到。' },
  { at: 482.0, dur: 4.4, who: 'lin',  text: '当年那句话，我一直没机会说。' },
  { at: 487.2, dur: 3.0, who: 'zhou', text: '这次，证据都在。' },
  { at: 491.2, dur: 1.2, who: 'lin',  text: '嗯。' },
];

export const CALL_STATES = [
  { t0: 12.5,  t1: 25,    state: 'ring' },
  { t0: 25,    t1: 232.5, state: 'pip' },
  { t0: 232.5, t1: 252.5, state: 'stage' },
  { t0: 252.5, t1: 342.5, state: 'pip' },
  { t0: 342.5, t1: 397.5, state: 'pill' },
  { t0: 397.5, t1: 480,   state: 'pip' },
  { t0: 480,   t1: 494,   state: 'stage' },
  { t0: 494,   t1: 570,   state: 'end' },
];

// 聊天事件（气泡 / 通知）；文案在 copy.js 的 CHAT.msgs
export const CHAT_EVENTS = [
  { t: 20.0,  sfx: 'msgIn',  id: 'c01' },
  { t: 33.0,  sfx: 'msgIn',  id: 'c02' },
  { t: 46.0,  sfx: 'msgOut', id: 'c03' },
  { t: 58.0,  sfx: 'msgIn',  id: 'c04' },
  { t: 80.0,  sfx: 'msgIn',  id: 'c05' },
  { t: 84.0,  sfx: 'msgOut', id: 'c06' },
  { t: 126.0, sfx: 'msgIn',  id: 'c07' },
  { t: 130.0, sfx: 'msgOut', id: 'c08' },
  { t: 172.0, sfx: 'msgIn',  id: 'c09' },
  { t: 177.0, sfx: 'msgIn',  id: 'c10' },
  { t: 214.0, sfx: 'msgOut', id: 'c11' },
  { t: 238.0, sfx: 'msgIn',  id: 'c12' },
  { t: 384.0, sfx: 'msgIn',  id: 'c13' },
  { t: 388.0, sfx: 'msgOut', id: 'c14' },
  { t: 391.0, sfx: 'msgIn',  id: 'c15' },
  { t: 394.0, sfx: 'msgOut', id: 'c16' },
  { t: 449.0, sfx: 'msgIn',  id: 'c17' },
  { t: 453.0, sfx: 'msgOut', id: 'c18' },
];

// 画面音效 cue
export const HOLDS = [[40.0, 44.2], [550, 570]];

export const CUES = [
  { t: 0.6,  sfx: 'whoosh' },
  { t: 4.0,  sfx: 'impact' },
  { t: 8.0,  sfx: 'tick' },
  { t: 12.5, sfx: 'ring' },
  { t: 25.0, sfx: 'connect' },
  { t: 40.0, sfx: 'shimmer' },
  { t: 52.0, sfx: 'winOpen' },
  { t: 62.0, sfx: 'winOpen' },
  { t: 77.5, sfx: 'whoosh' },
  { t: 82.0, sfx: 'type' }, { t: 83.0, sfx: 'type' }, { t: 84.0, sfx: 'type' },
  { t: 90.0, sfx: 'winOpen' },
  { t: 100.0, sfx: 'pop' }, { t: 100.6, sfx: 'pop' }, { t: 101.2, sfx: 'pop' },
  { t: 108.0, sfx: 'winOpen' },
  { t: 122.5, sfx: 'whoosh' },
  { t: 126.0, sfx: 'winOpen' },
  { t: 140.0, sfx: 'click' },
  { t: 148.0, sfx: 'impact' },
  { t: 167.5, sfx: 'whoosh' },
  { t: 172.0, sfx: 'type' }, { t: 173.0, sfx: 'type' },
  { t: 180.0, sfx: 'winOpen' },
  { t: 190.0, sfx: 'click' },
  { t: 200.0, sfx: 'winOpen' },
  { t: 216.0, sfx: 'shimmer' },
  { t: 232.5, sfx: 'whoosh' },
  { t: 252.5, sfx: 'whoosh' },
  { t: 258.0, sfx: 'winOpen' },
  { t: 270.0, sfx: 'click' },
  { t: 286.0, sfx: 'winOpen' },
  { t: 300.0, sfx: 'swipe' },
  { t: 312.0, sfx: 'click' },
  { t: 320.0, sfx: 'bell' },
  { t: 330.0, sfx: 'winOpen' },
  { t: 342.5, sfx: 'whoosh' },
  { t: 350.0, sfx: 'click' },
  { t: 356.0, sfx: 'tick' }, { t: 356.4, sfx: 'tick' }, { t: 356.8, sfx: 'tick' },
  { t: 366.0, sfx: 'winOpen' },
  { t: 372.0, sfx: 'click' },
  { t: 380.0, sfx: 'shimmer' },
  { t: 397.5, sfx: 'whoosh' },
  { t: 410.0, sfx: 'pop' },
  { t: 430.0, sfx: 'shimmer' },
  { t: 447.5, sfx: 'whoosh' },
  { t: 455.0, sfx: 'tick' },
  { t: 480.0, sfx: 'winOpen' },
  { t: 494.0, sfx: 'hangup' },
  { t: 505.0, sfx: 'whoosh' },
  { t: 530.0, sfx: 'shimmer' },
  { t: 550.0, sfx: 'bell' },
  { t: 562.0, sfx: 'shimmer' },
];
