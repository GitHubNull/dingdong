// phone-kit.js — 按移动端真实 UI（墨夜金钟）代码级复刻：手机外框 + 扫码/CA/连接三屏 + 桌面端扫码弹窗。
// 设计坐标按手机 330×716 逻辑单位绘制，按传入宽度等比缩放；全部由 t 决定，无状态。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY } from './copy.js';
import { worldToScreen } from './scene-motion.js';
import { GOLD, GOLD_LIGHT, scanBeamGold } from './fx-lab.js';

const INK0 = '#0A0C10', PANEL = '#12161D', LINE = '#28303B', TXT = '#F2EFE8', MUTE = '#9AA3AF', GREEN = '#3FBF8F';

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

/** 屏幕切换表：scan → ca → connect，0.28s 横向推入。 */
export const PHONE_SCREENS = [
  { id: 'scan', t0: 95.0 },
  { id: 'ca', t0: 97.7 },
  { id: 'connect', t0: 100.3 },
];

function screenAt(t) {
  let idx = 0;
  for (let i = 0; i < PHONE_SCREENS.length; i++) if (t >= PHONE_SCREENS[i].t0) idx = i;
  const cur = PHONE_SCREENS[idx], prev = PHONE_SCREENS[idx - 1];
  const k = cur ? clamp((t - cur.t0) / 0.28) : 1;
  return { cur: cur ? cur.id : 'scan', prev: prev ? prev.id : null, k };
}

function bellGlyph(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, 8);
  ctx.bezierCurveTo(-11, -10, -6, -16, 0, -16);
  ctx.bezierCurveTo(6, -16, 11, -10, 11, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(-14, 8, 28, 3.4);
  ctx.beginPath(); ctx.arc(0, 15, 3.2, 0, TAU); ctx.fill();
  ctx.restore();
}

function statusBar(ctx, t) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 11px Inter, sans-serif'; ctx.fillStyle = TXT;
  ctx.fillText(COPY.phone.clock, 20, 21);
  ctx.fillStyle = 'rgba(242,239,232,0.85)';
  for (let i = 0; i < 4; i++) ctx.fillRect(268 + i * 5, 24 - (4 + i * 2.4), 3.2, 4 + i * 2.4);
  ctx.strokeStyle = 'rgba(242,239,232,0.85)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(296, 22, 7.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(296, 23.4, 3.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  rrP(ctx, 306, 17, 15, 8, 2); ctx.fillRect(306, 17, 15, 8);
  ctx.fillRect(322, 19.4, 1.8, 3.2);
}

