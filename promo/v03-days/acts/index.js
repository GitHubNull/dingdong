// acts/index.js — 十幕分发。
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

export { CHAT_ZOOMS, chatZoomAt, chatRect, rightStage, finaleAct, drawEndcard };
