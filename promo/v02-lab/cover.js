// cover.js — v02 封面（?cover=1）：实验室网格纸 + 标题 + 金色马克笔 + 真实截图卡 + 手机。
// 设计坐标 1920×1080，按输出尺寸等比缩放居中；渲染任意 t（建议 1.6s，动画均已落定）。
import { seg, glide, spring, rgba } from './motion.js';
import { COPY } from './copy.js';
import { background, frostTexture, shotCard } from './scene-kit.js';
import { brandChars, brackets } from './fx.js';
import { paperGrid, GOLD, markerUnderline, sticker } from './fx-lab.js';
import { drawPhone } from './phone-kit.js';

const MUTE = '#6B7280', BODY = '#374151';

export function drawCover(ctx, W, H, t, imgs) {
  const K = Math.min(W / 1920, H / 1080);
  ctx.save();
  background(ctx, W, H, t, { dx: 0, dz: 0 });
  ctx.translate((W - 1920 * K) / 2, (H - 1080 * K) / 2);
  ctx.scale(K, K);
  paperGrid(ctx, 1920, 1080, 0.05);
  const frost = frostTexture(ctx);
  const cam = { sx: 960, sy: 540, z: 1 };
  // 右侧截图卡
  shotCard(ctx, {
    img: imgs.capture, crop: [0, 0, 1440, 900], cx: 1330, cy: 660, w: 880,
    t, cam, W: 1920, H: 1080, frost, U: 1, pad: 13,
  });
  const rect = { x: 890, y: 385, w: 880, h: 550 };
  brackets(ctx, rect, t, 0.5, 1);
  // 手机（已连接态）压角
  drawPhone(ctx, { cx: 1718, cy: 596, w: 288, t: 110.5, U: 1, cam });
  // 左侧品牌区
  const iconIn = spring(t - 0.1, { freq: 2.2, damp: 0.85 });
  ctx.save();
  ctx.globalAlpha = Math.min(1, iconIn * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  ctx.drawImage(imgs.logo, 148, 138 + (1 - iconIn) * 14, 132, 132);
  ctx.restore();
  sticker(ctx, { text: COPY.cover.sticker, x: 610, y: 236, k: spring(t - 0.35, { freq: 2.8, damp: 0.6 }), U: 1, size: 28, rot: 0.035 });
  // 标题
  ctx.save();
  ctx.font = '600 138px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = '#111827'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.cover.title, 148, 476);
  ctx.restore();
  markerUnderline(ctx, { x: 152, y: 506, w: 690, k: seg(t, 0.5, 1.0), U: 1, seed: 9 });
  // 副标 / 能力行 / meta
  const k1 = glide(seg(t, 0.7, 1.15));
  const k2 = glide(seg(t, 0.9, 1.35));
  ctx.save();
  ctx.globalAlpha = k1;
  ctx.font = '400 34px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = BODY; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.cover.sub, 150, 578 + (1 - k1) * 10);
  ctx.globalAlpha = k2;
  ctx.font = '400 25px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = MUTE;
  ctx.fillText(COPY.cover.value, 150, 640 + (1 - k2) * 10);
  ctx.letterSpacing = '2px';
  ctx.font = '400 20px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.cover.meta, 150, 985);
  ctx.letterSpacing = '0px';
  ctx.restore();
  // 底部淡金问号水印（实验纸气质）
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.font = '600 430px NotoSansSC, Inter, sans-serif';
  ctx.fillStyle = GOLD; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('？', 700, 1120);
  ctx.restore();
  // 叮咚小字标（logo 右侧）
  brandChars(ctx, COPY.cover.brand, t, 0.3, { cx: 148 + 132 + 96, baseline: 264, size: 62, U: 1, color: '#111827' });
  ctx.restore();
}
