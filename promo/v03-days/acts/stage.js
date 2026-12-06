// acts/stage.js — 右舞台与聊天推近的公共布局（供各幕与 scene 共用）。
import { win } from '../motion.js';

// 聊天推近窗口（layout 重排，非缩放）
export const CHAT_ZOOMS = [[31.0, 35.2], [72.0, 75.2], [96.6, 99.8], [250.6, 254.0], [286.0, 289.6], [312.4, 315.6]];

export function chatZoomAt(t) {
  let z = 0;
  for (const [a, b] of CHAT_ZOOMS) z = Math.max(z, win(t, a, b, 0.45, 0.45));
  return z;
}

export function chatRect(t) {
  const z = chatZoomAt(t);
  return { x: 36, y: 52, w: 600 + 420 * z, h: 900, zoom: z };
}

/** 右舞台（工具/产品窗）容器：推近时降透明并右移。 */
export function rightStage(ctx, o, fn) {
  ctx.save();
  ctx.translate(70 * o.zoom, 0);
  fn();
  ctx.restore();
}
