// acts/stage.js — 右舞台与聊天推近的公共布局（供各幕与 scene 共用）。
import { win } from '../motion.js';

// 聊天推近窗口（layout 重排，非缩放）；挑剧情静点，避免盖住关键操作。
export const CHAT_ZOOMS = [[13.6, 17.6], [117.6, 122.2], [387.6, 392.0], [461.4, 465.4]];

export function chatZoomAt(t) {
  let z = 0;
  for (const [a, b] of CHAT_ZOOMS) z = Math.max(z, win(t, a, b, 0.45, 0.45));
  return z;
}

// 聊天窗缩短，给桌面便签「不想再忍的事」留出位置。
export function chatRect(t) {
  const z = chatZoomAt(t);
  return { x: 36, y: 52, w: 600 + 420 * z, h: 690, zoom: z };
}

/** 右舞台（工具/产品窗）容器：推近时右移让位。 */
export function rightStage(ctx, o, fn) {
  ctx.save();
  ctx.translate(70 * o.zoom, 0);
  fn();
  ctx.restore();
}
