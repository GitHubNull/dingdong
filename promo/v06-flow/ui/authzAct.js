import { C, background, box, text, line, dot, shadow, progress, lerp, clamp } from '../primitives.js';
import { drawAuthzSequence } from './authzSequence.js';

export const ACT_AUTHZ_SECONDS = 35.15;
export const BATCH_END = 10.2;

const SEGMENTS = [
  [BATCH_END, 15.6, 0, 2.35],
  [15.6, 16.6, 2.35, 2.35],
  [16.6, 21.4, 2.35, 4.4],
  [21.4, 25.0, 4.4, 5.45],
  [25.0, 27.5, 5.45, 6.4],
  [27.5, ACT_AUTHZ_SECONDS, 6.4, 6.4],
];

export function authzActSeqTime(local) {
  const t = clamp(local, 0, ACT_AUTHZ_SECONDS);
  if (t <= BATCH_END) return 0;
  for (const [l0, l1, s0, s1] of SEGMENTS) {
    if (t < l1 || l1 === ACT_AUTHZ_SECONDS) {
      const u = clamp((t - l0) / (l1 - l0), 0, 1);
      return clamp(lerp(s0, s1, u), 0, 8);
    }
  }
  return 6.4;
}

const ROWS = [
  'GET    /api/orders/{id}',
  'PUT    /api/users/{id}/role',
  'GET    /api/reports/{id}',
  'POST   /api/export',
  'GET    /api/admin/keys',
  'DELETE /api/comments/{id}',
  'GET    /api/billing/invoices',
];
const CHIPS = ['未授权', '水平', '垂直', '细分'];

function layout(p) {
  if (p) return {
    p: true, board: [54, 470, 972, 1180], headY: 545, rowTop: 605, rowH: 128,
    rowX: 100, chipX: 100, chipY: 52, chipW: 118, chipGap: 132, chipH: 46, chipSize: 21,
    endSize: 27, statusLine: 1552, titleY: 366, footY: 1665, size: 30,
  };
  return {
    p: false, board: [80, 250, 1760, 700], headY: 318, rowTop: 360, rowH: 74,
    rowX: 126, chipX: 700, chipY: 15, chipW: 110, chipGap: 130, chipH: 44, chipSize: 20,
    endSize: 26, statusLine: 912, titleY: 156, footY: 1038, size: 30,
  };
}

function header(ctx, g, assets) {
  const x = g.p ? 64 : 90, y = g.p ? 285 : 78;
  if (assets.logo) ctx.drawImage(assets.logo, x, y - 38, 48, 48);
  text(ctx, '叮咚 / 权限测试', x + (assets.logo ? 66 : 0), y, g.size, C.body, 600);
  text(ctx, '大批接口，逐条手测。', x, g.titleY, g.p ? 54 : 64, C.ink, 700);
  text(ctx, '未授权 · 水平 · 垂直 · 细分权限，逐个接口核对', x, g.titleY + (g.p ? 62 : 60), g.p ? 28 : 28, C.muted);
}

function counterAt(local) {
  let done = 0;
  for (let r = 0; r < ROWS.length; r++) {
    const t = 1.6 + r * 1.35;
    for (let c = 0; c < 4; c++) if (local >= t - 0.7 + c * 0.16) done++;
  }
  return done;
}

