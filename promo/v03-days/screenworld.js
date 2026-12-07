// screenworld.js — v03 屏幕世界：深色桌面、任务栏（时钟 + 距交付倒计时 + 模块金点）、
// 通用窗口 chrome、通知 toast、时间章、桌面便签。灰阶锁冷色（h≈205–225），金色只用于模块仪式。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { STICKY } from './timeline.js';
import { GOLD } from './fx-lab.js';

export const STICKY_BOX = { x: 36, y: 752, w: 600 };

/** 桌面便签「不想再忍的事」：每幕解决后落一行、打金勾；w 可放大做终场特写。 */
export function drawSticky(ctx, o) {
  const { x, y, w, t, U = 1, alpha = 1 } = o;
  if (alpha <= 0.002) return;
  const s = w / 600, h = 248 * s;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.008);
  ctx.translate(-(x + w / 2), -(y + h / 2));
  // 纸面
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 34 * U * s; ctx.shadowOffsetY = 14 * U * s;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6 * s); ctx.fillStyle = '#F2EDE1'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 5.5 * s); ctx.stroke();
  ctx.strokeStyle = 'rgba(17,24,39,0.10)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6 * s); ctx.stroke();
  // 顶部胶带
  ctx.save();
  ctx.translate(x + w / 2, y + 2 * s); ctx.rotate(0.012);
  ctx.fillStyle = 'rgba(201,164,92,0.30)'; ctx.fillRect(-46 * s, -9 * s, 92 * s, 18 * s);
  ctx.restore();
  // 标题 + 进度
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${21 * s}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#2F2B25';
  ctx.fillText(COPY.sticky.title, x + 24 * s, y + 34 * s);
  const done = STICKY.filter(it => t >= it.at + 0.45).length;
  ctx.textAlign = 'right';
  ctx.font = `600 ${13 * s}px Inter, sans-serif`; ctx.fillStyle = 'rgba(138,109,59,0.95)';
  ctx.fillText(`${done} / ${STICKY.length}`, x + w - 24 * s, y + 34 * s);
  ctx.strokeStyle = 'rgba(47,43,37,0.14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 24 * s, y + 50 * s); ctx.lineTo(x + w - 24 * s, y + 50 * s); ctx.stroke();
  // 八行
  STICKY.forEach((it, i) => {
    const ly = y + 72 * s + i * 21.5 * s;
    const k = spring(t - it.at, { freq: 3.0, damp: 0.72 });
    const cx0 = x + 36 * s;
    // 勾选框
    ctx.strokeStyle = k > 0.01 ? rgba(GOLD, 0.9) : 'rgba(47,43,37,0.25)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.roundRect(cx0 - 7 * s, ly - 7 * s, 14 * s, 14 * s, 3.5 * s); ctx.stroke();
    if (t >= it.at + 0.45) {
      const ck = seg(t, it.at + 0.45, it.at + 0.75);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx0 - 4.5 * s, ly);
      ctx.lineTo(cx0 - 1 * s, ly + 3.8 * s);
      const ex = cx0 + 5.5 * s, ey = ly - 4.2 * s, kk = ease.outCubic(clamp(ck));
      ctx.lineTo(lerp(cx0 - 1 * s, ex, kk), lerp(ly + 3.8 * s, ey, kk));
      ctx.stroke();
    }
    if (k <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.6);
    ctx.font = `400 ${16 * s}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#2F2B25';
    ctx.textAlign = 'left';
    ctx.fillText(it.text, cx0 + 14 * s, ly + (1 - k) * 4 * s);
    // 落笔金线
    const wk = seg(t, it.at, it.at + 0.42);
    if (wk > 0 && wk < 1) {
      const tw = ctx.measureText(it.text).width;
      ctx.strokeStyle = rgba(GOLD, 0.7 * (1 - wk));
      ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(cx0 + 14 * s, ly + 9 * s); ctx.lineTo(cx0 + 14 * s + tw * wk, ly + 9 * s); ctx.stroke();
    }
    ctx.restore();
  });
  // 全部解决后的金章
  const allAt = STICKY.length ? STICKY[STICKY.length - 1].at + 1.1 : Infinity;
  const sk = spring(t - allAt, { freq: 2.4, damp: 0.62 });
  if (sk > 0.002) {
    ctx.save();
    ctx.translate(x + w - 92 * s, y + h - 34 * s);
    ctx.rotate(-0.16);
    ctx.scale(1.4 - 0.4 * sk, 1.4 - 0.4 * sk);
    ctx.globalAlpha = Math.min(1, sk) * 0.9;
    ctx.strokeStyle = rgba(GOLD, 0.92); ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.roundRect(-62 * s, -16 * s, 124 * s, 32 * s, 6 * s); ctx.stroke();
    ctx.fillStyle = rgba(GOLD, 0.92); ctx.font = `600 ${17 * s}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(COPY.sticky.done, 0, 1 * s);
    ctx.restore();
  }
  ctx.restore();
}


