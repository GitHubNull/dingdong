import { C, background, box, dot, line, shadow, text } from '../primitives.js';

// Vector-only feature interpretations, not product screenshots. No usable credentials.
const ROLES = [
  { name: '示例管理会话', short: '管理基线', auth: 'Authorization', code: '200', verdict: '基线响应', color: C.blue },
  { name: '示例普通会话', short: '普通会话', auth: 'Authorization', code: '200', verdict: '疑似越权', color: '#B91C1C' },
  { name: '匿名', short: '匿名', auth: '移除该字段', code: '401', verdict: '安全', color: '#166534' },
];
const CONTENTS = [
  ['HTTP 历史', false], ['项目规则', true], ['项目会话', true], ['重放状态', false],
];

function arrow(ctx, points, color = C.blue, width = 3) {
  line(ctx, points, color, width);
  const [x, y] = points[points.length - 1], [px, py] = points[points.length - 2];
  const a = Math.atan2(y - py, x - px), r = 10;
  line(ctx, [[x - r * Math.cos(a - 0.55), y - r * Math.sin(a - 0.55)],
    [x, y], [x - r * Math.cos(a + 0.55), y - r * Math.sin(a + 0.55)]], color, width);
}

function selection(ctx, x, y, radio, selected = true) {
  if (radio) {
    ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fillStyle = C.paper; ctx.fill();
    ctx.strokeStyle = selected ? C.blue : '#A5B2C4'; ctx.lineWidth = 2; ctx.stroke();
    if (selected) dot(ctx, x, y, 7);
  } else {
    box(ctx, x - 16, y - 16, 32, 32, 7, C.blue);
    line(ctx, [[x - 8, y], [x - 2, y + 6], [x + 9, y - 7]], C.paper, 3);
  }
}

function heading(ctx, portrait, title, logo) {
  const x = portrait ? 64 : 92, y = portrait ? 280 : 80;
  if (logo) ctx.drawImage(logo, x, y - 38, 48, 48);
  text(ctx, '叮咚', x + (logo ? 62 : 0), y, 34, C.ink, 600);
  text(ctx, '功能局部演绎', portrait ? 1016 : 1828, y, 32, C.muted, 400, 'right');
  text(ctx, title, x, portrait ? 398 : 218, portrait ? 64 : 80, C.ink, 700);
}

function workbench(ctx, x, y, w, h) {
  shadow(ctx, () => box(ctx, x, y, w, h, 24, C.paper, C.line));
  box(ctx, x + 32, y + 28, 6, 40, 3, C.blue);
  text(ctx, '会话管理 → 权限测试', x + 56, y + 60, 36, C.ink, 600);
  line(ctx, [[x, y + 92], [x + w, y + 92]]);
}

function identityWide(ctx) {
  workbench(ctx, 92, 294, 1736, 664);
  text(ctx, 'GET /api/orders/42', 1788, 354, 32, C.body, 500, 'right', true);
  const cols = [210, 354, 422, 756];
  text(ctx, '测试角色', cols[0], 440, 30, C.muted, 500, 'center');
  text(ctx, '基线', cols[1], 440, 30, C.muted, 500, 'center');
  text(ctx, '角色名', cols[2], 440, 30, C.muted, 500);
  text(ctx, '字段摘要', cols[3], 440, 30, C.muted, 500);
  text(ctx, '响应与判决', 1338, 440, 30, C.muted, 500);
  box(ctx, 128, 470, 978, 360, 14, C.bg);
  box(ctx, 1320, 470, 468, 360, 14, '#F7F9FC');
  // A common request spine fans out; each matrix row keeps its own response lane.
  line(ctx, [[1210, 388], [1210, 770]], '#B3C9EC', 3);
  ROLES.forEach((role, i) => {
    const y = 530 + i * 120;
    if (i === 1) box(ctx, 1320, y - 58, 468, 116, 0, '#EAF1FF');
    if (i) {
      line(ctx, [[148, y - 60], [1086, y - 60]]);
      line(ctx, [[1340, y - 60], [1768, y - 60]]);
    }
    selection(ctx, cols[0], y, false);
    if (i < 2) selection(ctx, cols[1], y, true, i === 0);
    text(ctx, role.name, cols[2], y + 12, 36, C.ink, 600);
    text(ctx, role.auth, cols[3], y + 11, 32, C.body);
    dot(ctx, 1106, y, 5, role.color);
    arrow(ctx, [[1114, y], [1210, y], [1310, y]], role.color);
    dot(ctx, 1210, y, 6, role.color);
    text(ctx, role.code, 1342, y + 19, 58, role.color, 700, 'left', true);
    const label = i === 0 ? role.short : `${role.short} · ${role.verdict}`;
    text(ctx, label, 1474, y + 12, 32, role.color, 600);
  });
  line(ctx, [[128, 862], [1788, 862]]);
  text(ctx, '示例判决，需人工复核', 132, 919, 36, C.body, 500);
  text(ctx, '仅用于授权测试', 1788, 919, 30, C.muted, 400, 'right');
  text(ctx, '示例规则：响应相似度大于 90% · 普通会话 98%', 96, 1010, 32, C.muted);
}

