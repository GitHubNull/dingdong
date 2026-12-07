// timeline.js — v03《交付倒计时》软广版唯一时间源：画面 / 配乐 / 旁白排槽共用。
// 96 BPM × 192 小节（4/4）= 480.000s（8:00）；十幕边界全部落在小节线。
export const BPM = 96;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const b = n => n * BEAT;

export const DUR = b(768); // 480.000s

export const SHOTS = [
  { id: 'open',      t0: b(0),   t1: b(64)  }, //   0.0– 40.0  10:02 接单
  { id: 'capture',   t0: b(64),  t1: b(144) }, //  40.0– 90.0  10:47 历史
  { id: 'intercept', t0: b(144), t1: b(224) }, //  90.0–140.0  15:20 等待
  { id: 'repeater',  t0: b(224), t1: b(312) }, // 140.0–195.0  21:10 记忆
  { id: 'attack',    t0: b(312), t1: b(400) }, // 195.0–250.0  22:40 数豆子
  { id: 'authz',     t0: b(400), t1: b(488) }, // 250.0–305.0  02:05 判案
  { id: 'hammer',    t0: b(488), t1: b(568) }, // 305.0–355.0  03:10 心跳
  { id: 'plugin',    t0: b(568), t1: b(640) }, // 355.0–400.0  03:40 插件
  { id: 'phone',     t0: b(640), t1: b(728) }, // 400.0–455.0  04:50 手机
  { id: 'finale',    t0: b(728), t1: b(768) }, // 455.0–480.0  08:50 交付
];

