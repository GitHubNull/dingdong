import { C, background, box, text, line, shadow, progress, lerp, clamp } from '../primitives.js';
import { drawDuplex } from './dataFlow.js';

export const CONNECTION_EVENTS = Object.freeze({ open: 0.55, generated: 1.4, scanned: 3, checked: 3.65,
  start: 4.15, permission: 4.4, approved: 5.25, connected: 5.8, app: 6.15,
  send: 6.4, capture: 6.85, response: 7.3, delivered: 7.8 });
export function connectionAt(t, frameTime = t) {
  t = clamp(t, 0, 8); const f = clamp(frameTime, 0, 8), e = CONNECTION_EVENTS;
  const ready = key => f >= e[key];
  return { t, open: ready('open'), generated: ready('generated'), scanned: ready('scanned'),
    checked: ready('checked'), permission: ready('permission') && !ready('approved'),
    approved: ready('approved'), connected: ready('connected'), app: ready('app'),
    sent: ready('send'), captured: ready('capture'), forwarded: true,
    response: ready('response') ? { status: 200 } : null, delivered: ready('delivered'), events: e };
}

function cursor(ctx, x, y, t, at) {
  if (t < at - 0.4 || t > at + 0.35) return;
  const p = progress(t, at - 0.4, 0.4), release = progress(t, at + 0.12, 0.23);
  ctx.save(); ctx.globalAlpha *= 1 - release;
  ctx.translate(x + 55 * (1 - p), y + 35 * (1 - p));
  line(ctx, [[0, 0], [0, 30], [9, 23], [16, 35], [22, 31], [15, 19], [29, 19], [0, 0]], C.ink, 2);
  if (t >= at) { ctx.globalAlpha *= 0.6; ctx.beginPath(); ctx.arc(0, 0, 10 + release * 24, 0, Math.PI * 2); ctx.strokeStyle = C.blue; ctx.stroke(); }
  ctx.restore();
}

function demoCode(ctx, x, y, size, reveal = 1) {
  box(ctx, x, y, size, size, 12, C.paper, C.line);
  const unit = size / 25;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, size, size * reveal); ctx.clip();
  for (let row = 2; row < 23; row++) for (let col = 2; col < 23; col++) {
    if ((row < 9 && col < 9) || (row < 9 && col > 15)) continue;
    if ((row * 17 + col * 11 + row * col) % 7 < 3) box(ctx, x + col * unit, y + row * unit, unit - 0.6, unit - 0.6, 0, C.ink);
  }
  // Deliberately omit the third finder and all QR encoding; this cannot carry a connection payload.
  for (const col of [2, 16]) {
    box(ctx, x + col * unit, y + 2 * unit, 7 * unit, 7 * unit, 0, C.ink);
    box(ctx, x + (col + 1) * unit, y + 3 * unit, 5 * unit, 5 * unit, 0, C.paper);
    box(ctx, x + (col + 2) * unit, y + 4 * unit, 3 * unit, 3 * unit, 0, C.ink);
  }
  box(ctx, x + unit, y + size * 0.43, size - unit * 2, size * 0.18, 0, C.paper);
  if (size >= 200) text(ctx, '示意码', x + size / 2, y + size * 0.555, Math.max(38, size * 0.10), C.blue, 600, 'center');
  ctx.restore();
}

