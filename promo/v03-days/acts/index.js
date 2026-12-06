// acts/index.js — 十幕分发：场景函数 + 模块卡覆盖。
import { spring } from '../motion.js';
import { MODULE_AT, MODULES } from '../timeline.js';
import { drawModuleCard } from '../module-card.js';
import { openAct, captureAct, interceptAct } from './a-open-capture.js';
import { repeaterAct, attackAct, authzAct } from './a-repeater-hammer.js';
import { hammerAct, pluginAct, phoneAct } from './a-plugin-phone.js';
import { finaleAct, drawEndcard } from './a-finale.js';
import { CHAT_ZOOMS, chatZoomAt, chatRect, rightStage } from './stage.js';

export const ACTS = {
  open: openAct, capture: captureAct, intercept: interceptAct,
  repeater: repeaterAct, attack: attackAct, authz: authzAct,
  hammer: hammerAct, plugin: pluginAct, phone: phoneAct, finale: finaleAct,
};

/** 模块诞生卡：只在本幕的 MODULE_AT 之后出现（下一幕切换即消失）。 */
const ACT_TO_MODULE = { capture: 'history', intercept: 'intercept', repeater: 'repeater', attack: 'attack', authz: 'authz', hammer: 'hammer', plugin: 'plugin', phone: 'phone' };

export function moduleOverlay(ctx, o) {
  const id = o.shot.id;
  if (id === 'finale' || id === 'open') return;
  const modId = ACT_TO_MODULE[id];
  const mod = MODULES.find(m => m.id === modId);
  const at = MODULE_AT[id];
  if (!mod || !at || o.t < at) return;
  const k = spring(o.t - at, { freq: 2.6, damp: 0.62 });
  drawModuleCard(ctx, { x: 1300, y: 300, k, mod, U: o.U });
}

export { CHAT_ZOOMS, chatZoomAt, chatRect, rightStage, finaleAct, drawEndcard };
