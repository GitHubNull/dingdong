import { C, background, box, text, line, dot, shadow, progress, lerp, clamp } from '../primitives.js';

const URL = 'GET /api/orders/42';
const AUTH = Object.freeze({ admin: '【管理会话占位】', user: '【普通会话占位】' });
const EVENTS = Object.freeze([
  Object.freeze({ at: 1.25, type: 'activate', role: 'user' }),
  Object.freeze({ at: 2.05, type: 'replace', role: 'user' }),
  Object.freeze({ at: 3.65, type: 'activate', role: 'admin' }),
  Object.freeze({ at: 4.45, type: 'replace', role: 'admin' }),
  Object.freeze({ at: 6, type: 'sendToAuthz' }),
  Object.freeze({ at: 6.9, type: 'handoff' }),
]);
const seconds = value => clamp(Number.isFinite(value) ? value : 0, 0, 8);

export function sessionAt(t, frameTime = t) {
  const time = seconds(t), frame = seconds(frameTime);
  const activeRole = frame < 1.25 || frame >= 3.65 ? 'admin' : 'user';
  const requestRole = frame < 2.05 || frame >= 4.45 ? 'admin' : 'user';
  const replacementCount = Number(frame >= 2.05) + Number(frame >= 4.45);
  return {
    activeRole, requestRole, requestAuth: AUTH[requestRole], requestUrl: URL,
    replaced: replacementCount > 0, replacementCount,
    sentToAuthz: frame >= 6, handedToAuthz: frame >= 6.9,
    sessions: [
      { id: 'admin', name: '示例管理会话', enabled: true, active: activeRole === 'admin' },
      { id: 'user', name: '示例普通会话', enabled: true, active: activeRole === 'user' },
    ],
    channels: { replay: true, intruder: true, proxy: false },
    events: EVENTS.filter(event => frame >= event.at).map(event => ({ ...event })),
    motion: {
      selection: progress(time, 1.25, 0.25) - progress(time, 3.65, 0.25),
      userField: progress(time, 1.25, 0.8), adminField: progress(time, 3.65, 0.8),
      handoff: progress(time, 6, 0.9),
      userPulse: Math.sin(Math.PI * progress(time, 2.05, 0.65)),
      adminPulse: Math.sin(Math.PI * progress(time, 4.45, 0.65)),
    },
    phase: frame >= 6.9 ? 'handedOff' : frame >= 6 ? 'sending'
      : frame >= 4.45 ? 'ready' : frame >= 3.65 ? 'replacingAdmin'
        : frame >= 2.05 ? 'userReady' : frame >= 1.25 ? 'replacingUser' : 'readyAdmin',
  };
}

function layout(W, H) {
  if (W === 1080 && H === 1920) return {
    p: true, size: 36, board: [54, 405, 972, 1171],
    left: 90, rowTop: 542, rowGap: 126, rowW: 900, rowH: 100,
    nameX: 164, activeX: 842, headingY: 522,
    requestX: 112, requestY: 953, fieldX: 112, fieldY: 1146, fieldW: 856,
    send: [112, 1324, 428, 80], target: [638, 1440, 330, 80],
  };
  if (W === 1920 && H === 1080) return {
    p: false, size: 32, board: [80, 218, 1760, 712],
    left: 112, rowTop: 354, rowGap: 136, rowW: 624, rowH: 112,
    nameX: 184, activeX: 606, headingY: 326,
    requestX: 824, requestY: 334, fieldX: 824, fieldY: 512, fieldW: 950,
    send: [824, 710, 438, 80], target: [1430, 804, 344, 80],
  };
  throw new RangeError('Session sequence supports 1920x1080 or 1080x1920 only');
}

function cursor(ctx, x, y, pulse) {
  ctx.save(); ctx.translate(x, y);
  if (pulse > 0) {
    ctx.globalAlpha *= 1 - pulse;
    ctx.beginPath(); ctx.arc(0, 0, 12 + pulse * 38, 0, Math.PI * 2);
    ctx.strokeStyle = C.blue; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.restore();
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, 37); ctx.lineTo(16, 27);
  ctx.lineTo(28, 42); ctx.lineTo(36, 36); ctx.lineTo(24, 22); ctx.lineTo(38, 18);
  ctx.closePath(); ctx.fillStyle = C.ink; ctx.fill();
  ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
}

