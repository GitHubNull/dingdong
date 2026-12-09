import { C, box, text, shadow, progress, lerp, clamp } from '../primitives.js';
import { drawConcurrencySequence } from './concurrencySequence.js';

export const ACT_CONCURRENCY_SECONDS = 13.45;
export const CONCURRENCY_REPORT_START = 8.2;

const SEGMENTS = [
  [0.2, 6.2, 0, 5.4],
  [6.2, 7.8, 5.4, 6.2],
  [7.8, ACT_CONCURRENCY_SECONDS, 6.2, 6.2],
];

export function concurrencyActSeqTime(local) {
  const t = clamp(local, 0, ACT_CONCURRENCY_SECONDS);
  if (t <= 0.2) return 0;
  for (const [l0, l1, s0, s1] of SEGMENTS) {
    if (t < l1 || l1 === ACT_CONCURRENCY_SECONDS) {
      const u = clamp((t - l0) / (l1 - l0), 0, 1);
      return clamp(lerp(s0, s1, u), 0, 8);
    }
  }
  return 6.2;
}

function reportCard(ctx, W, H, local) {
  const p = H > W;
  const t0 = CONCURRENCY_REPORT_START;
  if (local < t0) return;
  const veil = 0.5 * progress(local, t0, 0.6);
  ctx.save(); ctx.globalAlpha *= veil; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); ctx.restore();
  const u = progress(local, t0, 0.7);
  const rect = p ? [90, 700, 900, 520] : [560, 310, 800, 440];
  ctx.save();
  ctx.globalAlpha *= u;
  ctx.translate(0, 24 * (1 - u));
  shadow(ctx, () => box(ctx, ...rect, 20, C.paper, C.line, 2), 0.16);
  const x = rect[0], y = rect[1];
  text(ctx, '并发测试报告', x + 44, y + 74, 44, C.ink, 700);
  text(ctx, 'HTML · MARKDOWN', x + rect[2] - 44, y + 64, 18, C.muted, 600, 'right', true);
  const rows = [
    [0.4, '请求 / 响应 · 逐条入档'],
    [1.0, '标记线索 · 随结果导出'],
    [1.6, '无需再自己截图'],
  ];
  rows.forEach(([at, label], i) => {
    const rv = progress(local, t0 + at, 0.5);
    if (rv <= 0) return;
    const ry = y + 140 + i * 74 + 14 * (1 - rv);
    ctx.save(); ctx.globalAlpha *= rv;
    box(ctx, x + 44, ry - 26, 26, 26, 8, C.pale);
    text(ctx, '✓', x + 57, ry - 6, 18, C.blue, 700, 'center');
    text(ctx, label, x + 88, ry, p ? 30 : 28, C.body, 600);
    ctx.restore();
  });
  const btnU = progress(local, t0 + 2.6, 0.5);
  if (btnU > 0) {
    const bx = x + 44, by = y + rect[3] - 110;
    ctx.save(); ctx.globalAlpha *= btnU;
    box(ctx, bx, by, 220, 64, 14, C.blue);
    text(ctx, '一键导出', bx + 110, by + 42, 26, C.paper, 600, 'center');
    const pulse = progress(local, t0 + 3.1, 0.9);
    if (pulse > 0 && pulse < 1) {
      ctx.save(); ctx.globalAlpha *= (1 - pulse) * 0.7;
      box(ctx, bx - 8 * pulse, by - 8 * pulse, 220 + 16 * pulse, 64 + 16 * pulse, 18, null, C.blue, 2);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawConcurrencyAct(ctx, W, H, local, assets = {}, options = {}) {
  const t = clamp(local, 0, ACT_CONCURRENCY_SECONDS);
  const seq = concurrencyActSeqTime(t);
  ctx.save();
  drawConcurrencySequence(ctx, W, H, seq, assets, { audit: !!options.audit, frameTime: seq, film: true });
  reportCard(ctx, W, H, t);
  ctx.restore();
}
