// acts/stage.js — v04 版面：左侧群聊 + 右舞台工作区 + 通话字幕。
export const CHAT_BOX = { x: 36, y: 52, w: 600, h: 900 };
export const WORK = { cx: 1180, cy: 580, w: 980 };

export function chatRect() {
  return { ...CHAT_BOX, zoom: 0 };
}

export function rightStage(ctx, o, fn) {
  ctx.save();
  fn();
  ctx.restore();
}
