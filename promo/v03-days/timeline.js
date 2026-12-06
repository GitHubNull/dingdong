// timeline.js — v03《交付倒计时》唯一时间源：画面 / 配乐 / 旁白排槽共用。
// 96 BPM × 144 小节（4/4）= 360.000s；十幕边界全部落在小节线。
export const BPM = 96;
export const BEAT = 60 / BPM; // 0.625s
export const BAR = BEAT * 4;  // 2.5s
export const b = n => n * BEAT;

export const DUR = b(576); // 360.000s

export const SHOTS = [
  { id: 'open',      t0: b(0),   t1: b(40)  }, //   0.0– 25.0  10:02 接单
  { id: 'capture',   t0: b(40),  t1: b(96)  }, //  25.0– 60.0  10:47 第 1 忍 抓包与历史
  { id: 'intercept', t0: b(96),  t1: b(152) }, //  60.0– 95.0  15:20 第 2 忍 拦截
  { id: 'repeater',  t0: b(152), t1: b(208) }, //  95.0–130.0  19:10 第 3 忍 重放/对比
  { id: 'attack',    t0: b(208), t1: b(272) }, // 130.0–170.0  20:30 第 4 忍 批量攻击
  { id: 'authz',     t0: b(272), t1: b(336) }, // 170.0–210.0  22:10 第 5 忍 越权
  { id: 'hammer',    t0: b(336), t1: b(400) }, // 210.0–250.0  23:40 第 6 忍 并发
  { id: 'plugin',    t0: b(400), t1: b(456) }, // 250.0–285.0  01:35 第 7 忍 插件三连
  { id: 'phone',     t0: b(456), t1: b(528) }, // 285.0–330.0  04:20 第 8 忍 手机联动
  { id: 'finale',    t0: b(528), t1: b(576) }, // 330.0–360.0  09:30 交付
];

