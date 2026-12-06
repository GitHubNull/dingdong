// timeline.js — v02《叮咚实验室》全片唯一时间源：画面（index.html）、配乐（score.mjs）与旁白排槽（copy.js VO）都从这里读数。
// 96 BPM × 48 小节（4/4）= 120.000s；所有切点落在小节线。
export const BPM = 96;
export const BEAT = 60 / BPM; // 0.625s
export const BAR = BEAT * 4;  // 2.5s
/** beat number → seconds (fractions allowed) */
export const b = n => n * BEAT;
export const revealOn = (hit, dur, reveal = 0) => hit - reveal * dur;

export const DUR = b(192); // 120.000s

export const SHOTS = [
  { id: 'pain',      t0: b(0),   t1: b(20)  }, //   0.0– 12.5  痛点案发现场
  { id: 'title',     t0: b(20),  t1: b(28)  }, //  12.5– 17.5  立项
  { id: 'capture',   t0: b(28),  t1: b(48)  }, //  17.5– 30.0  第 1 回合 抓包
  { id: 'intercept', t0: b(48),  t1: b(68)  }, //  30.0– 42.5  第 2 回合 拦截
  { id: 'repeater',  t0: b(68),  t1: b(88)  }, //  42.5– 55.0  第 3 回合 重放
  { id: 'attack',    t0: b(88),  t1: b(112) }, //  55.0– 70.0  第 4 回合 攻击
  { id: 'authz',     t0: b(112), t1: b(132) }, //  70.0– 82.5  第 5 回合 权限测试
  { id: 'hammer',    t0: b(132), t1: b(152) }, //  82.5– 95.0  第 6 回合 并发测试
  { id: 'phone',     t0: b(152), t1: b(164) }, //  95.0–102.5  第 7 回合 手机入场
  { id: 'link',      t0: b(164), t1: b(180) }, // 102.5–112.5  联动实验
  { id: 'endcard',   t0: b(180), t1: b(192) }, // 112.5–120.0  落版
];

// 画面事件 → 声音 + 高亮环。ring 字段由场景读取（截图源坐标），sfx 由 score-sfx.mjs 读取。
// 「叮—咚」结论铃在 score.mjs 内按回合升调排布，不在此表（避免双触发）。
export const CUES = [
  // ── 痛点 ──
  { t: 1.6,  sfx: 'pop' },                        // 贴纸弹入
  { t: 3.2,  sfx: 'stamp' },                      // 装代理
  { t: 4.9,  sfx: 'glitch' },                     // 工具切换闪断
  { t: 5.2,  sfx: 'stamp' },                      // 装证书
  { t: 7.2,  sfx: 'stamp' },                      // 抓包
  { t: 9.2,  sfx: 'stamp' },                      // 复制
  { t: 10.6, sfx: 'impact' },                     // 这很离谱
  { t: 12.1, sfx: 'riser' },                      // 立项前吸一口气
  // ── 立项 ──
  { t: 13.3, sfx: 'shimmer' },
  { t: 14.2, sfx: 'tick' },                       // 马克笔画圈
  { t: 15.0, sfx: 'stamp' },                      // 立项批准
  { t: 15.8, sfx: 'count' },                      // 计分牌 0/7
  // ── 第 1 回合 抓包 ──
  { t: 18.3, sfx: 'shimmer' },
  { t: 20.0, sfx: 'tick', ring: 'row1' },
  { t: 22.5, sfx: 'pop' },                        // 监听小卡
  { t: 26.5, sfx: 'blip' },                       // WebSocket 芯片
  { t: 27.6, sfx: 'pop' },                        // 结论卡
  { t: 29.2, sfx: 'stamp' },                      // 通过
  // ── 第 2 回合 拦截 ──
  { t: 31.4, sfx: 'pop' },                        // 编辑带出现
  { t: 31.7, sfx: 'type' }, { t: 32.1, sfx: 'type' }, { t: 32.5, sfx: 'type' }, { t: 32.9, sfx: 'type' },
  { t: 34.8, sfx: 'click', ring: 'forward' },
  { t: 36.6, sfx: 'pop' },                        // 30 秒放行小卡
  { t: 38.9, sfx: 'pop' },                        // 结论卡
  { t: 41.5, sfx: 'stamp' },                      // 通过
  // ── 第 3 回合 重放 ──
  { t: 45.5, sfx: 'pop' },                        // 贴纸
  { t: 47.0, sfx: 'pop', ring: 'send' },          // 历史浮窗 + 发送环
  { t: 52.0, sfx: 'pop' },                        // 结论卡
  { t: 53.5, sfx: 'stamp' },
  // ── 第 4 回合 攻击 ──
  { t: 57.2, sfx: 'blip', ring: 'url' },          // § 插入
  { t: 57.6, sfx: 'blip', ring: 'param' },
  { t: 60.2, sfx: 'pop' },                        // 四模式芯片
  { t: 63.5, sfx: 'pop' },                        // 处理链小卡
  { t: 65.8, sfx: 'pop' },                        // 结论卡
  { t: 68.4, sfx: 'stamp' },
  // ── 第 5 回合 权限测试 ──
  { t: 72.2, sfx: 'tick' },                       // 基准表行
  { t: 76.9, sfx: 'tick' }, { t: 77.4, sfx: 'tick' }, { t: 77.9, sfx: 'tick' }, // 三层判决
  { t: 79.6, sfx: 'pop' },                        // 结论卡
  { t: 81.2, sfx: 'stamp' },
  // ── 第 6 回合 并发测试 ──
  { t: 84.6, sfx: 'pop' },                        // 指标面板
  { t: 86.0, sfx: 'tick' }, { t: 87.0, sfx: 'tick' }, { t: 88.0, sfx: 'tick' },
  { t: 91.8, sfx: 'pop' },                        // 结论卡
  { t: 93.4, sfx: 'riser' },                      // 手机入场前的吸气（落点在 95.0）
  { t: 94.2, sfx: 'stamp' },
  // ── 第 7 回合 手机 ──
  { t: 95.8, sfx: 'swipe' },                      // 扫码光束
  { t: 98.0, sfx: 'pop' },                        // 切 CA 页
  { t: 98.8, sfx: 'tick' },                       // 指纹一致
  { t: 100.2, sfx: 'pop' },                       // 切连接页
  { t: 100.9, sfx: 'click' },                     // 按下 VPN
  { t: 102.0, sfx: 'pop' },                       // 结论卡
  // ── 联动实验 ──
  { t: 104.2, sfx: 'blip' }, { t: 105.4, sfx: 'blip' }, { t: 106.6, sfx: 'blip' },
  { t: 108.2, sfx: 'whoosh' },
  { t: 110.0, sfx: 'impact' },                    // 联动通过
  // ── 落版 ──
  { t: 113.0, sfx: 'shimmer' },
  { t: 114.0, sfx: 'pop' },                       // 「实验结束，轮到你」
  { t: 114.8, sfx: 'bell' },                      // 金色铃波
  { t: 119.0, sfx: 'shimmer' },
];

// 本片承诺「无静止切」；95.0 手机入场与 112.5 落版前各留一次呼吸（静白凹陷）。
export const HOLDS = [];
export const DROPS = [95.0, 112.5];
