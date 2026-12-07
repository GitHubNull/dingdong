// product-kit.js — 屏幕剧里的产品/工具视窗小件：截图卡 + 深色窗眉、终端、手机历史列表、
// Hammer 实时面板、Burp 抽象道具（不保存工程弹窗 / 拦截等待 / Intruder 限速）。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { GOLD } from './fx-lab.js';
import { DARK } from './screenworld.js';
import { shotCard } from './scene-kit.js';

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

/** 截图产品卡 + 深色窗眉（标题 + 已累积的模块页签）。 */
export function productFrame(ctx, o) {
  const { cx, cy, w, title, tabs = [], active = 0, img, crop, t, id, rings, frost, cam, audit, W, H, U = 1 } = o;
  const ch = (w * crop[3]) / crop[2];
  const barH = 46 * U;
  const bx = cx - w / 2, by = cy - ch / 2 - barH - 10 * U;
  // 窗眉
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 20 * U; ctx.shadowOffsetY = 8 * U;
  rrP(ctx, bx, by, w, barH, 12 * U); ctx.fillStyle = DARK.bar; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(231,235,241,0.10)'; ctx.lineWidth = 1;
  rrP(ctx, bx, by, w, barH, 12 * U); ctx.stroke();
  ctx.fillStyle = DARK.blue; ctx.fillRect(bx, by, 4 * U, barH);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
  ctx.fillText(title, bx + 18 * U, by + barH / 2);
  let tx = bx + 18 * U + ctx.measureText(title).width + 26 * U;
  tabs.forEach((label, i) => {
    ctx.font = `600 ${13 * U}px Inter, NotoSansSC, sans-serif`;
    const tw = ctx.measureText(label).width + 24 * U;
    if (tx + tw > bx + w - 20 * U) return;
    ctx.fillStyle = i === active ? 'rgba(59,130,246,0.22)' : 'rgba(231,235,241,0.06)';
    rrP(ctx, tx, by + 9 * U, tw, 28 * U, 14 * U); ctx.fill();
    ctx.fillStyle = i === active ? DARK.blue2 : DARK.mute;
    ctx.textAlign = 'left';
    ctx.fillText(label, tx + 12 * U, by + barH / 2);
    tx += tw + 6 * U;
  });
  ctx.restore();
  // 截图玻璃卡
  shotCard(ctx, { img, crop, cx, cy, w, t, cam, W, H, frost, audit, U, id, rings, pad: 10 });
}

/** 深色终端窗内容：title 行 + 逐行输出 + 命令逐字。 */
export function drawTerminal(ctx, o) {
  const { x, y, w, h, t, U = 1, lines } = o;
  rrP(ctx, x, y, w, h, 12 * U); ctx.fillStyle = '#070A0F'; ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.08)'; ctx.lineWidth = 1; rrP(ctx, x, y, w, h, 12 * U); ctx.stroke();
  ctx.save();
  rrP(ctx, x, y, w, h, 12 * U); ctx.clip();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const k = glide(seg(t, line.at, line.at + 0.3));
    if (k <= 0) return;
    const ly = y + 34 * U + i * 40 * U;
    ctx.globalAlpha = k;
    ctx.font = `400 ${17 * U}px JetBrainsMono, monospace`;
    ctx.fillStyle = line.dim ? DARK.mute : line.err ? DARK.red : line.ok ? DARK.green : DARK.txt;
    let text = line.text;
    if (line.typed && line.typed > 0) text = text.slice(0, Math.floor(text.length * clamp((t - line.at) / line.typed)));
    ctx.fillText((line.prompt ? 'PS> ' : '') + text, x + 22 * U, ly);
    if (line.cursor && (t * 2) % 1 < 0.6) {
      const cw = ctx.measureText((line.prompt ? 'PS> ' : '') + text).width;
      ctx.fillStyle = DARK.txt;
      ctx.fillRect(x + 22 * U + cw + 4 * U, ly - 9 * U, 10 * U, 18 * U);
    }
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