function identityTall(ctx) {
  workbench(ctx, 56, 456, 968, 1052);
  const cols = [148, 276, 338, 660];
  text(ctx, '测试角色', cols[0], 598, 32, C.muted, 500, 'center');
  text(ctx, '基线', cols[1], 598, 32, C.muted, 500, 'center');
  text(ctx, '角色名', cols[2], 598, 32, C.muted, 500);
  text(ctx, '字段摘要', cols[3], 598, 32, C.muted, 500);
  box(ctx, 80, 624, 858, 348, 14, C.bg);
  ROLES.forEach((role, i) => {
    const y = 682 + i * 116, lane = 974 + i * 16, turn = 1010 + i * 32;
    if (i) line(ctx, [[100, y - 58], [916, y - 58]]);
    selection(ctx, cols[0], y, false);
    if (i < 2) selection(ctx, cols[1], y, true, i === 0);
    text(ctx, role.name, cols[2], y + 12, 36, C.ink, 600);
    text(ctx, role.auth, cols[3], y + 11, 32, C.body);
    // Nested elbows avoid crossings: the upper row reaches the leftmost result.
    dot(ctx, 938, y, 5, role.color);
    arrow(ctx, [[946, y], [lane, y], [lane, turn], [236 + i * 304, turn],
      [236 + i * 304, 1140]], role.color, 3);
  });
  // One continuous result surface, not three detached feature cards.
  box(ctx, 84, 1152, 912, 252, 16, C.bg);
  box(ctx, 388, 1152, 304, 252, 0, '#EAF1FF');
  ROLES.forEach((role, i) => {
    const x = 236 + i * 304;
    line(ctx, [[x - 126, 1152], [x + 126, 1152]], role.color, 4);
    if (i) line(ctx, [[x - 152, 1176], [x - 152, 1380]]);
    text(ctx, role.short, x, 1210, 36, C.body, 600, 'center');
    text(ctx, role.code, x, 1300, 76, role.color, 700, 'center', true);
    text(ctx, role.verdict, x, 1365, 36, role.color, 600, 'center');
  });
  text(ctx, '示例判决，需人工复核', 100, 1467, 36, C.body, 500);
  text(ctx, '示例规则：响应相似度大于 90%', 64, 1570, 32, C.muted);
  text(ctx, '普通会话 98% · 结果示例', 64, 1615, 32, C.muted);
  text(ctx, '仅用于授权测试', 64, 1660, 32, C.muted);
}

function laptop(ctx, x, y, w, h, label, action) {
  text(ctx, label, x + w / 2, y - 22, 34, C.body, 600, 'center');
  box(ctx, x, y, w, h, 16, '#E9EEF5', '#BCC8D9', 2);
  box(ctx, x + 10, y + 10, w - 20, h - 26, 10, C.paper);
  text(ctx, action, x + w / 2, y + h / 2 + 7, 36, C.blue, 600, 'center');
  box(ctx, x - 12, y + h - 2, w + 24, 12, 6, '#C5D0DE');
  line(ctx, [[x + w * 0.39, y + h], [x + w * 0.61, y + h]], '#8C9FB9', 3);
}

function fileShell(ctx, x, y, w, h) {
  const fold = 72;
  const outline = () => {
    ctx.beginPath(); ctx.moveTo(x + 22, y); ctx.lineTo(x + w - fold, y);
    ctx.lineTo(x + w, y + fold); ctx.lineTo(x + w, y + h - 22);
    ctx.quadraticCurveTo(x + w, y + h, x + w - 22, y + h);
    ctx.lineTo(x + 22, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - 22);
    ctx.lineTo(x, y + 22); ctx.quadraticCurveTo(x, y, x + 22, y); ctx.closePath();
    ctx.fillStyle = C.paper; ctx.fill(); ctx.strokeStyle = '#B6C9E5'; ctx.lineWidth = 2; ctx.stroke();
  };
  shadow(ctx, outline, 0.12);
  ctx.beginPath(); ctx.moveTo(x + w - fold, y); ctx.lineTo(x + w - fold, y + fold);
  ctx.lineTo(x + w, y + fold); ctx.closePath(); ctx.fillStyle = C.pale; ctx.fill();
  line(ctx, [[x + w - fold, y], [x + w - fold, y + fold], [x + w, y + fold]], '#B6C9E5');
  // The exposed spine belongs to this single engineering file.
  box(ctx, x + 1, y + 32, 8, h - 64, 4, C.blue);
}

