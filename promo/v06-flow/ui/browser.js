import { C, box, text, line, dot, lerp, progress } from '../primitives.js';

export function drawBrowser(ctx, rect, state) {
  const { x, y, w, h } = rect;
  const { t = 0, browserSent = false, browserClick } = state;
  const approach = progress(t, 0, 0.3);
  const click = progress(t, 0.3, 0.08) * (1 - progress(t, 0.45, 0.14));
  const press = !browserSent && browserClick !== false ? click : 0;

  ctx.save(); ctx.translate(x, y); ctx.scale(w / 612, h / 328);
  box(ctx, 1, 1, 610, 326, 14, C.paper, C.line, 2);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(2, 2, 608, 324, 13); ctx.clip();
  ctx.fillStyle = C.bg; ctx.fillRect(2, 2, 608, 92);
  box(ctx, 16, 10, 226, 34, 9, C.paper);
  dot(ctx, 35, 27, 5, C.blue);
  text(ctx, '电脑浏览器', 50, 34, 20, C.body, 600);
  line(ctx, [[218, 23], [226, 31]], C.muted, 1.5);
  line(ctx, [[226, 23], [218, 31]], C.muted, 1.5);
  line(ctx, [[262, 22], [262, 32]], C.muted, 1.5);
  line(ctx, [[257, 27], [267, 27]], C.muted, 1.5);

  line(ctx, [[33, 60], [26, 67], [33, 74]], C.body, 2);
  line(ctx, [[26, 67], [42, 67]], C.body, 2);
  line(ctx, [[64, 60], [71, 67], [64, 74]], C.muted, 2);
  line(ctx, [[55, 67], [71, 67]], C.muted, 2);
  ctx.beginPath(); ctx.arc(94, 67, 8, 0.4, Math.PI * 1.85);
  ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.stroke();
  line(ctx, [[98, 57], [102, 63], [95, 63]], C.muted, 2);
  box(ctx, 116, 49, 480, 36, 8, C.paper, C.line);
  text(ctx, 'demo.example', 133, 74, 20, C.body);
  line(ctx, [[2, 94], [610, 94]], C.line, 1);
  ctx.restore();

  text(ctx, '测试页面', 306, 140, 32, C.ink, 600, 'center');
  text(ctx, '发起一次请求', 306, 173, 21, C.muted, 400, 'center');
  const buttonY = 194 + press * 3;
  box(ctx, 191, buttonY, 230, 56, 10, C.blue);
  if (press > 0) {
    ctx.save(); ctx.globalAlpha *= press * 0.16;
    box(ctx, 191, buttonY, 230, 56, 10, C.ink);
    ctx.restore();
  }
  if (state.browser?.delivered) {
    line(ctx, [[215, 220], [224, 230], [239, 211]], C.paper, 3);
    text(ctx, '收到响应', 328, 232, 31, C.paper, 600, 'center');
  } else if (browserSent) {
    const angle = Math.max(0, t - 0.45) * 5;
    ctx.beginPath(); ctx.arc(220, 222, 9, angle, angle + Math.PI * 1.35);
    ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    text(ctx, '等待响应', 322, 232, 32, C.paper, 600, 'center');
  } else {
    text(ctx, '查看数据', 306, buttonY + 38, 32, C.paper, 600, 'center');
  }
  text(ctx, 'GET /api/web', 306, 293, 20, C.muted, 400, 'center', true);

  const pointerX = lerp(514, 388, approach);
  const pointerY = lerp(268, 230, approach);
  if (press > 0) {
    ctx.save(); ctx.globalAlpha *= press * 0.7;
    ctx.beginPath(); ctx.arc(pointerX, pointerY, 12 + progress(t, 0.5, 0.15) * 12, 0, Math.PI * 2);
    ctx.strokeStyle = C.paper; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.save(); ctx.translate(pointerX, pointerY + press * 2);
  ctx.scale(1 - press * 0.08, 1 - press * 0.08);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30);
  ctx.lineTo(8, 24); ctx.lineTo(14, 37); ctx.lineTo(20, 34);
  ctx.lineTo(14, 22); ctx.lineTo(26, 22); ctx.closePath();
  ctx.fillStyle = C.paper; ctx.fill();
  ctx.strokeStyle = C.body; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  ctx.restore();
}
