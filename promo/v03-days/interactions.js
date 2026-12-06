// interactions.js — v02 光标、点击涟漪、局部放大、报文编辑打字动效、§ 插入标记。全部由 t 决定。
import { seg, lerp, clamp, ease, glide, tween, pulse, noise1, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';

const BLUE = '#2563EB';
const smooth = x => x * x * (3 - 2 * x);

// 光标路径（源截图坐标 1440×900）。入场即动；点击时刻与 timeline CUES 对齐。
export const INTERACTIONS = {
  intercept: {
    show: [75.4, 79.2],
    path: [[75.4, 1240, 780], [75.9, 960, 470], [76.2, 812, 320], [76.6, 832, 352],
           [77.9, 846, 354], [78.2, 1030, 600], [78.55, 1366, 812], [79.1, 1312, 840]],
    clicks: [{ t: 76.2, at: [812, 320], amp: 0.05 }, { t: 78.6, at: [1372, 812], amp: 0.055 }],
  },
  attack: {
    show: [139.6, 143.2],
    path: [[139.6, 1200, 700], [140.1, 1255, 300], [140.4, 1228, 84], [140.9, 1000, 212],
           [141.2, 878, 268], [142.9, 934, 300]],
    clicks: [{ t: 140.4, at: [1228, 84], amp: 0.05 }],
  },
};

/** 点击处的局部放大：返回 {at: 源坐标, m: 缩放}，窗口为预压→保持→回落。 */
export function focusAt(id, t) {
  const spec = INTERACTIONS[id];
  if (!spec) return null;
  let best = null;
  for (const c of spec.clicks) {
    const w = Math.min(smooth(seg(t, c.t - 0.15, c.t + 0.1)), 1 - smooth(seg(t, c.t + 0.8, c.t + 1.2)));
    if (w > 0.001) {
      const m = 1 + c.amp * w;
      if (!best || m > best.m) best = { at: c.at, m };
    }
  }
  return best;
}

function drawRipple(ctx, c, t, map, U) {
  const k = seg(t, c.t, c.t + 0.55);
  if (k <= 0 || k >= 1) return;
  const [x, y] = map(c.at[0], c.at[1]);
  ctx.save();
  ctx.strokeStyle = rgba(BLUE, 0.5 * (1 - k));
  ctx.lineWidth = 2.6 * U * (1 - k * 0.4);
  ctx.beginPath(); ctx.arc(x, y, lerp(7, 46, ease.outCubic(k)) * U, 0, TAU); ctx.stroke();
  const press = pulse(t, c.t, 0.16, 0.006);
  if (press > 0.01) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 30 * U);
    g.addColorStop(0, rgba('#60A5FA', 0.3 * Math.min(1, press)));
    g.addColorStop(1, 'rgba(96,165,250,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 30 * U, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export function drawPointer(ctx, id, t, map, U) {
  const spec = INTERACTIONS[id];
  if (!spec) return;
  const [s0, s1] = spec.show;
  if (t < s0 || t > s1) return;
  const a = Math.min(1, (t - s0) / 0.16, (s1 - t) / 0.22);
  const p = tween(t, spec.path.map(([tt, x, y]) => [tt, [x, y]]), glide);
  const jx = (noise1(t * 0.8 + 11, 5) - 0.5) * 3;
  const jy = (noise1(t * 0.7 + 23, 9) - 0.5) * 3;
  const [wx, wy] = map(p[0] + jx, p[1] + jy);
  let press = 0;
  for (const c of spec.clicks) {
    press = Math.max(press, pulse(t, c.t, 0.1, 0.008));
    drawRipple(ctx, c, t, map, U);
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  ctx.translate(wx, wy);
  const s = 1 - 0.15 * Math.min(1, press);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(15,23,42,0.35)';
  ctx.shadowBlur = 10 * U; ctx.shadowOffsetY = 3 * U;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(15,23,42,0.62)';
  ctx.lineWidth = 1.4 * U;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 26 * U);
  ctx.lineTo(6.3 * U, 20.2 * U);
  ctx.lineTo(10.2 * U, 28.8 * U);
  ctx.lineTo(14.0 * U, 27.1 * U);
  ctx.lineTo(10.3 * U, 18.7 * U);
  ctx.lineTo(18.4 * U, 18.5 * U);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ── 报文编辑：白底输入带 + 逐字录入 + 光标闪烁 ──
export const BANDS = {
  intercept: {
    rect: [736, 292, 664, 48], mono: true, size: 27, appear: 75.8,
    accent: true, typeStart: 76.2, typeEnd: 77.8,
    text: () => COPY.edit.request,
  },
};

export function drawBand(ctx, id, t, map, scale, U) {
  const b = BANDS[id];
  if (!b || t < b.appear) return;
  const e = b.text();
  const shown = clamp(Math.floor(seg(t, b.typeStart, b.typeEnd) * e.typed.length + 1e-6), 0, e.typed.length);
  const k = smooth(seg(t, b.appear, b.appear + 0.22));
  const [x, y] = map(b.rect[0], b.rect[1]);
  const [x2, y2] = map(b.rect[0] + b.rect[2], b.rect[1] + b.rect[3]);
  const w = x2 - x, h = y2 - y, r = (b.input ? 6 : 7) * U;
  const rr = (px, py, pw, ph, pr) => { ctx.beginPath(); ctx.roundRect(px, py, Math.max(0.01, pw), Math.max(0.01, ph), Math.min(pr, ph / 2)); };
  ctx.save();
  ctx.globalAlpha = 0.98 * k;
  ctx.shadowColor = 'rgba(15,23,42,0.18)';
  ctx.shadowBlur = 10 * U; ctx.shadowOffsetY = 3 * U;
  rr(x, y, w, h, r);
  ctx.fillStyle = b.input ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.97)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = b.input ? 'rgba(15,23,42,0.14)' : 'rgba(37,99,235,0.35)';
  ctx.lineWidth = Math.max(1, 1.2 * U);
  rr(x, y, w, h, r); ctx.stroke();
  if (b.accent) {
    ctx.fillStyle = rgba(BLUE, 0.9);
    rr(x + 3 * U, y + 6 * U, 3 * U, h - 12 * U, 2 * U); ctx.fill();
  }
  const fs = b.size * scale;
  ctx.font = b.mono ? `400 ${fs}px JetBrainsMono, Inter, monospace` : `400 ${fs}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const ty = y + h / 2 + fs * 0.04;
  let cx = x + (b.accent ? 14 : 13) * U;
  const prefix = e.prefix || '', suffix = e.suffix || '';
  ctx.fillStyle = '#111827';
  if (prefix) { ctx.fillText(prefix, cx, ty); cx += ctx.measureText(prefix).width; }
  ctx.fillStyle = BLUE;
  const typed = e.typed.slice(0, shown);
  if (typed) { ctx.fillText(typed, cx, ty); cx += ctx.measureText(typed).width; }
  ctx.fillStyle = '#111827';
  if (suffix) ctx.fillText(suffix, cx, ty);
  if ((t * 1.9) % 1 < 0.62) {
    ctx.fillStyle = rgba(BLUE, 0.9);
    ctx.fillRect(cx + 1.5 * U, ty - fs * 0.62, Math.max(1.4 * U, fs * 0.09), fs * 1.24);
  }
  ctx.restore();
}

/** 攻击页：点击 Add § 后在 URL 与参数处弹出 § 标记（两处错峰落定）。 */
export function drawMarkers(ctx, id, t, map, U) {
  if (id !== 'attack') return;
  [[1104, 126, 141.15], [988, 264, 141.55]].forEach(([sx, sy, at]) => {
    const k0 = seg(t, at, at + 0.5);
    if (k0 <= 0) return;
    const k = 1 - Math.exp(-6 * k0) * Math.cos(10 * k0);
    const [x, y] = map(sx, sy);
    ctx.save();
    ctx.globalAlpha = Math.min(1, k0 * 5);
    ctx.translate(x, y);
    const s = 0.6 + 0.4 * k;
    ctx.scale(s, s);
    ctx.font = `600 ${22 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(37,99,235,0.5)'; ctx.shadowBlur = 8 * U;
    ctx.fillStyle = BLUE;
    ctx.fillText('§', 0, 0);
    ctx.restore();
  });
}
