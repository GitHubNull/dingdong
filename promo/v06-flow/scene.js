import { C, background, brand, footer, text, line, box, badge, clamp, progress } from './primitives.js';
import { stateAt } from './state.js';
import { layoutAt } from './layout.js';
import { drawBrowser } from './ui/browser.js';
import { drawMobile } from './ui/mobile.js';
import { drawDesktop } from './ui/desktop.js';
import { drawDuplex } from './ui/dataFlow.js';
import { drawB, drawC } from './directions.js';

function browserStage(ctx, L, s) {
  if (s.browserOpacity <= 0) return;
  ctx.save(); ctx.globalAlpha *= s.browserOpacity;
  const r = L.browser;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.rotate(-0.07 * s.exit);
  const zoom = 1 + 0.035 * s.camera;
  ctx.scale(zoom, zoom);
  drawBrowser(ctx, { x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h }, s);
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= 1 - s.exit;
  const { x, y } = L.browserLabel;
  text(ctx, '浏览器 → 叮咚 → 目标', x, y, L.portrait ? 35 : 31, C.ink, 600);
  text(ctx, '01  请求 →', x, y + 49, L.portrait ? 29 : 25, C.blue, 600);
  text(ctx, '← 响应  10', x + (L.portrait ? 276 : 245), y + 49, L.portrait ? 29 : 25, C.body, 600);
  ctx.restore();
}

function mobileStage(ctx, L, s, logo, audit) {
  if (s.mobileOpacity <= 0) return;
  ctx.save(); ctx.globalAlpha *= s.mobileOpacity;
  const r = L.phone;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.rotate(0.08 * (1 - s.entrance));
  drawMobile(ctx, { x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h }, s, logo, audit);
  ctx.restore();
  const p = progress(s.t, 3.7, 0.5), { x, y } = L.mobileLabel;
  ctx.save(); ctx.globalAlpha *= p; ctx.translate(35 * (1 - p), 0);
  text(ctx, '不只多一个入口。', x, y, L.portrait ? 36 : 31, C.ink, 600);
  text(ctx, '手机自带连接助手', x, y + 53, L.portrait ? 34 : 29, C.blue, 600);
  const rows = [['01', '扫码连桌面'], ['02', '证书按指纹复用'], ['03', '内置 VPN 转发']];
  rows.forEach(([n, label], i) => {
    const reveal = progress(s.t, 3.85 + i * 0.12, 0.35);
    ctx.save(); ctx.globalAlpha *= reveal; ctx.translate(18 * (1 - reveal), 0);
    line(ctx, [[x, y + 91 + i * 68], [x + (L.portrait ? 353 : 311), y + 91 + i * 68]], C.line, 1);
    text(ctx, n, x, y + 134 + i * 68, 21, C.muted, 500, 'left', true);
    text(ctx, label, x + 46, y + 134 + i * 68, L.portrait ? 31 : 27, C.ink, 500);
    ctx.restore();
  });
  text(ctx, '已安装证书 · 已授权 VPN', x, y + 315, L.portrait ? 26 : 22, C.muted);
  text(ctx, '本镜演示已有连接', x, y + 355, L.portrait ? 26 : 22, C.muted);
  ctx.restore();
}

function stageMark(ctx, L, s) {
  const x = L.portrait ? 674 : 1370, y = L.portrait ? 282 : 148;
  const labels = ['捕获', '拦截', '放行', '回传'];
  const r = s.selected;
  const active = r.response ? 3 : r.forwarded ? 2 : r.captured ? 1 : 0;
  const step = L.portrait ? 82 : 116;
  labels.forEach((label, i) => {
    if (i < active) line(ctx, [[x + i * step - 8, y + 33], [x + (i + 1) * step - 14, y + 33]], C.blue, 2);
    text(ctx, label, x + i * step, y, L.portrait ? 22 : 24, i === active ? C.blue : C.muted, i === active ? 600 : 400);
    box(ctx, x + i * step, y + 25, i === active ? 39 : 8, 5, 2, i <= active ? C.blue : C.line);
  });
}

function drawA(ctx, W, H, t, { logo, audit, film, frameTime = t }) {
  const s = stateAt(t, frameTime), L = layoutAt(W, H, s);
  const skipServer = !!film && L.portrait;
  background(ctx, W, H);
  brand(ctx, W, H, logo, L.portrait ? '' : 'NATIVE WORKFLOW / 01', L.portrait);
  ctx.save();
  ctx.beginPath(); ctx.rect(L.title.x, L.title.y - 110, W - L.title.x, 118); ctx.clip();
  text(ctx, '抓得住。看得透。', L.title.x, L.title.y + 20 * (1 - progress(t, 0, 0.5)), L.title.size, C.ink, 600);
  ctx.restore();
  text(ctx, '电脑与 Android，进入同一套验证工作流。', L.subtitle.x, L.subtitle.y, L.subtitle.size, C.body);
  stageMark(ctx, L, s);
  drawDuplex(ctx, L.browserRoute, s.browser, t, { portrait: L.portrait, opacity: 1 - s.exit });
  drawDuplex(ctx, L.mobileRoute, s.mobile, t, { portrait: L.portrait, opacity: s.entrance });
  if (!skipServer) drawDuplex(ctx, L.serverRoute, s.selected, t, { portrait: L.portrait, upstream: true });
  browserStage(ctx, L, s);
  mobileStage(ctx, L, s, logo, audit);
  drawDesktop(ctx, L.desktop, s, logo, L.portrait);
  if (!skipServer) {
    const server = L.server;
    box(ctx, server.x, server.y, server.w, server.h, 12, C.paper, C.line);
    text(ctx, '目标服务', server.x + server.w / 2, server.y + server.h * 0.68, L.portrait ? 29 : 26, C.body, 500, 'center');
  }
  if (!L.portrait) {
    const phase = s.phase.startsWith('mobile') ? 'Android App' : s.phase === 'handoff' ? '同一工作台' : '电脑浏览器';
    badge(ctx, phase, 87, 308, { size: 20, pad: 15 });
    text(ctx, '同一网络 · HTTPS 需目标应用信任证书', 865, 980, 23, C.muted);
  } else {
    text(ctx, 'HTTPS 需目标应用信任证书 · 同一网络', L.subtitle.x, L.subtitle.y + 46, 24, C.muted);
  }
  footer(ctx, W, H, L.portrait);
}

export function drawFrame(ctx, W, H, t, assets, options = {}) {
  const draw = options.direction === 'b' ? drawB : options.direction === 'c' ? drawC : drawA;
  ctx.save(); draw(ctx, W, H, clamp(t, 0, 8), { ...assets, ...options }); ctx.restore();
}