function desktop(ctx, r, s, logo) {
  shadow(ctx, () => box(ctx, r.x, r.y, r.w, r.h, 24, C.paper, C.line));
  ctx.save(); ctx.translate(r.x, r.y); ctx.scale(r.w / 1000, r.h / 620);
  ctx.drawImage(logo, 26, 18, 38, 38); text(ctx, '叮咚', 80, 49, 38, C.ink, 600);
  text(ctx, '代理运行中', 966, 49, 38, C.blue, 500, 'right');
  line(ctx, [[0, 78], [1000, 78]]);
  if (!s.open) {
    text(ctx, '让手机，连上同一个工作台。', 48, 215, 45, C.ink, 600);
    text(ctx, '从桌面状态栏打开扫码连接', 48, 280, 38, C.body);
    box(ctx, 642, 494, 322, 77, 13, C.pale);
    text(ctx, '手机扫码连接', 803, 544, 38, C.blue, 600, 'center');
    cursor(ctx, 815, 538, s.t, 0.55);
  } else {
    const p = progress(s.t, 0.55, 0.35), close = progress(s.t, 5.8, 0.45);
    ctx.save(); ctx.globalAlpha *= p * (1 - close); ctx.translate(0, 22 * (1 - p));
    text(ctx, '手机扫码连接', 42, 144, 43, C.ink, 600);
    demoCode(ctx, 46, 187, 320, progress(s.t, 0.7, 0.7));
    text(ctx, '示例设备', 425, 232, 42, C.ink, 600);
    text(ctx, '代理地址', 425, 307, 38, C.muted);
    text(ctx, '192.0.2.10:8888', 425, 355, 38, C.ink, 600, 'left', true);
    text(ctx, 'CA 指纹', 425, 423, 38, C.muted);
    text(ctx, 'SHA-256 · 示例指纹', 425, 471, 38, C.body);
    text(ctx, '用叮咚 Android App 扫码', 46, 563, 38, C.blue, 500);
    ctx.restore();
    if (close > 0) {
      ctx.save(); ctx.globalAlpha *= close;
      text(ctx, '手机连接就绪', 44, 148, 44, C.ink, 600);
      demoCode(ctx, lerp(46, 874, close), lerp(187, 99, close), lerp(320, 78, close));
      text(ctx, 'HTTP 历史', 44, 246, 38, C.blue, 600);
      line(ctx, [[42, 275], [958, 275]]);
      if (s.captured) {
        const arrival = progress(s.t, 6.85, 0.2);
        ctx.save(); ctx.globalAlpha *= arrival; ctx.translate(30 * (1 - arrival), 0);
        box(ctx, 35, 302, 930, 77, 9, C.pale);
        text(ctx, '009   Android   GET /api/app', 55, 353, 38, C.ink, 600, 'left', true);
        text(ctx, s.response ? '200' : '等待', 934, 353, 38, C.blue, 600, 'right');
        text(ctx, '示例 App 的请求，已进入桌面。', 46, 462, 38, C.ink, 600);
        text(ctx, s.response ? '响应已回传' : '等待目标响应', 46, 532, 38, C.blue);
        ctx.restore();
      } else text(ctx, '等待示例 App 发出请求', 46, 357, 38, C.muted);
      ctx.restore();
    }
  }
  ctx.restore();
}

function phone(ctx, r, s, logo, audit) {
  const entry = progress(s.t, 1.2, 0.5);
  ctx.save(); ctx.globalAlpha *= entry; ctx.translate(r.x + 90 * (1 - entry), r.y + 35 * (1 - entry));
  ctx.scale(r.w / 350, r.h / 690);
  shadow(ctx, () => box(ctx, 0, 0, 350, 690, 43, C.ink));
  ctx.save(); ctx.beginPath(); ctx.roundRect(10, 10, 330, 670, 36); ctx.clip();
  box(ctx, 10, 10, 330, 670, 0, audit && !s.app ? C.paper : s.app ? C.paper : C.mobile);
  if (audit && !s.app) { ctx.restore(); ctx.restore(); return; }
  const fg = s.app ? C.ink : C.mobileText, muted = s.app ? C.muted : C.mobileMuted;
  box(ctx, 128, 17, 94, 18, 10, C.ink);
  if (s.app) {
    text(ctx, '示例 App', 29, 104, 38, C.ink, 600);
    box(ctx, 27, 151, 296, 233, 18, C.bg, C.line);
    text(ctx, '数据详情', 47, 208, 34, C.ink, 600);
    text(ctx, 'GET /api/app', 47, 278, 32, C.blue, 500, 'left', true);
    box(ctx, 27, 489, 296, 65, 12, C.blue);
    text(ctx, s.delivered ? '收到响应' : s.sent ? '等待响应' : '查看数据', 175, 534, 34, C.paper, 600, 'center');
    cursor(ctx, 252, 526, s.t, 6.4);
  } else {
    ctx.drawImage(logo, 27, 66, 38, 38); text(ctx, s.scanned ? '连接' : '扫码', 84, 99, 36, fg, 600);
    if (!s.scanned) {
      text(ctx, '对准桌面二维码', 175, 167, 34, fg, 600, 'center');
      const qr = progress(s.t, 1.7, 0.6);
      ctx.save(); ctx.globalAlpha *= qr; demoCode(ctx, 52, 217, 246); ctx.restore();
      for (const [x, y, dx, dy] of [[42, 207, 1, 1], [308, 207, -1, 1], [42, 473, 1, -1], [308, 473, -1, -1]]) {
        line(ctx, [[x, y + dy * 28], [x, y], [x + dx * 28, y]], C.gold, 4);
      }
      const scan = progress(s.t, 2.1, 0.8);
      line(ctx, [[48, 221 + scan * 238], [302, 221 + scan * 238]], C.gold, 3);
      text(ctx, '扫码过程演绎', 175, 541, 32, muted, 400, 'center');
    } else {
      text(ctx, s.connected ? '已连接' : s.checked ? '证书已安装' : '正在检查证书', 175, 212, 39, fg, 600, 'center');
      if (s.checked) {
        line(ctx, [[158, 263], [172, 277], [199, 247]], C.gold, 4);
        text(ctx, '现场复核 · 跳过安装', 175, 325, 32, muted, 400, 'center');
      }
      text(ctx, '示例设备', 35, 393, 32, fg, 600);
      text(ctx, '192.0.2.10:8888', 35, 438, 32, muted, 400, 'left', true);
      box(ctx, 27, 489, 296, 65, 12, C.gold);
      text(ctx, s.connected ? '已连接' : s.approved ? '连接中' : '启动 VPN 抓包', 175, 532, 32, C.mobile, 600, 'center');
      cursor(ctx, 260, 529, s.t, 4.15);
      if (s.permission) {
        box(ctx, 10, 10, 330, 670, 0, 'rgba(0,0,0,0.58)');
        box(ctx, 23, 204, 304, 311, 23, C.paper);
        text(ctx, 'VPN 连接请求', 43, 260, 32, C.ink, 600);
        text(ctx, 'Android 系统授权', 43, 310, 32, C.body);
        text(ctx, '由用户确认后连接', 43, 354, 32, C.body);
        text(ctx, '取消', 70, 458, 32, C.muted, 500);
        box(ctx, 180, 416, 122, 65, 12, C.blue);
        text(ctx, '确认', 241, 459, 32, C.paper, 600, 'center');
        cursor(ctx, 255, 450, s.t, 5.25);
      }
    }
  }
  box(ctx, 132, 664, 86, 4, 3, muted);
  ctx.restore(); ctx.restore();
}

