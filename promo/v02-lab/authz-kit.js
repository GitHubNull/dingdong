// authz-kit.js — 权限测试示意板（真实模块无现成截图，按 UI 结构抽象绘制，右上角标注「界面示意」）。
import { seg, clamp, ease, glide, spring, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { worldToScreen } from './scene-motion.js';

const INK = '#111827', BODY = '#374151', MUTE = '#6B7280', LINE = 'rgba(15,23,42,0.08)';
const RED = '#DC2626', GREEN = '#16A34A', YELLOW = '#FACC15', GRAY = '#6B7280';

export const STATE_COLOR = { '越权': RED, '安全': GREEN, '待确认': YELLOW, '错误': GRAY };

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}
const cut = (text, n) => (text.length > n ? text.slice(0, n - 1) + '…' : text);

function methodChip(ctx, x, y, method) {
  // 示意 UI 用可控色板：GET 应用蓝 / POST 天蓝（紫橙属禁色，不进入设计层）
  const col = method === 'POST' ? '#0EA5E9' : '#2563EB';
  ctx.font = '600 11px Inter, sans-serif';
  const w = Math.max(38, ctx.measureText(method).width + 16);
  rrP(ctx, x, y, w, 20, 5); ctx.fillStyle = rgba(col, 0.1); ctx.fill();
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(method, x + w / 2, y + 10.5);
}

/** 示意板整体。k = 入画 spring，t 驱动行/判决/色标的出现。 */
export function drawAuthzBoard(ctx, o) {
  const { cx, cy, w, t, U = 1, audit, cam, W = 1920, H = 1080 } = o;
  const h = w * 0.44, x = cx - w / 2, y = cy - h / 2;
  const A = COPY.authzBoard;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.16)'; ctx.shadowBlur = 36 * U; ctx.shadowOffsetY = 20 * U;
  rrP(ctx, x, y, w, h, 24 * U); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = LINE; ctx.lineWidth = 1.2; rrP(ctx, x, y, w, h, 24 * U); ctx.stroke();
  ctx.translate(x, y);
  const S = w / 1200; // 内部 1200×528 逻辑
  ctx.scale(S, S);
  const HH = 528;
  // 页眉
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 16px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = INK;
  ctx.fillText('权限测试 · 越权记录', 28, 30);
  // 界面示意角标
  rrP(ctx, 1082, 16, 90, 28, 14); ctx.fillStyle = 'rgba(107,114,128,0.1)'; ctx.fill();
  ctx.fillStyle = MUTE; ctx.font = '400 11px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(A.tag, 1127, 30);
  ctx.textAlign = 'left';
  // ── 左：基准报文 ──
  ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(A.baseTitle, 32, 68);
  rrP(ctx, 28, 84, 340, 336, 14); ctx.fillStyle = '#F8FAFC'; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 28, 84, 340, 336, 14); ctx.stroke();
  A.baseRows.forEach(([method, path], i) => {
    const ry = 104 + i * 62, on = seg(t, 72.0 + i * 0.12, 72.3 + i * 0.12);
    if (on <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, on * 1.5);
    methodChip(ctx, 44, ry, method);
    ctx.fillStyle = BODY; ctx.font = '400 12px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(cut(path, 26), 104, ry + 11);
    ctx.fillStyle = 'rgba(107,114,128,0.7)'; ctx.font = '400 10px Inter, NotoSansSC, sans-serif';
    ctx.fillText(`#${1001 + i * 37}`, 320, ry + 11);
    if (i < 4) { ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(44, ry + 34); ctx.lineTo(352, ry + 34); ctx.stroke(); }
    ctx.restore();
  });
  // ── 中：越权记录 ──
  ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(A.recordTitle, 396, 68);
  rrP(ctx, 392, 84, 372, 336, 14); ctx.fillStyle = '#F8FAFC'; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 392, 84, 372, 336, 14); ctx.stroke();
  A.recordRows.forEach(([method, path, state], i) => {
    const ry = 104 + i * 62, on = seg(t, 72.8 + i * 0.18, 73.1 + i * 0.18);
    if (on <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, on * 1.5);
    const col = STATE_COLOR[state];
    methodChip(ctx, 408, ry, method);
    ctx.fillStyle = BODY; ctx.font = '400 11.5px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(cut(path, 24), 468, ry + 11);
    const cw = ctx.measureText(state).width + 18;
    rrP(ctx, 744 - cw, ry + 2, cw, 18, 4); ctx.fillStyle = rgba(col, state === '待确认' ? 0.22 : 0.12); ctx.fill();
    ctx.fillStyle = state === '待确认' ? '#8A6D00' : col;
    ctx.font = '600 10.5px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state, 744 - cw / 2, ry + 11.5);
    if (i < 4) { ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(408, ry + 34); ctx.lineTo(748, ry + 34); ctx.stroke(); }
    ctx.restore();
  });
  // ── 右：三层判决 ──
  ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(A.verdictTitle, 800, 68);
  rrP(ctx, 796, 84, 376, 336, 14); ctx.fillStyle = '#F8FAFC'; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 796, 84, 376, 336, 14); ctx.stroke();
  A.layers.forEach((label, i) => {
    const ry = 120 + i * 92, at = [76.9, 77.4, 77.9][i];
    const on = spring(t - at, { freq: 2.6, damp: 0.7 });
    ctx.save();
    rrP(ctx, 812, ry - 26, 344, 64, 10); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = 'rgba(37,99,235,0.25)'; ctx.lineWidth = 1; rrP(ctx, 812, ry - 26, 344, 64, 10); ctx.stroke();
    // 勾
    const cx0 = 838, cy0 = ry + 6;
    ctx.fillStyle = on > 0.4 ? rgba('#2563EB', 0.14) : 'rgba(15,23,42,0.06)';
    ctx.beginPath(); ctx.arc(cx0, cy0, 12, 0, TAU); ctx.fill();
    if (on > 0.4) {
      ctx.strokeStyle = '#2563EB'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx0 - 5, cy0); ctx.lineTo(cx0 - 1, cy0 + 4.5); ctx.lineTo(cx0 + 6, cy0 - 5); ctx.stroke();
    }
    ctx.fillStyle = INK; ctx.font = '600 13px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, 862, ry - 4);
    ctx.fillStyle = MUTE; ctx.font = '400 10.5px Inter, NotoSansSC, sans-serif';
    ctx.fillText(i === 2 ? '0.90 阈值' : i === 1 ? 'AND / OR 条件' : '专项检查', 862, ry + 16);
    ctx.restore();
  });
  // ── 底：报告导出 ──
  ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(A.reportTitle, 32, 456);
  A.reportTags.forEach((tag, i) => {
    const bx = 132 + i * 76;
    rrP(ctx, bx, 442, 66, 26, 13); ctx.fillStyle = rgba('#2563EB', 0.08); ctx.fill();
    ctx.strokeStyle = rgba('#2563EB', 0.35); ctx.lineWidth = 1; rrP(ctx, bx, 442, 66, 26, 13); ctx.stroke();
    ctx.fillStyle = '#2563EB'; ctx.font = '600 11px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(tag, bx + 33, 456);
  });
  ctx.restore();
}