function batchScene(ctx, W, H, local, assets) {
  const g = layout(H > W);
  background(ctx, W, H);
  header(ctx, g, assets);
  shadow(ctx, () => box(ctx, ...g.board, 24, C.paper, C.line, 2));
  text(ctx, g.p ? '接口 / 四类权限' : '接口', g.rowX, g.headY, g.size - 4, C.muted, 500, 'left', true);
  if (!g.p) CHIPS.forEach((label, c) => text(ctx, label, g.chipX + c * g.chipGap + g.chipW / 2, g.headY, g.size - 4, C.muted, 500, 'center'));
  text(ctx, '状态', g.p ? 880 : 1580, g.headY, g.size - 4, C.muted, 500, 'right');
  const activeRow = clamp(Math.floor((local - 0.9) / 1.35), 0, ROWS.length - 1);
  ROWS.forEach((endpoint, r) => {
    const top = g.rowTop + r * g.rowH;
    const tDone = 1.6 + r * 1.35;
    const started = local >= tDone - 0.7;
    if (r > 0) line(ctx, [[g.board[0] + 24, top], [g.board[0] + g.board[2] - 24, top]], C.line, 1);
    text(ctx, endpoint, g.rowX, top + (g.p ? 42 : 46), g.endSize, started ? C.ink : C.muted, started ? 600 : 400, 'left', true);
    const checked = CHIPS.map((_, c) => local >= tDone - 0.7 + c * 0.16);
    CHIPS.forEach((label, c) => {
      const x = g.chipX + c * g.chipGap;
      const y = top + (g.p ? g.chipY : g.chipY);
      if (checked[c]) {
        box(ctx, x, y, g.chipW, g.chipH, 10, C.pale);
        text(ctx, label, x + g.chipW / 2, y + g.chipH / 2 + 8, g.chipSize, C.blue, 600, 'center');
      } else {
        box(ctx, x, y, g.chipW, g.chipH, 10, C.bg, C.line, 1);
        text(ctx, label, x + g.chipW / 2, y + g.chipH / 2 + 8, g.chipSize, C.muted, 400, 'center');
      }
    });
    const status = local >= tDone ? '已手测' : started ? '手测中…' : '待测';
    text(ctx, status, g.p ? 880 : 1580, top + (g.p ? 42 : 46), g.size - 4, local >= tDone ? C.blue : C.muted, 600, 'right');
    if (r === activeRow && local > 0.9) {
      const u = progress(local, tDone - 0.7, 0.5);
      const px = g.chipX + 2.2 * g.chipGap, py = top + (g.p ? g.chipY + 60 : g.chipY + 56);
      ctx.save(); ctx.translate(px, py); ctx.globalAlpha *= clamp(u * 3, 0, 1);
      const pulse = progress(local, tDone - 0.12, 0.4);
      if (pulse > 0 && pulse < 1) {
        ctx.save(); ctx.globalAlpha *= 1 - pulse;
        ctx.beginPath(); ctx.arc(0, 0, 10 + 26 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = C.blue; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, 27); ctx.lineTo(11, 20); ctx.lineTo(20, 31); ctx.lineTo(26, 26); ctx.lineTo(17, 15); ctx.lineTo(27, 12);
      ctx.closePath(); ctx.fillStyle = C.ink; ctx.fill(); ctx.strokeStyle = C.paper; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    }
  });
  const done = counterAt(local);
  line(ctx, [[g.board[0] + 24, g.statusLine - 24], [g.board[0] + g.board[2] - 24, g.statusLine - 24]], C.line, 1);
  text(ctx, `已手测 ${done} / 40 项`, g.board[0] + 28, g.statusLine, g.size - 4, done > 0 ? C.blue : C.muted, 600);
  text(ctx, '还剩 40 − ' + done + ' 项 · 更多接口与权限组合，逐条点太慢', g.board[0] + g.board[2] - 28, g.statusLine, g.size - 6, C.muted, 400, 'right');
  text(ctx, '功能演绎 · 示例数据 · 仅用于授权测试', g.p ? 64 : 90, g.footY, g.size - 8, C.muted);
}

function reportCard(ctx, W, H, local, assets) {
  const p = H > W;
  const t0 = 27.5;
  if (local < t0) return;
  const veil = 0.55 * progress(local, t0, 0.6);
  ctx.save(); ctx.globalAlpha *= veil; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); ctx.restore();
  const u = progress(local, t0, 0.7);
  const boxRect = p ? [90, 690, 900, 560] : [560, 300, 800, 460];
  ctx.save();
  ctx.globalAlpha *= u;
  ctx.translate(0, 26 * (1 - u));
  shadow(ctx, () => box(ctx, ...boxRect, 20, C.paper, C.line, 2), 0.16);
  const x = boxRect[0], y = boxRect[1];
  text(ctx, '权限测试报告', x + 44, y + 74, p ? 44 : 44, C.ink, 700);
  text(ctx, 'HTML · MARKDOWN', x + boxRect[2] - 44, y + 64, 18, C.muted, 600, 'right', true);
  const rows = [
    [1.0, '基线对比 · 逐字段对齐'],
    [1.6, '请求 / 响应报文 · 直接入档'],
    [2.2, 'cURL 复现命令 · 随报告导出'],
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
  const btnU = progress(local, t0 + 3.6, 0.5);
  if (btnU > 0) {
    const bx = x + 44, by = y + boxRect[3] - 110;
    ctx.save(); ctx.globalAlpha *= btnU;
    box(ctx, bx, by, 210, 64, 14, C.blue);
    text(ctx, '导出报告', bx + 105, by + 42, 26, C.paper, 600, 'center');
    const pulse = progress(local, t0 + 4.2, 0.9);
    if (pulse > 0 && pulse < 1) {
      ctx.save(); ctx.globalAlpha *= (1 - pulse) * 0.7;
      box(ctx, bx - 8 * pulse, by - 8 * pulse, 210 + 16 * pulse, 64 + 16 * pulse, 18, null, C.blue, 2);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawAuthzAct(ctx, W, H, local, assets = {}, options = {}) {
  const t = clamp(local, 0, ACT_AUTHZ_SECONDS);
  ctx.save();
  if (t < BATCH_END) {
    batchScene(ctx, W, H, t, assets);
  } else {
    const seq = authzActSeqTime(t);
    drawAuthzSequence(ctx, W, H, seq, assets, { audit: !!options.audit, frameTime: seq, film: true });
    reportCard(ctx, W, H, t, assets);
  }
  const edge = Math.abs(t - BATCH_END);
  if (edge < 0.25) {
    ctx.globalAlpha = 0.94 * (1 - edge / 0.25);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