export function drawConnectionSequence(ctx, W, H, t, assets = {}, options = {}) {
  const s = connectionAt(t, options.frameTime ?? t), portrait = H > W;
  const d = portrait ? { x: 64, y: 462, w: 952, h: 487 } : { x: 88, y: 330, w: 1010, h: 625 };
  const p = portrait ? { x: 64, y: 970, w: 350, h: 690 } : { x: 1334, y: 290, w: 350, h: 690 };
  ctx.save(); background(ctx, W, H);
  const x = portrait ? 64 : 88, y = portrait ? 280 : 77;
  if (assets.logo) ctx.drawImage(assets.logo, x, y - 37, 48, 48);
  text(ctx, '叮咚', x + 64, y, 34, C.ink, 600);
  text(ctx, '扫码连上。流量就位。', x, portrait ? 386 : 218, portrait ? 70 : 82, C.ink, 600);
  const caption = !s.open ? '桌面打开扫码连接' : !s.generated ? '生成连接二维码' : !s.scanned ? '手机扫描桌面二维码' : !s.checked ? '按指纹检查证书' : s.permission ? '首次 VPN 连接，由用户确认' : !s.connected ? '已装证书复用，无需重复安装' : '连接成功，打开示例 App 验证';
  text(ctx, caption, x, portrait ? 438 : 280, portrait ? 32 : 33, C.blue, 500);
  if (s.connected) {
    const route = portrait ? [[414, 1350], [736, 1330], [912, 1300], [912, 946]] : [[1334, 804], [1240, 879], [1172, 877], [1098, 778]];
    drawDuplex(ctx, route, s, t, { portrait, fontSize: portrait ? 32 : 22 });
  }
  desktop(ctx, d, s, assets.logo); phone(ctx, p, s, assets.logo, options.audit);
  if (portrait) {
    text(ctx, '桌面生成', 472, 1055, 43, s.generated ? C.ink : C.muted, 600);
    text(ctx, '手机扫码', 472, 1126, 43, s.scanned ? C.ink : C.muted, 600);
    text(ctx, '代理连通', 472, 1197, 43, s.connected ? C.blue : C.muted, 600);
    text(ctx, '本例证书已安装', 472, 1440, 32, C.muted);
    text(ctx, '同一网络', 472, 1492, 32, C.muted);
    text(ctx, 'HTTPS 需应用信任证书', 472, 1544, 32, C.muted);
    text(ctx, '功能演绎 · 示意码不可连接', 472, 1610, 32, C.muted);
    text(ctx, '仅用于授权测试', 472, 1662, 32, C.muted);
  } else {
    text(ctx, '本例证书已安装 · 首次使用仍需安装证书与授权 VPN', 88, 1011, 28, C.muted);
    text(ctx, '同一网络 · HTTPS 需应用信任证书', 1810, 1011, 26, C.muted, 400, 'right');
    text(ctx, '功能演绎 · 示意码不可连接 · 仅用于授权测试', 1810, 1049, 23, C.muted, 400, 'right');
  }
  ctx.restore();
}
