import { C, box, text, line, shadow, progress, dot } from '../primitives.js';

function row(ctx, request, y, selected) {
  ctx.save(); ctx.globalAlpha *= request.arrival;
  ctx.translate(20 * (1 - request.arrival), 0);
  box(ctx, 22, y, 956, 50, 6, selected ? C.pale : C.bg);
  if (selected) box(ctx, 22, y + 7, 4, 36, 2, C.blue);
  text(ctx, request.id, 42, y + 35, 29, C.blue, 600, 'left', true);
  text(ctx, request.source === 'browser' ? '浏览器' : 'Android', 138, y + 35, 27, C.body);
  text(ctx, 'GET', 300, y + 35, 29, C.blue, 600, 'left', true);
  text(ctx, request.path, 404, y + 35, 29, C.ink, 400, 'left', true);
  text(ctx, request.status, 952, y + 35, 27, C.blue, 600, 'right');
  ctx.restore();
}

function message(ctx, state, portrait) {
  const r = state.selected, primary = portrait ? 38 : 30, body = portrait ? 32 : 25;
  box(ctx, 22, 294, 956, 229, 10, C.bg, C.line);
  text(ctx, '请求', 44, 331, portrait ? 35 : 29, C.ink, 600);
  if (!portrait) text(ctx, '原始  /  美化  /  Hex', 300, 331, 20, C.muted, 400, 'right');
  text(ctx, '响应', 535, 331, portrait ? 35 : 29, C.ink, 600);
  line(ctx, [[510, 307], [510, 511]], C.line, 1);
  line(ctx, [[23, 346], [977, 346]], C.line, 1);
  if (!r.inspected) {
    text(ctx, r.captured ? '选中请求' : '等待请求', 45, 405, 30, C.muted);
    return;
  }
  const p = state.detail;
  ctx.save(); ctx.beginPath(); ctx.rect(24, 348, 952, 174 * p); ctx.clip();
  text(ctx, `GET ${r.path}`, 44, 391, primary, C.blue, 600, 'left', true);
  text(ctx, 'Host: demo.example', 44, 434, body, C.body, 400, 'left', true);
  box(ctx, 35, 454, 459 * state.field, 49, 5, C.pale);
  text(ctx, 'X-Demo-Mode: inspect', 44, 488, portrait ? 32 : 24, C.blue, 500, 'left', true);
  if (r.response) {
    const incoming = progress(state.t, r.events.response, 0.22);
    ctx.save(); ctx.globalAlpha *= incoming; ctx.translate(24 * (1 - incoming), 0);
    text(ctx, 'HTTP/1.1 200 OK', 535, 391, primary, C.blue, 600, 'left', true);
    text(ctx, '{ "id": "DEMO-001",', 535, 437, body, C.body, 400, 'left', true);
    text(ctx, '  "ok": true }', 535, 488, body, C.body, 400, 'left', true);
    ctx.restore();
  } else {
    text(ctx, r.forwarded ? '等待目标响应' : '放行后接收响应', 535, 418, 28, C.muted);
    if (!r.forwarded) {
      line(ctx, [[542, 461], [542, 479]], C.blue, 5);
      line(ctx, [[554, 461], [554, 479]], C.blue, 5);
      text(ctx, '请求已暂停', 577, 481, 27, C.blue, 600);
    }
  }
  ctx.restore();
}

function pointer(ctx, state) {
  const start = state.selected.events.forward - 0.3;
  if (state.t < start || state.t > start + 0.65) return;
  const p = progress(state.t, start, 0.3);
  ctx.save(); ctx.globalAlpha *= 1 - progress(state.t, start + 0.32, 0.3);
  ctx.translate(851 + 47 * (1 - p), 274 + 35 * (1 - p));
  ctx.scale(1 - 0.16 * Math.sin(Math.PI * p), 1 - 0.16 * Math.sin(Math.PI * p));
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 32); ctx.lineTo(9, 25);
  ctx.lineTo(17, 39); ctx.lineTo(24, 35); ctx.lineTo(16, 22); ctx.lineTo(30, 22); ctx.closePath();
  ctx.fillStyle = C.paper; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

export function drawDesktop(ctx, rect, state, logo, portrait = false) {
  const { x, y, w, h } = rect;
  shadow(ctx, () => box(ctx, x + 8, y + 14, w, h, 20, '#D8E0EA'), 0.08);
  shadow(ctx, () => box(ctx, x, y, w, h, 20, C.paper, '#C8D3E2'), 0.15);
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 1000, h / 620);
  if (logo) ctx.drawImage(logo, 20, 14, 31, 31);
  text(ctx, '叮咚', 62, 40, 28, C.ink, 600);
  text(ctx, 'demo.ddproj', 179, 39, 20, C.muted, 400, 'left', true);
  text(ctx, '功能局部演绎', 975, 39, 18, C.muted, 400, 'right');
  line(ctx, [[0, 58], [1000, 58]], C.line, 1);
  box(ctx, 18, 72, 172, 42, 7, C.blue);
  text(ctx, 'HTTP 历史', 104, 101, 26, C.paper, 600, 'center');
  text(ctx, '拦截已开启', 222, 101, 24, C.blue, 600);
  dot(ctx, 437, 91, 4, C.blue);
  text(ctx, state.paired ? 'Android 已连接' : '代理运行中', 952, 101, 25, C.body, 400, 'right');
  if (!state.hasRequest) {
    text(ctx, '浏览器请求正在抵达', 42, 166, 28, C.muted);
  } else {
    row(ctx, state.browser, 129, state.selected.source === 'browser');
    if (state.mobile.captured) row(ctx, state.mobile, 189, true);
    else text(ctx, '来源清楚，报文连续。', 42, 226, 28, C.muted);
  }
  const r = state.selected;
  text(ctx, `#${r.id}  ${r.source === 'browser' ? '浏览器请求' : '手机请求'}`, 42, 278, 29, C.ink, 600);
  const pressed = 0.09 * Math.sin(Math.PI * progress(state.t, r.events.forward - 0.08, 0.16));
  box(ctx, 742 + pressed * 35, 247 + pressed * 20, 230 - pressed * 70, 38, 6, r.forwarded ? C.pale : C.blue);
  text(ctx, r.forwarded ? '已转发' : '转发', 857, 275, 27, r.forwarded ? C.blue : C.paper, 600, 'center');
  message(ctx, state, portrait);
  line(ctx, [[0, 544], [1000, 544]], C.line, 1);
  ['代理', '重放', '会话管理', '权限测试', '并发测试'].forEach((label, i) => {
    const xx = 100 + i * 200;
    if (i === 0) box(ctx, xx - 79, 556, 158, 46, 7, C.pale);
    text(ctx, label, xx, 587, 25, i === 0 ? C.blue : C.body, i === 0 ? 600 : 400, 'center');
  });
  pointer(ctx, state);
  ctx.restore();
}
