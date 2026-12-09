import type {FrameContext} from '../film/types';
import {COPY_ZH} from '../content/copy.zh-CN';
import {SHOTS} from '../film/timeline';
import {clamp, outCubic, segment, smooth} from '../film/easing';

type CopyKey = Exclude<keyof typeof COPY_ZH, 'legal' | 'review'>;
const FONT = '"Noto CJK", "Noto Sans CJK SC", sans-serif';
const MONO = '"Noto Mono CJK", "Noto Sans Mono CJK SC", monospace';

function alpha(ctx: CanvasRenderingContext2D, value: number, draw: () => void) {
  ctx.save();
  ctx.globalAlpha *= clamp(value);
  draw();
  ctx.restore();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color = '#f4ecdc', weight = 400, family = FONT) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function reveal(ctx: CanvasRenderingContext2D, amount: number, x: number, y: number, width: number, height: number, draw: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width * outCubic(amount), height);
  ctx.clip();
  draw();
  ctx.restore();
}

function drawBrand(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  const enter = outCubic(segment(frame.localTime, 0.35, 1.5));
  const exit = 1 - smooth(segment(frame.localTime, 5.25, 5.95));
  alpha(ctx, enter * exit, () => {
    ctx.textAlign = 'center';
    text(ctx, COPY_ZH.brand.kicker, 1280, 325, 25, '#d5b675', 500, MONO);
    ctx.shadowColor = 'rgba(231,184,101,.3)';
    ctx.shadowBlur = 34;
    text(ctx, COPY_ZH.brand.title, 1280, 690, 104, '#f7e5bd', 700);
    ctx.shadowBlur = 0;
    text(ctx, COPY_ZH.brand.subtitle, 1280, 785, 36, '#f3e7cf', 400);
    text(ctx, COPY_ZH.brand.footer, 1280, 843, 27, '#c2bdaf', 400);
    ctx.strokeStyle = 'rgba(230,186,105,.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(1030, 738); ctx.lineTo(1530, 738); ctx.stroke();
    text(ctx, COPY_ZH.legal, 1280, 1000, 21, '#9b978c', 400);
    ctx.textAlign = 'left';
  });
}

function drawChapter(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  const key = frame.shot.id as CopyKey;
  const copy = COPY_ZH[key];
  const delay = frame.shot.id === 'pulse' ? 1.9 : 0.35;
  const enter = outCubic(segment(frame.localTime, delay, delay + 1.0));
  const titleOut = frame.shot.id === 'pulse' ? 6.2 : frame.shot.id === 'workbench' ? 9.5 : 4.8;
  const exit = 1 - smooth(segment(frame.localTime, titleOut, titleOut + .8));
  const right = frame.shot.index % 3 === 2;
  const x = right ? 1500 : 150;
  const maxWidth = frame.shot.id === 'workbench' ? 1050 : 980;
  const y = frame.shot.id === 'pulse' ? 725 : 790;
  alpha(ctx, enter * exit, () => {
    const gradient = ctx.createLinearGradient(right ? 2560 : 0, 0, right ? 1350 : 1180, 0);
    gradient.addColorStop(0, 'rgba(2,4,8,.72)');
    gradient.addColorStop(1, 'rgba(2,4,8,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(right ? 1350 : 0, 560, 1210, 450);
    ctx.save();
    ctx.translate((1 - enter) * (right ? 65 : -65), 0);
    text(ctx, copy.kicker, x, y - 112, 22, frame.shot.accent, 500, MONO);
    ctx.fillStyle = frame.shot.accent;
    ctx.fillRect(x, y - 87, 70 * enter, 3);
    reveal(ctx, enter, x, y - 74, maxWidth, 108, () => text(ctx, copy.title, x, y, frame.shot.id === 'pulse' ? 68 : 56, '#f4ecdc', 700));
    alpha(ctx, segment(frame.localTime, delay + .35, delay + 1.2), () => {
      text(ctx, copy.subtitle, x, y + 60, 26, '#c9c5bb', 400);
    });
    ctx.restore();
  });
}

function drawHud(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  const opacity = frame.shot.id === 'brand' ? 0 : 0.55;
  alpha(ctx, opacity, () => {
    text(ctx, 'DINGDONG', 150, 82, 20, '#e9c57f', 700, MONO);
    text(ctx, 'REQ-042', 150, 112, 16, '#aaa79f', 400, MONO);
    ctx.textAlign = 'right';
    text(ctx, `${String(frame.shot.index + 1).padStart(2, '0')} / 09`, 2410, 82, 18, '#d0c7b7', 400, MONO);
    const seconds = Math.floor(frame.time);
    const timecode = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}:${String(frame.frame % 60).padStart(2, '0')}`;
    text(ctx, timecode, 2410, 110, 16, '#8d8c87', 400, MONO);
    ctx.textAlign = 'left';
  });
  const width = 2310;
  const gap = 10;
  const segmentWidth = (width - gap * 8) / 9;
  SHOTS.forEach((shot, index) => {
    const x = 125 + index * (segmentWidth + gap);
    ctx.fillStyle = index < frame.shot.index ? 'rgba(221,178,102,.55)' : 'rgba(255,255,255,.12)';
    ctx.fillRect(x, 1026, segmentWidth, 2);
    if (index === frame.shot.index) {
      ctx.fillStyle = shot.accent;
      ctx.fillRect(x, 1024, segmentWidth * frame.progress, 4);
    }
  });
}

function drawVerdictLegend(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  if (frame.shot.id !== 'prism') return;
  const enter = outCubic(segment(frame.localTime, 13.65, 14.35));
  if (enter <= 0) return;
  alpha(ctx, enter, () => {
    ctx.fillStyle = 'rgba(3,5,10,.78)';
    ctx.fillRect(650, 820, 1260, 150);
    text(ctx, '空 BODY  →  活跃规则组  →  相似度  /  四态结果', 760, 854, 18, '#b8b0c4', 400, MONO);
    const items = [
      {label: '安全', color: '#6ed69a', width: 220},
      {label: '疑似越权 · 需复核', color: '#ef7474', width: 360},
      {label: '待确认', color: '#e7c867', width: 240},
      {label: '错误', color: '#9a9a9a', width: 220},
    ];
    let x = 760;
    items.forEach(item => {
      ctx.fillStyle = `${item.color}22`; ctx.fillRect(x, 880, item.width, 58);
      ctx.strokeStyle = item.color; ctx.lineWidth = 1.5; ctx.strokeRect(x + .5, 880.5, item.width - 1, 57);
      text(ctx, item.label, x + 20, 917, 22, item.color, 500);
      x += item.width + 16;
    });
  });
}

export function drawTextPass(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  ctx.save();
  ctx.scale(frame.width / 2560, frame.height / 1080);
  if (frame.shot.id === 'brand') drawBrand(ctx, frame);
  else {
    drawChapter(ctx, frame);
    drawVerdictLegend(ctx, frame);
    drawHud(ctx, frame);
  }
  ctx.restore();
}