// 任务栏时钟与倒计时（24 小时窗口，10:02 → 次日 10:02）
export const CLOCKS = {
  open:      { clock: '10:02', left: '23:58', tone: 'day' },
  capture:   { clock: '10:47', left: '23:13', tone: 'day' },
  intercept: { clock: '18:40', left: '15:20', tone: 'dusk' },
  repeater:  { clock: '19:10', left: '14:52', tone: 'dusk' },
  attack:    { clock: '20:30', left: '13:32', tone: 'dusk' },
  authz:     { clock: '22:10', left: '11:52', tone: 'night' },
  hammer:    { clock: '23:40', left: '10:22', tone: 'night' },
  plugin:    { clock: '01:35', left: '08:27', tone: 'night' },
  phone:     { clock: '04:20', left: '05:42', tone: 'dawn' },
  finale:    { clock: '09:30', left: '00:32', tone: 'morning' },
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

// 模块诞生时刻（金卡 + 升调铃 + 任务栏金点）
export const MODULE_AT = { capture: 49.6, intercept: 84.6, repeater: 119.6, attack: 159.6, authz: 199.8, hammer: 233.6, plugin: 273.6, phone: 316.6 };
export const MODULE_NOTES = [
  ['C5', 'A4'], ['D5', 'B4'], ['E5', 'C5'], ['F5', 'D5'], ['G5', 'E5'], ['A5', 'F5'], ['B5', 'G5'], ['C6', 'A5'],
];

// 聊天事件（气泡/文件卡）与 toast；chat-kit 与 score-sfx 共用。
export const CHAT_EVENTS = [
  { t: 1.0,   sfx: 'msgIn',  id: 'm01' },
  { t: 3.8,   sfx: 'msgIn',  id: 'm02' },
  { t: 8.2,   sfx: 'msgOut', id: 'm03' },
  { t: 18.6,  sfx: 'notify', id: 'toast1' },
  { t: 28.0,  sfx: 'msgIn',  id: 'm04' },
  { t: 30.6,  sfx: 'msgOut', id: 'm05' },
  { t: 61.6,  sfx: 'msgIn',  id: 'm06' },
  { t: 70.4,  sfx: 'notify', id: 'toast2' },
  { t: 96.6,  sfx: 'msgIn',  id: 'm07' },
  { t: 108.0, sfx: 'msgIn',  id: 'm08' },
  { t: 131.2, sfx: 'msgIn',  id: 'm09' },
  { t: 152.6, sfx: 'msgOut', id: 'm10' },
  { t: 154.8, sfx: 'notify', id: 'toast3' },
  { t: 170.8, sfx: 'msgIn',  id: 'm11' },
  { t: 190.0, sfx: 'msgOut', id: 'm12' },
  { t: 211.0, sfx: 'msgIn',  id: 'm13' },
  { t: 231.4, sfx: 'msgOut', id: 'm14' },
  { t: 251.0, sfx: 'msgIn',  id: 'm15' },
  { t: 271.0, sfx: 'msgOut', id: 'm16' },
  { t: 286.0, sfx: 'msgIn',  id: 'm17' },
  { t: 312.8, sfx: 'msgIn',  id: 'm18' },
  { t: 331.0, sfx: 'msgIn',  id: 'm19' },
];

// 画面音效 cue（打字、点击、划掉、扫码、飞线、盖章、铃音等）。
export const CUES = [
  // a0 接单
  { t: 0.6,  sfx: 'whoosh' },
  { t: 12.0, sfx: 'winOpen' },
  { t: 20.0, sfx: 'tick' },
  // a1 抓包
  { t: 25.0, sfx: 'whoosh' },
  { t: 31.0, sfx: 'glitch' },
  { t: 31.6, sfx: 'impact' },
  { t: 33.0, sfx: 'winOpen' },
  { t: 34.2, sfx: 'shimmer' },
  { t: 41.0, sfx: 'tick' },
  { t: 46.0, sfx: 'pop' },
  { t: 49.6, sfx: 'stamp' },
  // a2 拦截
  { t: 60.0, sfx: 'whoosh' },
  { t: 64.0, sfx: 'winOpen' },
  { t: 68.0, sfx: 'tick' },
  { t: 71.0, sfx: 'tick' },
  { t: 72.0, sfx: 'pop' },
  { t: 74.2, sfx: 'strike' },
  { t: 75.0, sfx: 'winOpen' },
  { t: 76.2, sfx: 'type' }, { t: 76.6, sfx: 'type' }, { t: 77.0, sfx: 'type' }, { t: 77.4, sfx: 'type' },
  { t: 78.6, sfx: 'click' },
  { t: 80.2, sfx: 'pop' },
  { t: 84.6, sfx: 'stamp' },
  // a3 重放
  { t: 95.0, sfx: 'whoosh' },
  { t: 96.0, sfx: 'tick' }, { t: 96.2, sfx: 'tick' }, { t: 96.4, sfx: 'tick' },
  { t: 99.0, sfx: 'glitch' },
  { t: 104.0, sfx: 'winOpen' },
  { t: 106.2, sfx: 'pop' },
  { t: 112.0, sfx: 'shimmer' },
  { t: 119.6, sfx: 'stamp' },
  // a4 攻击
  { t: 130.0, sfx: 'whoosh' },
  { t: 133.2, sfx: 'winOpen' },
  { t: 140.0, sfx: 'winOpen' },
  { t: 141.0, sfx: 'blip' }, { t: 141.4, sfx: 'blip' },
  { t: 144.0, sfx: 'pop' },
  { t: 147.0, sfx: 'pop' },
  { t: 150.2, sfx: 'pop' },
  { t: 155.6, sfx: 'shimmer' },
  { t: 159.6, sfx: 'stamp' },
  // a5 越权
  { t: 170.0, sfx: 'whoosh' },
  { t: 172.0, sfx: 'winOpen' },
  { t: 176.0, sfx: 'tick' }, { t: 176.4, sfx: 'tick' }, { t: 176.8, sfx: 'tick' },
  { t: 181.0, sfx: 'whoosh' },
  { t: 184.0, sfx: 'pop' }, { t: 184.6, sfx: 'pop' }, { t: 185.2, sfx: 'pop' },
  { t: 193.0, sfx: 'shimmer' },
  { t: 199.8, sfx: 'stamp' },
  // a6 并发
  { t: 210.0, sfx: 'whoosh' },
  { t: 213.0, sfx: 'tick' },
  { t: 217.0, sfx: 'type' }, { t: 217.4, sfx: 'type' }, { t: 217.8, sfx: 'type' }, { t: 218.2, sfx: 'type' },
  { t: 219.0, sfx: 'click' },
  { t: 222.0, sfx: 'winOpen' },
  { t: 226.0, sfx: 'riser' },
  { t: 233.6, sfx: 'stamp' },
  // a7 插件三连
  { t: 250.0, sfx: 'whoosh' },
  { t: 252.0, sfx: 'pop' },
  { t: 254.0, sfx: 'strike' }, { t: 255.2, sfx: 'strike' }, { t: 256.4, sfx: 'strike' },
  { t: 259.0, sfx: 'swipe' }, { t: 263.0, sfx: 'swipe' }, { t: 267.0, sfx: 'swipe' },
  { t: 273.6, sfx: 'stamp' },
  // a8 手机
  { t: 285.0, sfx: 'whoosh' },
  { t: 288.0, sfx: 'winOpen' },
  { t: 293.0, sfx: 'tick' }, { t: 293.6, sfx: 'tick' }, { t: 294.2, sfx: 'tick' },
  { t: 300.0, sfx: 'winOpen' },
  { t: 303.0, sfx: 'swipe' },
  { t: 305.0, sfx: 'tick' },
  { t: 307.0, sfx: 'click' },
  { t: 308.6, sfx: 'blip' }, { t: 309.0, sfx: 'blip' }, { t: 309.4, sfx: 'blip' },
  { t: 316.6, sfx: 'stamp' },
  // finale
  { t: 330.0, sfx: 'whoosh' },
  { t: 330.6, sfx: 'pop' },
  { t: 337.0, sfx: 'whoosh' },
  { t: 344.0, sfx: 'impact' },
  { t: 345.0, sfx: 'bell' },
  { t: 352.0, sfx: 'shimmer' },
  { t: 357.0, sfx: 'bell' },
];

// 本片不做 drop 弧：音乐随幕加层，避免 6 分钟被"呼吸点"分析误伤。
export const HOLDS = [];
export const DROPS = [];