function header(ctx, W, H, g, assets) {
  const x = g.p ? 64 : 90, y = g.p ? 285 : 78;
  if (assets.logo) ctx.drawImage(assets.logo, x, y - 38, 48, 48);
  text(ctx, '叮咚 / 会话管理', x + (assets.logo ? 66 : 0), y, g.size, C.body, 600);
  text(ctx, '换身份，不换请求。', x, g.p ? 367 : 155, g.p ? 56 : 64, C.ink, 700);
  text(ctx, '功能演绎 · 示例数据 · 仅用于授权测试', x, g.p ? 1665 : H - 42, g.size, C.muted);
  box(ctx, x, g.p ? 1604 : 965, W - x * 2, 5, 2, C.line);
}

function sessions(ctx, g, s) {
  const y = g.rowTop + g.rowGap * s.motion.selection;
  text(ctx, '会话管理 · 两个已启用会话', g.left, g.headingY, g.size, C.body, 600);
  box(ctx, g.left, y, g.rowW, g.rowH, 14, C.pale, C.blue, 2);
  for (const [i, role] of s.sessions.entries()) {
    const top = g.rowTop + i * g.rowGap;
    box(ctx, g.left + 20, top + 26, 36, 36, 7, C.blue);
    line(ctx, [[g.left + 29, top + 44], [g.left + 37, top + 52], [g.left + 48, top + 37]], C.paper, 3);
    text(ctx, role.name, g.nameX, top + 50, g.size, C.ink, 600);
    text(ctx, '已启用', g.nameX, top + 91, g.size, C.muted);
    box(ctx, g.activeX, top + 24, 120, 54, 12, role.active ? C.blue : C.paper, C.line);
    text(ctx, role.active ? '已激活' : '激活', g.activeX + 60, top + 62, g.size, role.active ? C.paper : C.blue, 600, 'center');
  }
  const labelY = g.p ? 817 : 697;
  text(ctx, '通道自动替换 · 默认设置', g.left, labelY, g.size, C.body, 600);
  ['重放 开启', '攻击 开启', '代理 关闭'].forEach((label, i) => {
    const x = g.left + (g.p ? i * 304 : (i % 2) * 300);
    const top = g.p ? 839 : 720 + Math.floor(i / 2) * 76;
    box(ctx, x, top, g.p ? 284 : 282, 58, 12, i === 2 ? C.bg : C.pale);
    dot(ctx, x + 22, top + 29, 7, i === 2 ? C.muted : C.blue);
    text(ctx, label, x + 42, top + 42, g.size, i === 2 ? C.body : C.blue, 600);
  });
}

function request(ctx, g, s) {
  const x = g.requestX, y = g.requestY;
  text(ctx, '同一请求 · 重放发送预览', x, y, g.size, C.body, 600);
  text(ctx, URL, x, y + (g.p ? 58 : 68), g.p ? 42 : 48, C.ink, 600, 'left', true);
  text(ctx, 'URL 保持不变', x, y + (g.p ? 107 : 121), g.size, C.blue, 600);
  text(ctx, 'Authorization:', x, g.fieldY - 21, g.size + 2, C.body, 500, 'left', true);
  box(ctx, x, g.fieldY, g.fieldW, 70, 12, C.pale, C.blue, 2);
  text(ctx, s.requestAuth, x + 24, g.fieldY + 49, g.size + 4, C.blue, 600);
  const pulse = Math.max(s.motion.userPulse, s.motion.adminPulse);
  ctx.save(); ctx.globalAlpha *= pulse;
  box(ctx, x - 5, g.fieldY - 5, g.fieldW + 10, 80, 15, null, C.blue, 5);
  ctx.restore();
  const pending = s.activeRole !== s.requestRole;
  const status = pending ? '重放发送时，应用激活会话' : s.replaced ? '发送字段已替换 · 原请求路径未改动' : '发送预览 · 管理会话占位';
  text(ctx, status, x, g.fieldY + 126, g.size, C.body);
  const [bx, by, bw, bh] = g.send;
  box(ctx, bx, by, bw, bh, 14, s.sentToAuthz ? C.pale : C.blue);
  text(ctx, s.sentToAuthz ? '同一报文已发送' : '发送到权限测试', bx + bw / 2, by + 52, g.size, s.sentToAuthz ? C.blue : C.paper, 600, 'center');
  const [tx, ty, tw, th] = g.target;
  box(ctx, tx, ty, tw, th, 14, s.handedToAuthz ? C.pale : C.bg, s.handedToAuthz ? C.blue : C.line, 2);
  text(ctx, s.handedToAuthz ? '权限测试 · 已接收' : '权限测试', tx + tw / 2, ty + 52, g.size, C.blue, 600, 'center');
}