function fileContents(ctx, x, y, w, rowH, portrait) {
  CONTENTS.forEach(([label, override], i) => {
    const top = y + i * rowH, cy = top + rowH / 2;
    if (i % 2 === 0) box(ctx, x, top, w, rowH, 0, '#F5F8FC');
    if (i) line(ctx, [[x + 22, top], [x + w - 22, top]]);
    // Cutaway tabs remain attached to the file's interior edge.
    box(ctx, x, cy - 18, 10, 36, 3, C.blue);
    text(ctx, label, x + 34, cy + 14, portrait ? 42 : 40, C.ink, 600);
    if (override) {
      text(ctx, '项目级覆盖已保存', x + w - 24, cy + 12, portrait ? 32 : 30,
        C.blue, 500, 'right');
    }
  });
}

function projectWide(ctx) {
  laptop(ctx, 104, 492, 276, 160, '原电脑', '保存工程');
  laptop(ctx, 1540, 492, 276, 160, '另一台电脑', '打开工程');
  arrow(ctx, [[398, 574], [458, 574]], C.blue, 4);
  arrow(ctx, [[1462, 574], [1522, 574]], C.blue, 4);
  fileShell(ctx, 474, 302, 972, 582);
  text(ctx, '验证记录.ddproj', 520, 376, 48, C.ink, 600);
  text(ctx, '工程剖面', 1352, 375, 32, C.muted, 400, 'right');
  line(ctx, [[502, 416], [1418, 416]]);
  fileContents(ctx, 504, 430, 912, 104, false);
  line(ctx, [[92, 938], [1828, 938]]);
  text(ctx, '并发测试与攻击记录不随工程保存', 92, 1000, 34, C.body, 500);
  text(ctx, '会话凭证明文，分享前检查', 1828, 1000, 34, C.body, 500, 'right');
}

function projectTall(ctx) {
  laptop(ctx, 84, 508, 280, 122, '原电脑', '保存工程');
  laptop(ctx, 716, 508, 280, 122, '另一台电脑', '打开工程');
  // Save into, then open from, the same file. No duplicate .ddproj symbol.
  arrow(ctx, [[224, 646], [224, 674], [436, 674], [436, 714]], C.blue, 4);
  arrow(ctx, [[744, 714], [744, 674], [856, 674], [856, 646]], C.blue, 4);
  fileShell(ctx, 94, 728, 892, 712);
  text(ctx, '验证记录.ddproj', 140, 806, 52, C.ink, 600);
  text(ctx, '工程剖面', 140, 858, 32, C.muted);
  line(ctx, [[124, 886], [956, 886]]);
  fileContents(ctx, 124, 898, 832, 128, true);
  line(ctx, [[64, 1486], [1016, 1486]]);
  text(ctx, '并发测试与攻击记录不随工程保存', 64, 1548, 36, C.body, 500);
  text(ctx, '会话凭证明文，分享前检查', 64, 1612, 36, C.body, 500);
}

/** Draw an independent 16:9 or 9:16 layout; portrait copy stays inside y=230..1690. */
export function drawValueFrame(ctx, W, H, kind, assets = {}) {
  if (kind !== 'identity' && kind !== 'project') throw new RangeError(`Unknown value frame: ${kind}`);
  if (!(W > 0 && H > 0)) throw new RangeError('Frame dimensions must be positive');
  const portrait = H > W, baseW = portrait ? 1080 : 1920, baseH = portrait ? 1920 : 1080;
  ctx.save();
  try {
    ctx.scale(W / baseW, H / baseH);
    background(ctx, baseW, baseH);
    heading(ctx, portrait, kind === 'identity' ? '身份不同，结果并排。' : '换台电脑，接着验证。', assets?.logo);
    if (kind === 'identity') (portrait ? identityTall : identityWide)(ctx);
    else (portrait ? projectTall : projectWide)(ctx);
  } finally {
    ctx.restore();
  }
}
