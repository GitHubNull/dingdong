// acts/index.js — v04 十一幕分发。
import { coldAct } from './a-cold.js';
import { baselineAct } from './a-baseline.js';
import { anomalyAct } from './a-anomaly.js';
import { reversalAct } from './a-reversal.js';
import { phoneAct } from './a-phone.js';
import { proofAct } from './a-proof.js';
import { deliverAct, drawEndcard } from './a-deliver.js';
import { chatRect, WORK } from './stage.js';

export const ACTS = {
  cold: coldAct,
  baseline: baselineAct,
  anomaly: anomalyAct,
  redherring: anomalyAct,
  reversal: reversalAct,
  confession: reversalAct,
  phone: phoneAct,
  proof: proofAct,
  report: deliverAct,
  reconcile: deliverAct,
  close: deliverAct,
};

export { chatRect, WORK, deliverAct, drawEndcard };