export const DARK = {
  bg0: '#05070A', bg1: '#0B0F14', win: '#111720', bar: '#161E28', line: '#1E2733', edge: '#2A3442',
  txt: '#E7EBF1', sub: '#A3ADBB', mute: '#6E7A89',
  blue: '#3B82F6', blue2: '#60A5FA', green: '#3FBF8F', red: '#E5484D', yellow: '#FACC15',
};

const TONES = {
  day:      { g1: 'rgba(59,130,246,0.10)', g2: 'rgba(96,165,250,0.06)', base: '#0B0F14' },
  dusk:     { g1: 'rgba(99,102,241,0.12)', g2: 'rgba(59,130,246,0.05)', base: '#0A0D13' },
  night:    { g1: 'rgba(37,99,235,0.06)', g2: 'rgba(30,64,175,0.04)', base: '#05070A' },
  dawn:     { g1: 'rgba(34,211,238,0.07)', g2: 'rgba(59,130,246,0.06)', base: '#070B10' },
  morning:  { g1: 'rgba(59,130,246,0.13)', g2: 'rgba(147,197,253,0.07)', base: '#0C1118' },
};

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

export function drawWallpaper(ctx, W, H, t, tone = 'day') {
  const T = TONES[tone] || TONES.day;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, T.base);
  g.addColorStop(1, '#030406');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const [bx, by, col, a] of [[0.2, 0.24, T.g1, 1], [0.82, 0.7, T.g2, 0.9]]) {
    const cx = W * bx, cy = H * by, r = Math.max(W, H) * 0.5;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.globalAlpha = a; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(231,235,241,0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function bellGlyph(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-11, 8);
  ctx.bezierCurveTo(-11, -10, -6, -16, 0, -16);
  ctx.bezierCurveTo(6, -16, 11, -10, 11, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(-14, 8, 28, 3.2);
  ctx.beginPath(); ctx.arc(0, 15, 3.2, 0, TAU); ctx.fill();
  ctx.restore();
}

/** 任务栏：左侧图标 + 叮咚 tab 计数（模块金点）；右侧时钟 + 距交付倒计时。 */
export function drawTaskbar(ctx, W, H, t, { clock, left, done }) {
  const y = H - 64;
  ctx.save();
  ctx.fillStyle = 'rgba(11,15,20,0.94)';
  ctx.fillRect(0, y, W, 64);
  ctx.strokeStyle = 'rgba(231,235,241,0.06)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
  // 开始点
  ctx.fillStyle = DARK.sub;
  for (let i = 0; i < 4; i++) {
    const gx = 30 + (i % 2) * 10, gy = y + 26 + Math.floor(i / 2) * 10;
    ctx.fillRect(gx, gy, 7, 7);
  }
  // 聊天图标
  rrP(ctx, 84, y + 18, 28, 24, 6); ctx.fillStyle = 'rgba(231,235,241,0.16)'; ctx.fill();
  ctx.fillStyle = 'rgba(231,235,241,0.5)';
  ctx.fillRect(90, y + 26, 16, 2); ctx.fillRect(90, y + 31, 11, 2);
  // 叮咚图标 + tab 计数
  const gx = 140;
  rrP(ctx, gx, y + 14, 36, 36, 9); ctx.fillStyle = 'rgba(201,164,92,0.14)'; ctx.fill();
  bellGlyph(ctx, gx + 18, y + 31, 0.9, rgba(GOLD, 0.9));
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 15px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = DARK.txt;
  ctx.fillText(`${COPY.os.tabCount} · ${done}`, gx + 46, y + 26);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < done ? rgba(GOLD, 0.95) : 'rgba(231,235,241,0.14)';
    ctx.beginPath(); ctx.arc(gx + 47 + i * 9, y + 42, 2.6, 0, TAU); ctx.fill();
  }
  // 右侧：时钟 + 倒计时
  ctx.textAlign = 'right';
  ctx.font = '600 20px Inter, sans-serif'; ctx.fillStyle = DARK.txt;
  ctx.fillText(clock, W - 24, y + 24);
  ctx.font = '400 13px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = DARK.mute;
  ctx.fillText(`${COPY.os.clock} ${left}`, W - 24, y + 45);
  ctx.restore();
}

/** 通用窗口 chrome（深色）。返回内容区矩形。k = 开关 spring。 */
export function winFrame(ctx, o) {
  const { x, y, w, h, title, tabs, active = 0, U = 1, k = 1, accent = DARK.blue } = o;
  if (k <= 0.002) return null;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(0.94 + 0.06 * k, 0.94 + 0.06 * k);
  ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 40 * U; ctx.shadowOffsetY = 20 * U;
  rrP(ctx, x, y, w, h, 16 * U); ctx.fillStyle = DARK.win; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(231,235,241,0.10)'; ctx.lineWidth = 1.2 * U;
  rrP(ctx, x, y, w, h, 16 * U); ctx.stroke();
  // 标题栏
  ctx.save();
  rrP(ctx, x, y, w, h, 16 * U); ctx.clip();
  ctx.fillStyle = DARK.bar; ctx.fillRect(x, y, w, 46 * U);
  ctx.fillStyle = accent; ctx.fillRect(x, y, 4 * U, 46 * U);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(231,235,241,0.22)';
    ctx.beginPath(); ctx.arc(x + (26 + i * 18) * U, y + 23 * U, 5 * U, 0, TAU); ctx.fill();
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${17 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
  ctx.fillText(title, x + 84 * U, y + 23 * U);
  let cy = y + 46 * U;
  // 可选页签
  if (tabs && tabs.length) {
    ctx.fillStyle = 'rgba(231,235,241,0.04)'; ctx.fillRect(x, cy, w, 40 * U);
    let tx = x + 16 * U;
    tabs.forEach((label, i) => {
      ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
      const tw = ctx.measureText(label).width + 30 * U;
      if (i === active) {
        ctx.fillStyle = 'rgba(59,130,246,0.16)';
        rrP(ctx, tx, cy + 6 * U, tw, 28 * U, 14 * U); ctx.fill();
        ctx.fillStyle = DARK.blue2;
      } else ctx.fillStyle = DARK.mute;
      ctx.textAlign = 'left';
      ctx.fillText(label, tx + 15 * U, cy + 20 * U);
      tx += tw + 8 * U;
    });
    cy += 40 * U;
  }
  ctx.restore();
  return { x: x + 12 * U, y: cy + 10 * U, w: w - 24 * U, h: y + h - cy - 22 * U };
}

/** 通知 toast（右上，spring 滑入，由外部按时间驱动 k）。 */
export function drawToast(ctx, o) {
  const { x, y, title, text, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.translate(x, y + (1 - spring(k, { freq: 2.4, damp: 0.8 })) * -30 * U);
  ctx.globalAlpha = Math.min(1, k * 1.6);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 10 * U;
  rrP(ctx, -220 * U, 0, 440 * U, 78 * U, 14 * U); ctx.fillStyle = DARK.bar; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(231,235,241,0.12)'; ctx.lineWidth = 1;
  rrP(ctx, -220 * U, 0, 440 * U, 78 * U, 14 * U); ctx.stroke();
  ctx.fillStyle = 'rgba(59,130,246,0.18)';
  rrP(ctx, -204 * U, 20 * U, 38 * U, 38 * U, 10 * U); ctx.fill();
  bellGlyph(ctx, -185 * U, 40 * U, 0.62, DARK.blue2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
  ctx.fillText(title, -152 * U, 28 * U);
  ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.sub;
  ctx.fillText(text, -152 * U, 52 * U);
  ctx.restore();
}

/** 时间章：顶部居中的「10:47 · 第 1 忍」胶囊，幕首pop入、4s 后淡出。 */
export function drawTimeBadge(ctx, o) {
  const { x, y, clock, label, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.translate(x, y + (1 - spring(k, { freq: 2.6, damp: 0.7 })) * 16 * U);
  ctx.globalAlpha = Math.min(1, k * 1.6);
  ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`;
  const tw = ctx.measureText(`${clock} · ${label}`).width + 56 * U;
  rrP(ctx, -tw / 2, -20 * U, tw, 40 * U, 20 * U);
  ctx.fillStyle = 'rgba(17,23,32,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.14)'; ctx.lineWidth = 1;
  rrP(ctx, -tw / 2, -20 * U, tw, 40 * U, 20 * U); ctx.stroke();
  ctx.fillStyle = DARK.blue2;
  ctx.beginPath(); ctx.arc(-tw / 2 + 20 * U, 0, 4 * U, 0, TAU); ctx.fill();
  ctx.fillStyle = DARK.txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${clock} · ${label}`, -tw / 2 + 32 * U, 1 * U);
  ctx.restore();
}