/**
 * 手机请求流入桌面历史的列表（深色）。
 * newRows: [{method,path,at}] 实时新增行（带蓝色扫光）。
 */
export function drawHistoryList(ctx, o) {
  const { x, y, w, h, t, U = 1, rows, newRows = [], title } = o;
  rrP(ctx, x, y, w, h, 14 * U); ctx.fillStyle = '#0E131A'; ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.08)'; ctx.lineWidth = 1; rrP(ctx, x, y, w, h, 14 * U); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.mute;
  ctx.fillText(title, x + 22 * U, y + 26 * U);
  let ly = y + 58 * U;
  // 实时新行（固定三槽位）
  newRows.forEach((r, i) => {
    const k = glide(seg(t, r.at, r.at + 0.3));
    if (k <= 0) return;
    const ry = ly + i * 46 * U - (1 - k) * 22 * U;
    const p = pulse(t, r.at + 0.04, 0.45);
    if (p > 0.02) { ctx.fillStyle = rgba(DARK.blue, 0.10 * Math.min(1, p)); ctx.fillRect(x + 10 * U, ry - 16 * U, w - 20 * U, 36 * U); }
    methodPill(ctx, x + 22 * U, ry - 11 * U, r.method, U);
    ctx.fillStyle = DARK.txt; ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(r.path, x + 96 * U, ry);
    ctx.fillStyle = DARK.green; ctx.font = `600 ${13 * U}px Inter, sans-serif`; ctx.textAlign = 'right';
    ctx.fillText('200', x + w - 22 * U, ry);
    ctx.textAlign = 'left';
  });
  const base = ly + newRows.length * 46 * U + 8 * U;
  rows.forEach((r, i) => {
    const ry = base + i * 44 * U;
    if (ry > y + h - 20 * U) return;
    methodPill(ctx, x + 22 * U, ry - 11 * U, r.method, U);
    ctx.fillStyle = DARK.sub; ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(r.path, x + 96 * U, ry);
    ctx.fillStyle = r.status === '302' ? DARK.yellow : DARK.green;
    ctx.font = `600 ${13 * U}px Inter, sans-serif`; ctx.textAlign = 'right';
    ctx.fillText(r.status, x + w - 22 * U, ry);
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(231,235,241,0.05)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 22 * U, ry + 22 * U); ctx.lineTo(x + w - 22 * U, ry + 22 * U); ctx.stroke();
  });
}

function methodPill(ctx, x, y, method, U) {
  const col = method === 'POST' ? '#0EA5E9' : DARK.blue;
  ctx.font = `600 ${11 * U}px Inter, sans-serif`;
  const w = Math.max(42 * U, ctx.measureText(method).width + 18 * U);
  rrP(ctx, x, y, w, 22 * U, 5 * U); ctx.fillStyle = rgba('#3B82F6', 0.16); ctx.fill();
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(method, x + w / 2, y + 11.5 * U);
  ctx.textAlign = 'left';
}

