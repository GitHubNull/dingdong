// cover.js — 视频封面（?cover=1）：白场玻璃主视觉 + 品牌字标 + 真实截图或卡 + 取景括号/扫描带。
// 设计坐标 1920×1080，按输出尺寸等比缩放居中；渲染任意 t（建议 1.6s，动画均已落定）。
import { seg, glide, spring, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { background, frostTexture, shotCard } from './scene-kit.js';
import { brandChars, brackets, scanBand } from './fx.js';

const BLUE = '#2563EB', INK = '#111827', BODY = '#374151', MUTE = '#6B7280';

export function drawCover(ctx, W, H, t, imgs) {
  const K = Math.min(W / 1920, H / 1080);
  ctx.save();
  // 背景按输出尺寸铺满，再缩放居中设计层（16:10 时上下留边也无接缝）
  background(ctx, W, H, t, { dx: 0, dz: 0 });
  const frost = frostTexture(ctx);
  ctx.translate((W - 1920 * K) / 2, (H - 1080 * K) / 2);
  ctx.scale(K, K);
  const cam = { sx: 960, sy: 540, z: 1 };
  // 右侧卡片光晕
  const glow = ctx.createRadialGradient(1330, 620, 0, 1330, 620, 720);
  glow.addColorStop(0, 'rgba(219,234,254,0.65)'); glow.addColorStop(1, 'rgba(219,234,254,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 1920, 1080);
  shotCard(ctx, {
    img: imgs.capture, crop: [0, 0, 1440, 900], cx: 1330, cy: 600, w: 1000,
    t, cam, W: 1920, H: 1080, frost, U: 1, pad: 14,
  });
  const rect = { x: 830, y: 287.5, w: 1000, h: 625 };
  brackets(ctx, rect, t, 0.55, 1);
  scanBand(ctx, rect, t, 1.15, 1);
  // 图标
  const iconIn = spring(t - 0.1, { freq: 2.2, damp: 0.85 });
  ctx.save();
  ctx.globalAlpha = Math.min(1, iconIn * 1.5);
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  ctx.drawImage(imgs.logo, 150, 168 + (1 - iconIn) * 14, 96, 96);
  ctx.restore();
  // 品牌字标（逐字弹升 + 字距收敛 + 蓝色下划线）
  ctx.save();
  ctx.font = '600 170px NotoSansSC, Inter, sans-serif';
  const bw = [...'叮咚'].map(c => ctx.measureText(c).width);
  ctx.restore();
  const brandW = bw.reduce((a, b) => a + b, 0) + 4;
  brandChars(ctx, '叮咚', t, 0.28, { cx: 150 + brandW / 2, baseline: 486, size: 170, U: 1 });
  // 副标与能力行
  const k1 = glide(seg(t, 0.7, 1.15));
  const k2 = glide(seg(t, 0.9, 1.35));
  ctx.save();
  ctx.globalAlpha = k1;
  ctx.font = '400 32px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = BODY; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.s10.sub, 150, 552 + (1 - k1) * 10);
  ctx.globalAlpha = k2;
  ctx.font = '400 26px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = MUTE;
  ctx.letterSpacing = '1px';
  ctx.fillText(COPY.cover.value, 150, 618 + (1 - k2) * 10);
  ctx.letterSpacing = '2px';
  ctx.font = '400 20px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.s10.meta, 150, 980);
  ctx.letterSpacing = '0px';
  ctx.restore();
  // 底部极淡的「叮」水印（平衡左侧留白）
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.font = '600 460px NotoSansSC, Inter, sans-serif';
  ctx.fillStyle = BLUE; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('叮', -40, 1120);
  ctx.restore();
  ctx.restore();
}