export const CLOCKS = {
  open:      { clock: '10:02', left: '23:58', tone: 'day' },
  capture:   { clock: '10:47', left: '23:13', tone: 'day' },
  intercept: { clock: '18:40', left: '15:20', tone: 'dusk' },
  repeater:  { clock: '21:10', left: '12:52', tone: 'night' },
  attack:    { clock: '22:40', left: '11:22', tone: 'night' },
  authz:     { clock: '02:05', left: '07:57', tone: 'night' },
  hammer:    { clock: '03:10', left: '06:52', tone: 'night' },
  plugin:    { clock: '03:40', left: '06:22', tone: 'night' },
  phone:     { clock: '04:50', left: '05:12', tone: 'dawn' },
  finale:    { clock: '08:50', left: '01:12', tone: 'morning' },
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

// 桌面便签「不想再忍的事」：每幕解决后写下一行并打勾（页签同步生长）。
export const STICKY = [
  { id: 's1', at: 82.0,  text: '历史，得留住' },
  { id: 's2', at: 136.0, text: '请求，不能等人' },
  { id: 's3', at: 186.0, text: '每次发送，都留痕' },
  { id: 's4', at: 244.0, text: '批量，别手点' },
  { id: 's5', at: 298.0, text: '判决，别靠肉眼' },
  { id: 's6', at: 348.0, text: '压测，别一条条发' },
  { id: 's7', at: 388.0, text: '工具，别装一堆' },
  { id: 's8', at: 448.0, text: '手机，也得能测' },
];

// 聊天事件（气泡 / 文件卡 / toast）
export const CHAT_EVENTS = [
  { t: 2.0,   sfx: 'msgIn',  id: 'm01' },
  { t: 6.0,   sfx: 'msgIn',  id: 'm02' },
  { t: 12.0,  sfx: 'msgIn',  id: 'm03' },
  { t: 18.0,  sfx: 'msgOut', id: 'm04' },
  { t: 22.0,  sfx: 'notify', id: 'toast1' },
  { t: 52.0,  sfx: 'msgIn',  id: 'm05' },
  { t: 66.0,  sfx: 'msgIn',  id: 'm06' },
  { t: 68.0,  sfx: 'msgOut', id: 'm07' },
  { t: 86.0,  sfx: 'msgOut', id: 'm08' },
  { t: 88.0,  sfx: 'msgIn',  id: 'm09' },
  { t: 94.0,  sfx: 'msgIn',  id: 'm10' },
  { t: 118.0, sfx: 'msgIn',  id: 'm11' },
  { t: 121.0, sfx: 'msgIn',  id: 'm12' },
  { t: 134.0, sfx: 'msgOut', id: 'm13' },
  { t: 146.0, sfx: 'msgIn',  id: 'm14' },
  { t: 158.0, sfx: 'msgIn',  id: 'm15' },
  { t: 172.0, sfx: 'msgOut', id: 'm16' },
  { t: 175.0, sfx: 'msgIn',  id: 'm17' },
  { t: 188.0, sfx: 'msgIn',  id: 'm18' },
  { t: 220.0, sfx: 'msgIn',  id: 'm19' },
  { t: 223.0, sfx: 'msgOut', id: 'm20' },
  { t: 226.0, sfx: 'msgIn',  id: 'm21' },
  { t: 229.0, sfx: 'msgOut', id: 'm22' },
  { t: 240.0, sfx: 'msgIn',  id: 'm23' },
  { t: 282.0, sfx: 'msgOut', id: 'm24' },
  { t: 285.0, sfx: 'msgIn',  id: 'm25' },
  { t: 292.0, sfx: 'msgIn',  id: 'm26' },
  { t: 336.0, sfx: 'msgOut', id: 'm27' },
  { t: 338.0, sfx: 'msgIn',  id: 'm28' },
  { t: 342.0, sfx: 'msgIn',  id: 'm29' },
  { t: 358.0, sfx: 'msgOut', id: 'm30' },
  { t: 372.0, sfx: 'msgIn',  id: 'm31' },
  { t: 376.0, sfx: 'msgOut', id: 'm32' },
  { t: 380.0, sfx: 'msgIn',  id: 'm33' },
  { t: 383.0, sfx: 'msgOut', id: 'm34' },
  { t: 388.0, sfx: 'msgIn',  id: 'm35' },
  { t: 434.0, sfx: 'msgIn',  id: 'm36' },
  { t: 437.0, sfx: 'msgOut', id: 'm37' },
  { t: 440.0, sfx: 'msgIn',  id: 'm38' },
  { t: 443.0, sfx: 'msgOut', id: 'm39' },
  { t: 462.0, sfx: 'msgIn',  id: 'm40' },
];

// 画面音效 cue（切点 / 打字 / 便签落笔 / 页签生长 / 扫码 / 飞线等）
export const CUES = [
  // open
  { t: 0.6,  sfx: 'whoosh' },
  { t: 17.0, sfx: 'winOpen' },
  { t: 26.0, sfx: 'tick' },
  // capture
  { t: 40.0, sfx: 'whoosh' },
  { t: 47.4, sfx: 'click' },
  { t: 56.0, sfx: 'click' },
  { t: 57.0, sfx: 'impact' },
  { t: 66.4, sfx: 'winOpen' },
  { t: 72.0, sfx: 'winOpen' },
  { t: 76.0, sfx: 'shimmer' },
  { t: 82.0, sfx: 'sticky' },
  { t: 84.0, sfx: 'tab' },
  // intercept
  { t: 90.0, sfx: 'whoosh' },
  { t: 96.0, sfx: 'winOpen' },
  { t: 108.0, sfx: 'tick' },
  { t: 124.0, sfx: 'click' },
  { t: 126.0, sfx: 'winOpen' },
  { t: 128.2, sfx: 'type' }, { t: 128.6, sfx: 'type' }, { t: 129.0, sfx: 'type' }, { t: 129.4, sfx: 'type' },
  { t: 131.0, sfx: 'click' },
  { t: 136.0, sfx: 'sticky' },
  { t: 137.0, sfx: 'tab' },
  // repeater
  { t: 140.0, sfx: 'whoosh' },
  { t: 141.0, sfx: 'tick' }, { t: 141.2, sfx: 'tick' }, { t: 141.4, sfx: 'tick' },
  { t: 152.0, sfx: 'glitch' },
  { t: 162.0, sfx: 'winOpen' },
  { t: 168.0, sfx: 'click' },
  { t: 182.0, sfx: 'shimmer' },
  { t: 186.0, sfx: 'sticky' },
  { t: 187.0, sfx: 'tab' },
  // attack
  { t: 195.0, sfx: 'whoosh' },
  { t: 204.0, sfx: 'winOpen' },
  { t: 210.0, sfx: 'winOpen' },
  { t: 213.2, sfx: 'click' },
  { t: 214.0, sfx: 'blip' }, { t: 214.4, sfx: 'blip' },
  { t: 218.0, sfx: 'click' },
  { t: 236.0, sfx: 'shimmer' },
  { t: 244.0, sfx: 'sticky' },
  { t: 245.0, sfx: 'tab' },
  // authz
  { t: 250.0, sfx: 'whoosh' },
  { t: 254.0, sfx: 'winOpen' },
  { t: 262.0, sfx: 'tick' }, { t: 262.4, sfx: 'tick' }, { t: 262.8, sfx: 'tick' },
  { t: 272.0, sfx: 'winOpen' },
  { t: 278.0, sfx: 'pop' }, { t: 278.6, sfx: 'pop' }, { t: 279.2, sfx: 'pop' },
  { t: 288.0, sfx: 'shimmer' },
  { t: 298.0, sfx: 'sticky' },
  { t: 299.0, sfx: 'tab' },
  // hammer
  { t: 305.0, sfx: 'whoosh' },
  { t: 312.0, sfx: 'winOpen' },
  { t: 318.0, sfx: 'winOpen' },
  { t: 326.0, sfx: 'riser' },
  { t: 348.0, sfx: 'sticky' },
  { t: 349.0, sfx: 'tab' },
  // plugin
  { t: 355.0, sfx: 'whoosh' },
  { t: 358.0, sfx: 'pop' },
  { t: 360.2, sfx: 'strike' }, { t: 360.8, sfx: 'strike' }, { t: 361.4, sfx: 'strike' },
  { t: 362.0, sfx: 'swipe' }, { t: 367.0, sfx: 'swipe' }, { t: 372.0, sfx: 'swipe' },
  { t: 388.0, sfx: 'sticky' },
  { t: 389.0, sfx: 'tab' },
  // phone
  { t: 400.0, sfx: 'whoosh' },
  { t: 403.0, sfx: 'winOpen' },
  { t: 408.0, sfx: 'tick' }, { t: 408.6, sfx: 'tick' }, { t: 409.2, sfx: 'tick' },
  { t: 412.0, sfx: 'winOpen' },
  { t: 414.0, sfx: 'swipe' },
  { t: 418.0, sfx: 'tick' },
  { t: 420.0, sfx: 'click' },
  { t: 424.0, sfx: 'blip' }, { t: 424.4, sfx: 'blip' }, { t: 424.8, sfx: 'blip' },
  { t: 448.0, sfx: 'sticky' },
  { t: 449.0, sfx: 'tab' },
  // finale
  { t: 455.0, sfx: 'whoosh' },
  { t: 458.0, sfx: 'pop' },
  { t: 466.0, sfx: 'whoosh' },
  { t: 470.5, sfx: 'tick' },
  { t: 473.4, sfx: 'impact' },
  { t: 474.0, sfx: 'bell' },
  { t: 477.0, sfx: 'shimmer' },
];

export const HOLDS = [];
export const DROPS = [];