/** Hammer 实时面板（深色）：VU 仪表 + RPS + 折线 + 结果行。 */
export function drawHammerPanel(ctx, o) {
  const { x, y, w, h, t, t0 = 222, U = 1, appear = 1 } = o;
  if (appear <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, appear * 1.5);
  rrP(ctx, x, y, w, h, 14 * U); ctx.fillStyle = '#0E131A'; ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.08)'; ctx.lineWidth = 1; rrP(ctx, x, y, w, h, 14 * U); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.mute;
  ctx.fillText(COPY.acts.hammer.terminal ? '实时结果 · VU 并发' : '', x + 24 * U, y + 28 * U);
  const gx = x + w * 0.28, gy = y + h * 0.44, r = Math.min(w, h) * 0.22;
  ctx.strokeStyle = 'rgba(231,235,241,0.10)'; ctx.lineWidth = 10 * U; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  const load = clamp(0.6 + 0.32 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 5.3));
  const g = ctx.createLinearGradient(gx - r, 0, gx + r, 0);
  g.addColorStop(0, '#2563EB'); g.addColorStop(1, '#60A5FA');
  ctx.strokeStyle = g;
  ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * load)); ctx.stroke();
  const ang = Math.PI * (1.15 + 0.7 * load);
  ctx.strokeStyle = DARK.txt; ctx.lineWidth = 3 * U;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ang) * (r - 14 * U), gy + Math.sin(ang) * (r - 14 * U)); ctx.stroke();
  ctx.fillStyle = DARK.txt;
  ctx.beginPath(); ctx.arc(gx, gy, 6 * U, 0, TAU); ctx.fill();
  ctx.textAlign = 'center'; ctx.font = `600 ${34 * U}px Inter, sans-serif`;
  ctx.fillText(`${Math.round(900 + Math.max(0, t - t0) * 60)} RPS`, gx, gy + 54 * U);
  // 折线
  const lx = x + w * 0.52, ly0 = y + 60 * U, lw = w * 0.42, lh = h * 0.42;
  ctx.strokeStyle = 'rgba(96,165,250,0.9)'; ctx.lineWidth = 2.4 * U; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const px = lx + (i / 24) * lw;
    const py = ly0 + lh - (0.3 + 0.55 * clamp(Math.max(0, t - t0) / 10) * (0.6 + 0.4 * hash(i, 7))) * lh;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();
  // 结果行
  const rows = ['GET /api/products', 'GET /api/bench?bytes=1024', 'POST /api/orders'];
  rows.forEach((label, i) => {
    const ry = y + h - 132 * U + i * 38 * U;
    ctx.textAlign = 'left'; ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.sub;
    ctx.fillText(label, x + 24 * U, ry);
    ctx.fillStyle = 'rgba(63,191,143,0.16)';
    rrP(ctx, x + w - 130 * U, ry - 11 * U, 46 * U, 22 * U, 11 * U); ctx.fill();
    ctx.fillStyle = DARK.green; ctx.font = `600 ${11 * U}px Inter, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('200', x + w - 107 * U, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = DARK.mute; ctx.font = `400 ${11 * U}px Inter, sans-serif`;
    ctx.fillText(`${(3 + hash(i, Math.floor(t)) * 20).toFixed(1)} ms`, x + w - 24 * U, ry);
  });
  ctx.restore();
}

/** Burp 抽象道具：不保存工程弹窗（灰窗内模态）。 */
export function burpDialog(ctx, o) {
  const { cx, cy, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  const s = 1.3 - 0.3 * k;
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 14 * U;
  rrP(ctx, -230 * U, -100 * U, 460 * U, 200 * U, 14 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(55,65,81,0.3)'; ctx.lineWidth = 1.4 * U;
  rrP(ctx, -230 * U, -100 * U, 460 * U, 200 * U, 14 * U); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${18 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#374151';
  ctx.fillText(COPY.burp.noSaveTitle, -200 * U, -62 * U);
  ctx.font = `400 ${20 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#111827';
  ctx.fillText(COPY.burp.noSaveBody, -200 * U, -14 * U);
  rrP(ctx, 96 * U, 48 * U, 112 * U, 38 * U, 8 * U); ctx.fillStyle = '#D1D5DB'; ctx.fill();
  ctx.fillStyle = '#111827'; ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(COPY.burp.noSaveOk, 152 * U, 68 * U);
  ctx.restore();
}

/** Burp 抽象道具：拦截等待（请求挂起 + Forward 空转）。 */
export function burpIntercept(ctx, o) {
  const { x, y, w, h, t, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  rrP(ctx, x, y, w, h, 12 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
  ctx.strokeStyle = 'rgba(55,65,81,0.28)'; ctx.lineWidth = 1.2 * U; rrP(ctx, x, y, w, h, 12 * U); ctx.stroke();
  ctx.fillStyle = '#3C4043'; ctx.fillRect(x, y, w, 38 * U);
  ctx.fillStyle = '#F1F3F4'; ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(COPY.burp.interceptTitle, x + 16 * U, y + 20 * U);
  // 挂起的请求行
  const rows = ['POST /api/orders', 'GET /api/products/phones-aurora-x1', 'GET /api/orders/GD20261206-…'];
  rows.forEach((r, i) => {
    const ry = y + 64 * U + i * 40 * U;
    ctx.fillStyle = 'rgba(55,65,81,0.1)';
    rrP(ctx, x + 16 * U, ry - 12 * U, w - 32 * U, 28 * U, 6 * U); ctx.fill();
    ctx.fillStyle = '#374151'; ctx.font = `400 ${14 * U}px Inter, sans-serif`;
    ctx.fillText(r, x + 30 * U, ry + 2 * U);
  });
  // Forward 按钮（空转：光标悬停，按钮脉冲）
  const bw = 120 * U, bh = 40 * U, bx = x + 16 * U, by = y + h - 62 * U;
  const p = 0.5 + 0.5 * Math.sin(t * 3.2);
  rrP(ctx, bx, by, bw, bh, 8 * U);
  ctx.fillStyle = `rgba(59,130,246,${0.25 + 0.25 * p})`; ctx.fill();
  ctx.strokeStyle = 'rgba(55,65,81,0.3)'; ctx.lineWidth = 1; rrP(ctx, bx, by, bw, bh, 8 * U); ctx.stroke();
  ctx.fillStyle = '#111827'; ctx.font = `600 ${15 * U}px Inter, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(COPY.burp.forward, bx + bw / 2, by + bh / 2);
  ctx.textAlign = 'left'; ctx.fillStyle = '#6B7280'; ctx.font = `400 ${13 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.fillText(COPY.burp.waiting, bx + bw + 16 * U, by + bh / 2);
  ctx.restore();
}

/** Burp 抽象道具：Intruder 限速（一格一格 + 升级提示）。 */
export function burpIntruder(ctx, o) {
  const { x, y, w, h, t, t0 = 0, k, U = 1 } = o;
  if (k <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  rrP(ctx, x, y, w, h, 12 * U); ctx.fillStyle = '#F3F4F6'; ctx.fill();
  ctx.strokeStyle = 'rgba(55,65,81,0.28)'; ctx.lineWidth = 1.2 * U; rrP(ctx, x, y, w, h, 12 * U); ctx.stroke();
  ctx.fillStyle = '#3C4043'; ctx.fillRect(x, y, w, 38 * U);
  ctx.fillStyle = '#F1F3F4'; ctx.font = `600 ${15 * U}px Inter, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Intruder', x + 16 * U, y + 20 * U);
  // 限速徽章
  rrP(ctx, x + w - 100 * U, y + 9 * U, 84 * U, 22 * U, 11 * U);
  ctx.fillStyle = 'rgba(220,38,38,0.14)'; ctx.fill();
  ctx.fillStyle = '#B91C1C'; ctx.font = `600 ${12 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(COPY.burp.throttle, x + w - 58 * U, y + 20 * U);
  // 一格一格的进度
  const done = Math.floor(clamp((t - t0) / 4.5) * 10);
  for (let i = 0; i < 12; i++) {
    const gx = x + 22 * U + (i % 6) * ((w - 60 * U) / 6), gy = y + 70 * U + Math.floor(i / 6) * 46 * U;
    rrP(ctx, gx, gy, (w - 80 * U) / 6, 30 * U, 6 * U);
    ctx.fillStyle = i < done ? 'rgba(59,130,246,0.22)' : 'rgba(55,65,81,0.08)'; ctx.fill();
    if (i < done) {
      ctx.fillStyle = '#2563EB'; ctx.font = `600 ${12 * U}px Inter, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('200', gx + ((w - 80 * U) / 12), gy + 15.5 * U);
    }
  }
  // 升级提示
  rrP(ctx, x + 22 * U, y + h - 62 * U, 210 * U, 40 * U, 10 * U);
  ctx.fillStyle = 'rgba(220,38,38,0.10)'; ctx.fill();
  ctx.fillStyle = '#B91C1C'; ctx.font = `600 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'left';
  ctx.fillText(COPY.burp.upgrade, x + 38 * U, y + h - 42 * U);
  ctx.restore();
}
