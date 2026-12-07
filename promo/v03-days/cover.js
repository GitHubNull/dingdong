// cover.js — v03 封面（?cover=1）：深色桌面 + 群聊 + 「交付倒计时」+ 八模块图标。
import { seg, spring, glide } from './motion.js';
import { COPY } from './copy.js';
import { drawWallpaper, drawTaskbar, DARK } from './screenworld.js';
import { drawChat } from './chat-kit.js';
import { sticker, markerUnderline, GOLD } from './fx-lab.js';
import { drawModuleIcon } from './module-card.js';
import { MODULES } from './timeline.js';

export function drawCover(ctx, W, H, t, imgs) {
  const K = Math.min(W / 1920, H / 1080);
  ctx.save();
  drawWallpaper(ctx, W, H, 0, 'day');
  ctx.translate((W - 1920 * K) / 2, (H - 1080 * K) / 2);
  ctx.scale(K, K);
  drawTaskbar(ctx, 1920, 1080, 0, { clock: '10:02', left: '23:58', done: 8 });
  // 右侧群聊
  drawChat(ctx, { x: 1150, y: 96, w: 640, h: 860, t: 13.2, U: 1, open: 1 });
  // 左侧品牌区
  const iconIn = spring(t - 0.1, { freq: 2.2, damp: 0.85 });
  ctx.save();
  ctx.globalAlpha = Math.min(1, iconIn * 1.5);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  ctx.drawImage(imgs.logo, 140, 130 + (1 - iconIn) * 14, 112, 112);
  ctx.restore();
  sticker(ctx, { text: COPY.cover.sticker, x: 520, y: 208, k: spring(t - 0.3, { freq: 2.8, damp: 0.6 }), U: 1, size: 28, rot: 0.035 });
  ctx.save();
  ctx.font = '600 132px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.cover.title, 140, 470);
  ctx.restore();
  markerUnderline(ctx, { x: 144, y: 500, w: 545, k: seg(t, 0.5, 1.0), U: 1, seed: 9 });
  const k1 = glide(seg(t, 0.7, 1.15)), k2 = glide(seg(t, 0.9, 1.35));
  ctx.save();
  ctx.globalAlpha = k1;
  ctx.font = '400 32px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = DARK.sub;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.cover.sub, 140, 566 + (1 - k1) * 10);
  ctx.globalAlpha = k2;
  ctx.font = '400 23px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = DARK.mute;
  ctx.fillText(COPY.cover.value, 140, 616 + (1 - k2) * 10);
  ctx.letterSpacing = '2px';
  ctx.font = '400 19px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.cover.meta, 140, 884);
  ctx.letterSpacing = '0px';
  ctx.font = '400 13px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = 'rgba(163,173,187,0.75)';
  ctx.textAlign = 'right';
  ctx.fillText(COPY.disclaimer, 1880, 1000);
  ctx.restore();
  // 八模块图标一行
  MODULES.forEach((mod, i) => {
    const k = spring(t - (0.9 + i * 0.05), { freq: 2.6, damp: 0.7 });
    if (k <= 0.002) return;
    const gx = 164 + i * 152, gy = 740;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5);
    drawModuleIcon(ctx, mod.icon, gx, gy, 46, GOLD);
    ctx.fillStyle = DARK.mute; ctx.font = '400 13px Inter, NotoSansSC, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const SHORT = { plugin: 'WS / Mock / 会话' };
    ctx.fillText(SHORT[mod.id] || mod.name, gx, gy + 44);
    ctx.restore();
  });
  ctx.restore();
}