function movingField(ctx, g, s, role, u) {
  const start = role === 'user' ? 1.25 : 3.65;
  const active = s.events.some(event => event.type === 'activate' && event.at === start);
  const done = s.events.some(event => event.type === 'replace' && event.role === role);
  if (!active || done) return;
  const width = g.p ? 426 : 386;
  const fromX = g.left + 104, fromY = g.rowTop + (role === 'user' ? g.rowGap : 0) + 24;
  const x = lerp(fromX, g.fieldX + 12, u), y = lerp(fromY, g.fieldY + 4, u);
  line(ctx, [[fromX + width / 2, fromY + 31], [x + width / 2, y + 31]], C.blue, 3);
  shadow(ctx, () => box(ctx, x, y, width, 62, 12, C.paper, C.blue, 3));
  text(ctx, AUTH[role], x + width / 2, y + 44, g.size, C.blue, 600, 'center');
}

function handoff(ctx, g, s) {
  const [x, y, w, h] = g.send, [tx, ty, tw, th] = g.target;
  const start = [x + w, y + h / 2], end = [tx, ty + th / 2];
  line(ctx, [start, [tx - 32, start[1]], [tx - 32, end[1]], end], C.line, 4);
  line(ctx, [[tx - 12, end[1] - 9], end, [tx - 12, end[1] + 9]], C.blue, 3);
  if (!s.sentToAuthz || s.handedToAuthz) return;
  const p = s.motion.handoff;
  const cx = lerp(start[0], tx + tw / 2, p), cy = lerp(start[1], end[1], p);
  box(ctx, cx - 86, cy - 26, 172, 52, 10, C.blue);
  text(ctx, '同一报文', cx, cy + 12, g.size, C.paper, 600, 'center');
}

function pointer(ctx, g, t) {
  const time = seconds(t), ax = g.activeX + 80;
  const userY = g.rowTop + g.rowGap + 54, adminY = g.rowTop + 54;
  const [sx, sy, sw] = g.send;
  let x = lerp(ax + 90, ax, progress(time, 0.2, 1.05));
  let y = lerp(userY + 95, userY, progress(time, 0.2, 1.05));
  const toAdmin = progress(time, 2.85, 0.8), toSend = progress(time, 5.1, 0.9);
  x = lerp(x, ax, toAdmin); y = lerp(y, adminY, toAdmin);
  x = lerp(x, sx + sw - 52, toSend); y = lerp(y, sy + 46, toSend);
  const leave = progress(time, 6.3, 0.7);
  x += leave * 24; y += leave * 70;
  const clicks = [1.25, 3.65, 6].map(at => {
    const u = clamp((time - at) / 0.4); return u > 0 && u < 1 ? u : 0;
  });
  cursor(ctx, x, y, Math.max(...clicks));
}

export function drawSessionSequence(ctx, W, H, t, assets = {}, options = {}) {
  const g = layout(W, H), s = sessionAt(t, options.frameTime ?? t);
  ctx.save();
  background(ctx, W, H); header(ctx, W, H, g, assets);
  shadow(ctx, () => box(ctx, ...g.board, 24, C.paper, C.line, 2));
  text(ctx, '会话管理  /  请求工作台', g.left, g.board[1] + 53, g.size, C.ink, 600);
  line(ctx, [[g.left, g.board[1] + 76], [W - g.left, g.board[1] + 76]], C.line, 2);
  if (!g.p) line(ctx, [[778, 314], [778, 892]], C.line, 2);
  sessions(ctx, g, s); request(ctx, g, s); handoff(ctx, g, s);
  movingField(ctx, g, s, 'user', s.motion.userField);
  movingField(ctx, g, s, 'admin', s.motion.adminField);
  pointer(ctx, g, t);
  const x = g.p ? 64 : 90;
  if (!options.film) box(ctx, x, g.p ? 1604 : 965, (W - x * 2) * clamp(seconds(t) / 8), 5, 2, C.blue);
  ctx.restore();
  return s;
}