function appBar(ctx, title, right = 'scan') {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 17px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = TXT;
  ctx.fillText(title, 20, 60);
  ctx.strokeStyle = MUTE; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  if (right === 'scan') {
    rrP(ctx, 282, 50, 14, 12, 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(294, 62, 3, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  } else {
    for (const dy of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(278, 60 + dy); ctx.lineTo(302, 60 + dy); ctx.stroke(); }
  }
  ctx.strokeStyle = LINE; ctx.globalAlpha = 0.8;
  ctx.beginPath(); ctx.moveTo(0, 92.5); ctx.lineTo(330, 92.5); ctx.stroke();
  ctx.globalAlpha = 1;
}

function tabBar(ctx, active) {
  ctx.strokeStyle = LINE;
  ctx.beginPath(); ctx.moveTo(0, 646.5); ctx.lineTo(330, 646.5); ctx.stroke();
  const tabs = COPY.phone.tabs;
  tabs.forEach((label, i) => {
    const cx = 82.5 + i * 165, on = (active === 'scan' && i === 0) || (active === 'connect' && i === 1);
    const col = on ? GOLD : MUTE;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    if (i === 0) {
      rrP(ctx, cx - 10, 660, 12, 12, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 4, 658); ctx.lineTo(cx + 4, 670); ctx.moveTo(cx + 1, 658); ctx.lineTo(cx + 7, 658); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(cx - 4, 666, 7, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 14, 673); ctx.lineTo(cx + 6, 673); ctx.stroke();
    }
    ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, 690);
  });
}

function drawScan(ctx, t) {
  appBar(ctx, COPY.phone.scan.appbar, 'scan');
  // 取景面板
  rrP(ctx, 16, 104, 298, 292, 18); ctx.fillStyle = '#05070B'; ctx.fill();
  ctx.save();
  rrP(ctx, 16, 104, 298, 292, 18); ctx.clip();
  for (let i = 0; i < 90; i++) {
    const x = 16 + hash(i, 3) * 298, y = 104 + hash(i, 7) * 292;
    ctx.fillStyle = `rgba(242,239,232,${0.02 + hash(i, 11) * 0.05})`;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  // 取景四角
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  const bx = 84, by = 168, bw = 162, bh = 162, L = 24;
  for (const [cx, cy, sx, sy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(cx, cy + sy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * L, cy); ctx.stroke();
  }
  scanBeamGold(ctx, { x: bx, y: by, w: bw, h: bh }, t, 95.55, 1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 11px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(COPY.phone.scan.hint, 165, 356);
  ctx.restore();
  // 相册 / 手动输入
  [COPY.phone.scan.album, COPY.phone.scan.manual].forEach((label, i) => {
    const x = 16 + i * 154;
    rrP(ctx, x, 410, 144, 40, 20); ctx.fillStyle = PANEL; ctx.fill();
    ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, x, 410, 144, 40, 20); ctx.stroke();
    ctx.fillStyle = TXT; ctx.font = '400 12px Inter, NotoSansSC, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 72, 431);
  });
  // 最近扫码
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(COPY.phone.scan.recent, 20, 478);
  rrP(ctx, 16, 496, 298, 118, 16); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 16, 496, 298, 118, 16); ctx.stroke();
  ctx.fillStyle = MUTE; ctx.font = '400 10.5px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(COPY.phone.scan.empty.slice(0, 9), 165, 548);
  ctx.fillText(COPY.phone.scan.empty.slice(9), 165, 566);
  tabBar(ctx, 'scan');
}

function drawCa(ctx, t) {
  appBar(ctx, COPY.phone.ca.appbar, 'menu');
  // Hero 铃
  ctx.save();
  ctx.strokeStyle = rgba(GOLD, 0.35); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(165, 138, 38, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(165, 138, 46, 0, TAU); ctx.strokeStyle = rgba(GOLD, 0.16); ctx.stroke();
  ctx.restore();
  bellGlyph(ctx, 165, 138, 1.35, GOLD_LIGHT);
  // 指纹卡
  rrP(ctx, 16, 196, 298, 152, 16); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = rgba(GOLD, 0.45); ctx.lineWidth = 1.2; rrP(ctx, 16, 196, 298, 152, 16); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText(COPY.phone.ca.fingerprint, 32, 218);
  const fp = COPY.phone.fp;
  let half = Math.ceil(fp.length / 2);
  for (let i = 0; i < fp.length; i++) if (fp[i] === ':' && Math.abs(i + 1 - fp.length / 2) < Math.abs(half - fp.length / 2)) half = i + 1;
  ctx.font = '400 10.5px JetBrainsMono, monospace'; ctx.fillStyle = TXT;
  ctx.fillText(fp.slice(0, half), 32, 240);
  ctx.fillText(fp.slice(half), 32, 258);
  const mk = seg(t, 98.8, 99.4);
  if (mk > 0) {
    ctx.globalAlpha = Math.min(1, mk * 1.6);
    ctx.fillStyle = rgba(GREEN, 0.16);
    ctx.beginPath(); ctx.arc(150, 300, 12, 0, TAU); ctx.fill();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(144, 300); ctx.lineTo(149, 305); ctx.lineTo(157, 295.5); ctx.stroke();
    ctx.fillStyle = GREEN; ctx.font = '600 11px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(COPY.phone.ca.match, 168, 301);
    ctx.globalAlpha = 1;
  }
  // root 徽章
  const badges = [COPY.phone.ca.system, COPY.phone.ca.user, COPY.phone.ca.auto];
  let bx = 16;
  ctx.font = '400 9.5px Inter, NotoSansSC, sans-serif'; ctx.textBaseline = 'middle';
  badges.forEach((label, i) => {
    const w = ctx.measureText(label).width + 22;
    rrP(ctx, bx, 366, w, 24, 12); ctx.fillStyle = rgba(GOLD, i === 2 ? 0.2 : 0.1); ctx.fill();
    ctx.strokeStyle = rgba(GOLD, 0.45); ctx.lineWidth = 1; rrP(ctx, bx, 366, w, 24, 12); ctx.stroke();
    ctx.fillStyle = GOLD_LIGHT; ctx.textAlign = 'center';
    ctx.fillText(label, bx + w / 2, 379);
    bx += w + 8;
  });
  // 安装按钮
  rrP(ctx, 16, 412, 298, 52, 26); ctx.fillStyle = GOLD; ctx.fill();
  ctx.fillStyle = INK0; ctx.font = '600 15px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(COPY.phone.ca.install, 165, 439);
  // 状态面板
  rrP(ctx, 16, 486, 298, 130, 16); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 16, 486, 298, 130, 16); ctx.stroke();
  const steps = ['下载 CA', '指纹校验', '写入证书', '信任生效'];
  steps.forEach((label, i) => {
    const y = 512 + i * 26, on = i <= 2 || t > 99.6;
    ctx.fillStyle = on ? GOLD : LINE;
    ctx.beginPath(); ctx.arc(38, y, 4, 0, TAU); ctx.fill();
    if (i < 3) { ctx.strokeStyle = LINE; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(38, y + 5); ctx.lineTo(38, y + 21); ctx.stroke(); }
    ctx.fillStyle = on ? TXT : MUTE; ctx.font = '400 10.5px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, 54, y);
  });
  tabBar(ctx, 'scan');
}

function drawConnect(ctx, t) {
  appBar(ctx, COPY.phone.connect.appbar, 'menu');
  const on = t >= 100.9 ? Math.min(1, (t - 100.9) / 0.3) : 0;
  const pulseK = 1 + 0.35 * Math.max(0, Math.sin(TAU * (t - 95) * 0.9)) * on;
  // 状态
  ctx.save();
  ctx.fillStyle = rgba(GOLD, 0.35 * on * pulseK);
  ctx.beginPath(); ctx.arc(74, 128, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = lerp(0.0, 1, on) > 0.5 ? GOLD : MUTE;
  ctx.globalAlpha = on > 0.5 ? 1 : 0.5;
  ctx.beginPath(); ctx.arc(74, 128, 4.6, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 16px Inter, NotoSansSC, sans-serif';
  ctx.fillStyle = on > 0.5 ? GOLD_LIGHT : MUTE;
  ctx.fillText(on > 0.5 ? COPY.phone.connect.status : COPY.phone.connect.idle, 94, 128);
  ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
  ctx.fillText('手机流量 → 桌面代理', 20, 152);
  // 信息卡
  rrP(ctx, 16, 172, 298, 168, 16); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 16, 172, 298, 168, 16); ctx.stroke();
  const rows = [
    [COPY.phone.connect.device, COPY.phone.nickname],
    [COPY.phone.connect.proxy, COPY.phone.proxyAddr],
    [COPY.phone.connect.caState, COPY.phone.connect.installed],
  ];
  rows.forEach(([label, value], i) => {
    const y = 200 + i * 40;
    ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE; ctx.textAlign = 'left';
    ctx.fillText(label, 32, y);
    ctx.font = '400 11px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = i === 2 ? GREEN : TXT; ctx.textAlign = 'right';
    ctx.fillText(value, 298, y);
    if (i < 2) { ctx.strokeStyle = LINE; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(32, y + 16); ctx.lineTo(298, y + 16); ctx.stroke(); ctx.globalAlpha = 1; }
  });
  // 统计
  rrP(ctx, 16, 356, 298, 92, 16); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; rrP(ctx, 16, 356, 298, 92, 16); ctx.stroke();
  const stats = [[COPY.phone.connect.duration, COPY.phone.connect.durationValue], [COPY.phone.connect.up, COPY.phone.connect.upValue], [COPY.phone.connect.down, COPY.phone.connect.downValue]];
  stats.forEach(([label, value], i) => {
    const cx = 66 + i * 99;
    ctx.textAlign = 'center';
    ctx.font = '400 9.5px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = MUTE;
    ctx.fillText(label, cx, 380);
    ctx.font = '600 13px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = on > 0.5 ? GOLD_LIGHT : TXT;
    ctx.fillText(value, cx, 404);
  });
  // 主按钮
  rrP(ctx, 16, 468, 298, 52, 26); ctx.fillStyle = GOLD; ctx.fill();
  ctx.fillStyle = INK0; ctx.font = '600 15px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(on > 0.5 ? COPY.phone.connect.status : COPY.phone.connect.start, 165, 495);
  // 按压涟漪
  const rk = seg(t, 100.9, 101.5);
  if (rk > 0 && rk < 1) {
    ctx.strokeStyle = rgba(GOLD_LIGHT, 0.6 * (1 - rk)); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(165, 494, lerp(8, 60, ease.outCubic(rk)), 0, TAU); ctx.stroke();
  }
  // 断开
  rrP(ctx, 16, 532, 298, 44, 22); ctx.strokeStyle = LINE; ctx.lineWidth = 1.2; rrP(ctx, 16, 532, 298, 44, 22); ctx.stroke();
  ctx.fillStyle = MUTE; ctx.font = '400 13px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.phone.connect.disconnect, 165, 555);
  tabBar(ctx, 'connect');
}

function screenDraw(ctx, id, t) {
  if (id === 'scan') drawScan(ctx, t);
  else if (id === 'ca') drawCa(ctx, t);
  else drawConnect(ctx, t);
}

/** 手机（横版舞台里竖立）：外框 + 金边 + 屏幕三态切换。 */
export function drawPhone(ctx, o) {
  const { cx, cy, w, t, U = 1, audit, cam, W = 1920, H = 1080 } = o;
  const h = w * 2.17, x = cx - w / 2, y = cy - h / 2;
  const { cur, prev, k } = screenAt(t);
  // 外框
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.28)'; ctx.shadowBlur = 44 * U; ctx.shadowOffsetY = 24 * U;
  rrP(ctx, x, y, w, h, w * 0.12); ctx.fillStyle = '#1A2029'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = rgba(GOLD, 0.75); ctx.lineWidth = 2.2 * U;
  rrP(ctx, x, y, w, h, w * 0.12); ctx.stroke();
  rrP(ctx, x - 3 * U, y - 3 * U, 3 * U, h * 0.16, 2 * U); ctx.fillStyle = '#232B36'; ctx.fill();
  rrP(ctx, x - 3 * U, y + h * 0.2, 3 * U, h * 0.1, 2 * U); ctx.fill();
  // 屏幕
  const ix = x + w * 0.028, iy = y + w * 0.028, iw = w - w * 0.056, ih = h - w * 0.056;
  ctx.save();
  rrP(ctx, ix, iy, iw, ih, w * 0.095); ctx.clip();
  ctx.fillStyle = INK0; ctx.fillRect(ix, iy, iw, ih);
  const cs = w / 330;
  ctx.translate(ix, iy); ctx.scale(cs, cs);
  // 切屏：旧屏左出，新屏右入
  if (prev && k < 1) {
    ctx.save();
    ctx.translate(-40 * ease.inOutCubic(k), 0); ctx.globalAlpha = 1 - ease.inOutCubic(k);
    screenDraw(ctx, prev, t);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(40 * (1 - ease.outCubic(k)), 0); ctx.globalAlpha = Math.min(1, k * 1.6);
  screenDraw(ctx, cur, t);
  ctx.restore();
  // 打孔前摄
  ctx.restore();
  ctx.fillStyle = '#05070B';
  ctx.beginPath(); ctx.arc(cx, iy + 12 * U, 4.2 * U, 0, TAU); ctx.fill();
  ctx.restore();
  if (audit && cam) {
    const s0 = worldToScreen({ x: ix, y: iy }, cam, W, H);
    const s1 = worldToScreen({ x: ix + iw, y: iy + ih }, cam, W, H);
    audit.push({ x: s0.x, y: s0.y, w: s1.x - s0.x, h: s1.y - s0.y });
  }
}

/** 桌面端「移动端扫码配置」弹窗（600px 双栏）：QR 白卡 + 昵称身份条 + 地址/连接串/指纹 + 导出。 */
export function drawQrPopup(ctx, o) {
  const { cx, cy, w, t, U = 1 } = o;
  const sc = w / 640, h = 430 * sc, x = cx - w / 2, y = cy - h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.22)'; ctx.shadowBlur = 40 * U; ctx.shadowOffsetY = 20 * U;
  rrP(ctx, x, y, w, h, 22 * sc); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15,23,42,0.08)'; ctx.lineWidth = 1; rrP(ctx, x, y, w, h, 22 * sc); ctx.stroke();
  ctx.translate(x, y); ctx.scale(sc, sc);
  // 页眉
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 19px Inter, NotoSansSC, sans-serif'; ctx.fillStyle = '#111827';
  ctx.fillText(COPY.popup.title, 30, 38);
  ctx.strokeStyle = 'rgba(107,114,128,0.8)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(598, 30); ctx.lineTo(612, 44); ctx.moveTo(612, 30); ctx.lineTo(598, 44); ctx.stroke();
  // 左：QR 白卡
  rrP(ctx, 30, 72, 246, 292, 16); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.strokeStyle = 'rgba(15,23,42,0.1)'; ctx.lineWidth = 1.2; rrP(ctx, 30, 72, 246, 292, 16); ctx.stroke();
  // QR 示意模块（25×25，三角定位符）
  const qx = 55, qy = 92, qs = 196, n = 25, m = qs / n;
  const finder = (fx, fy) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(qx + fx * m, qy + fy * m, 7 * m, 7 * m);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qx + (fx + 1) * m, qy + (fy + 1) * m, 5 * m, 5 * m);
    ctx.fillStyle = '#111827';
    ctx.fillRect(qx + (fx + 2) * m, qy + (fy + 2) * m, 3 * m, 3 * m);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const inFinder = (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9);
    if (inFinder) continue;
    if (hash(i * 37 + j, 97) > 0.52) { ctx.fillStyle = '#111827'; ctx.fillRect(qx + i * m, qy + j * m, m * 0.92, m * 0.92); }
  }
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  ctx.fillStyle = '#6B7280'; ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(COPY.popup.scanHint, 153, 322);
  ctx.textAlign = 'left';
  // 右：身份条
  rrP(ctx, 292, 72, 320, 62, 14); ctx.fillStyle = '#F8FAFC'; ctx.fill();
  ctx.fillStyle = rgba(GOLD, 0.16);
  ctx.beginPath(); ctx.arc(316, 103, 19, 0, TAU); ctx.fill();
  bellGlyph(ctx, 316, 103, 0.82, GOLD);
  ctx.fillStyle = '#111827'; ctx.font = '600 15px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.phone.nickname, 344, 97);
  ctx.fillStyle = '#6B7280'; ctx.font = '400 10px Inter, NotoSansSC, sans-serif';
  ctx.fillText(COPY.popup.addr, 344, 116);
  rrP(ctx, 552, 88, 46, 26, 13); ctx.strokeStyle = 'rgba(37,99,235,0.5)'; ctx.lineWidth = 1;
  rrP(ctx, 552, 88, 46, 26, 13); ctx.stroke();
  ctx.fillStyle = '#2563EB'; ctx.font = '400 10px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(COPY.popup.reroll, 575, 101);
  ctx.textAlign = 'left';
  // 行：地址 / 连接串 / 指纹
  const rows = [
    [COPY.popup.addr, COPY.phone.proxyAddr, false],
    [COPY.popup.link, 'dingdong-proxy://v1/connect?h=192.168.31.20&p=8888', true],
    [COPY.popup.fp, COPY.phone.fp, true],
  ];
  rows.forEach(([label, value, mono], i) => {
    const ry = 158 + i * 58;
    ctx.fillStyle = '#6B7280'; ctx.font = '400 10px Inter, NotoSansSC, sans-serif';
    ctx.fillText(label, 292, ry);
    rrP(ctx, 292, ry + 10, 320, 32, 8); ctx.fillStyle = '#F8FAFC'; ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.08)'; ctx.lineWidth = 1; rrP(ctx, 292, ry + 10, 320, 32, 8); ctx.stroke();
    ctx.save();
    rrP(ctx, 292, ry + 10, 320, 32, 8); ctx.clip();
    ctx.fillStyle = '#374151';
    ctx.font = mono ? '400 10.5px JetBrainsMono, monospace' : '400 11px Inter, NotoSansSC, sans-serif';
    ctx.fillText(value, 302, ry + 26);
    ctx.restore();
  });
  // 导出按钮
  rrP(ctx, 292, 336, 150, 38, 19); ctx.fillStyle = '#2563EB'; ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '600 12px Inter, NotoSansSC, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(COPY.popup.export, 367, 355);
  ctx.restore();
}
