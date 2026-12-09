import { C, box, text, line, dot, shadow, clamp } from '../primitives.js';

export function drawMobile(ctx, rect, state, logo, audit = false) {
  const { x, y, w, h } = rect;
  const reveal = clamp(state.appReveal ?? 0);
  ctx.save();
  shadow(ctx, () => box(ctx, x, y, w, h, 45, C.ink), 0.16);
  ctx.translate(x, y); ctx.scale(w / 290, h / 580);
  box(ctx, 4, 4, 282, 572, 41, C.ink, C.body, 2);

  ctx.save();
  ctx.beginPath(); ctx.roundRect(10, 10, 270, 560, 35); ctx.clip();
  // System chrome stays fixed; only the two app surfaces slide.
  ctx.save();
  ctx.beginPath(); ctx.rect(10, 48, 270, 506); ctx.clip();
  if (reveal < 1) {
    ctx.save(); ctx.translate(-270 * reveal, 0);
    drawConnection(ctx, logo, audit);
    ctx.restore();
  }
  if (reveal > 0) {
    ctx.save(); ctx.translate(270 * (1 - reveal), 0);
    drawExampleApp(ctx, state);
    ctx.restore();
  }
  ctx.restore();

  box(ctx, 10, 10, 270, 38, 0, C.ink);
  box(ctx, 104, 14, 82, 20, 12, C.ink);
  text(ctx, '9:41', 30, 37, 12, C.paper, 600);
  line(ctx, [[247, 28], [256, 28], [256, 34], [247, 34], [247, 28]], C.paper, 1.5);
  box(ctx, 10, 554, 270, 16, 0, C.ink);
  box(ctx, 108, 562, 74, 3, 2, C.body);
  ctx.restore();
  ctx.restore();
}

function drawConnection(ctx, logo, audit) {
  // Mask only the product surface, in its translated app coordinates.
  box(ctx, 10, 48, 270, 506, 0, audit ? C.paper : C.mobile);
  if (audit) return;
  ctx.drawImage(logo, 28, 62, 36, 36);
  text(ctx, '连接', 76, 88, 25, C.mobileText, 600);
  text(ctx, 'DINGDONG', 28, 126, 10, C.mobileMuted, 400, 'left', true);
  box(ctx, 25, 153, 240, 140, 18, C.mobileCard, '#28303B');
  ctx.strokeStyle = C.gold; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(145, 201, 24, 0, Math.PI * 2); ctx.stroke();
  line(ctx, [[134, 201], [142, 209], [156, 192]], C.gold, 2.5);
  text(ctx, '已连接', 145, 253, 30, C.mobileText, 600, 'center');
  text(ctx, 'VPN', 145, 276, 12, C.mobileMuted, 400, 'center', true);
  box(ctx, 25, 310, 240, 114, 17, C.mobileCard, '#28303B');
  text(ctx, '示例设备', 40, 341, 15, C.mobileText, 600);
  text(ctx, '192.0.2.10:8888', 40, 367, 13, C.mobileMuted, 400, 'left', true);
  line(ctx, [[40, 379], [249, 379]], '#28303B', 1);
  dot(ctx, 46, 402, 3, C.gold); text(ctx, '证书已安装', 58, 407, 13, C.mobileMuted);
  box(ctx, 25, 445, 240, 44, 10, null, '#28303B');
  text(ctx, '断开', 145, 475, 24, C.mobileText, 400, 'center');
  ['扫码', '连接', '证书'].forEach((label, i) => {
    const xx = 59 + i * 87;
    const color = i === 1 ? C.gold : C.mobileMuted;
    if (i === 1) { dot(ctx, xx, 517, 4, color); }
    else { box(ctx, xx - 5, 512, 10, 10, 2, null, color, 1); }
    text(ctx, label, xx, 544, 11, color, 400, 'center');
  });
}

function drawExampleApp(ctx, state) {
  const tap = clamp(state.mobileTap ?? 0);
  const sent = Boolean(state.mobile?.sent);
  box(ctx, 10, 48, 270, 506, 0, C.paper);

  // Native app header and detail navigation, without browser/address chrome.
  box(ctx, 28, 62, 32, 32, 9, C.blue);
  [0, 1].forEach(row => [0, 1].forEach(col => {
    box(ctx, 36 + col * 10, 70 + row * 10, 6, 6, 2, C.paper);
  }));
  text(ctx, '示例 App', 72, 88, 28, C.ink, 600);
  line(ctx, [[25, 114], [265, 114]], C.line, 1);
  line(ctx, [[39, 137], [31, 145], [39, 153]], C.blue, 2.5);
  text(ctx, '数据详情', 56, 156, 28, C.ink, 600);

  box(ctx, 25, 186, 240, 218, 18, C.bg, C.line);
  box(ctx, 43, 206, 46, 50, 12, C.pale);
  box(ctx, 56, 217, 20, 28, 3, C.paper, C.blue, 1.5);
  line(ctx, [[61, 226], [71, 226]], C.blue, 1.5);
  line(ctx, [[61, 233], [69, 233]], C.blue, 1.5);
  text(ctx, '01', 245, 244, 28, C.blue, 600, 'right', true);
  text(ctx, '示例记录', 43, 296, 24, C.ink, 600);
  text(ctx, 'DEMO-001', 43, 327, 18, C.muted, 400, 'left', true);
  line(ctx, [[43, 347], [247, 347]], C.line, 1);
  box(ctx, 43, 363, 94, 7, 3, C.line);
  box(ctx, 43, 380, 146, 7, 3, C.line);

  const buttonX = 25 + tap * 2, buttonY = 445 + tap * 2;
  const buttonW = 240 - tap * 4;
  box(ctx, buttonX, buttonY, buttonW, 58, 14, C.blue);
  if (tap > 0) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(buttonX, buttonY, buttonW, 58, 14); ctx.clip();
    ctx.globalAlpha *= tap * 0.25;
    dot(ctx, 231, 491, 16 + tap * 28, C.paper);
    ctx.restore();
  }
  if (state.mobile?.delivered) {
    line(ctx, [[48, buttonY + 27], [55, buttonY + 35], [68, buttonY + 19]], C.paper, 3);
    text(ctx, '收到响应', 157, buttonY + 39, 32, C.paper, 600, 'center');
  } else if (sent) {
    const angle = (state.t ?? 0) * 5;
    ctx.beginPath(); ctx.arc(77, buttonY + 29, 9 + tap * 1.5, angle, angle + Math.PI * 1.4);
    ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    text(ctx, '等待响应', 160, buttonY + 39, 32, C.paper, 600, 'center');
  } else {
    text(ctx, '查看数据', 145, buttonY + 39, 32, C.paper, 600, 'center');
  }
  if (tap > 0) {
    ctx.save(); ctx.globalAlpha *= tap * 0.75;
    ctx.beginPath(); ctx.arc(231, 491, 10 + tap * 14, 0, Math.PI * 2);
    ctx.strokeStyle = C.pale; ctx.lineWidth = 2; ctx.stroke();
    dot(ctx, 231, 491, 4, C.paper);
    ctx.restore();
  }
}
