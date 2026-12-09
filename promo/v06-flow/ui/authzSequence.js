import { C, background, box, text, line, dot, shadow, progress, lerp, clamp } from '../primitives.js';

const URL = 'GET /api/orders/42';
const PLAN = Object.freeze([
  Object.freeze({ role: 'admin', name: '示例管理会话', auth: '【管理会话占位】',
    baseline: true, start: 0.8, sent: 1.3, received: 2.35, judged: 2.35, status: 200 }),
  Object.freeze({ role: 'user', name: '示例普通会话', auth: '【普通会话占位】',
    baseline: false, start: 2.9, sent: 3.4, received: 4.4, judged: 5.2, status: 200 }),
  Object.freeze({ role: 'anonymous', name: '匿名（独立选项）', auth: null,
    baseline: false, start: 3.1, sent: 3.6, received: 4.85, judged: 5.45, status: 401 }),
]);
const seconds = value => clamp(Number.isFinite(value) ? value : 0, 0, 8);

export function authzAt(t, frameTime = t) {
  const time = seconds(t), frame = seconds(frameTime);
  const results = PLAN.map(plan => {
    const returned = frame >= plan.received, judged = frame >= plan.judged;
    return {
      role: plan.role, name: plan.name, tested: true, baseline: plan.baseline,
      enabled: plan.role !== 'anonymous', baselineSelectable: plan.role !== 'anonymous',
      requestUrl: URL, requestAuth: frame >= plan.sent ? plan.auth : '【管理会话占位】',
      authRemoved: plan.role === 'anonymous' && frame >= plan.sent,
      replacing: frame >= plan.start && frame < plan.sent,
      sent: frame >= plan.sent, returned, status: returned ? plan.status : null,
      body: !returned ? null : plan.role === 'anonymous' ? '未认证 · 无订单正文' : '订单 #42 · 金额 128',
      similarity: plan.role === 'user' && frame >= 5 ? 0.98 : null,
      ruleMatched: plan.role === 'user' && judged,
      verdict: !judged ? null : plan.baseline ? '基线就绪' : plan.role === 'user' ? '疑似越权' : '安全',
      needsReview: plan.role === 'user' && judged,
      motion: {
        field: progress(time, plan.start, plan.sent - plan.start),
        outbound: progress(time, plan.sent, (plan.received - plan.sent) * 0.55),
        inbound: progress(time, plan.sent + (plan.received - plan.sent) * 0.55,
          (plan.received - plan.sent) * 0.45),
        arrival: Math.sin(Math.PI * progress(time, plan.received, 0.55)),
      },
    };
  });
  const events = PLAN.flatMap(plan => [
    { at: plan.start, type: 'replace', role: plan.role },
    { at: plan.sent, type: 'send', role: plan.role },
    { at: plan.received, type: 'response', role: plan.role },
    { at: plan.judged, type: plan.baseline ? 'baselineReady' : 'judge', role: plan.role },
  ]).filter(event => frame >= event.at).sort((a, b) => a.at - b.at);
  return {
    requestUrl: URL, baselineRole: 'admin', baselineReceived: frame >= 2.35,
    reusedSessions: ['admin', 'user'], includeAnonymous: true,
    started: frame >= 0.8, results, events,
    rule: { label: '示例规则：响应正文相似度 > 90%', threshold: 0.9 },
    complete: frame >= 5.45, needsManualReview: frame >= 5.2,
    motion: { compare: progress(time, 5, 1.15), rule: progress(time, 5.2, 1.2) },
  };
}

function layout(W, H) {
  if (W === 1080 && H === 1920) return {
    p: true, size: 36, board: [54, 388, 972, 1212],
    sourceX: 106, sourceY: 464, button: [796, 420, 190, 62],
    rowTop: 610, gap: 270, rowH: 258, testX: 132, baselineX: 232,
    nameX: 312, fieldX: 464, fieldW: 506, railStart: 114, railEnd: 968,
    headerY: 584, ruleY: 1489, footerY: 1665,
  };
  if (W === 1920 && H === 1080) return {
    p: false, size: 32, board: [80, 216, 1760, 728],
    sourceX: 126, sourceY: 284, button: [1562, 244, 230, 62],
    rowTop: 402, gap: 150, rowH: 142, testX: 144, baselineX: 234,
    nameX: 296, fieldX: 650, fieldW: 410, railStart: 624, railEnd: 1480,
    headerY: 380, ruleY: 893, footerY: 1038,
  };
  throw new RangeError('Authz sequence supports 1920x1080 or 1080x1920 only');
}

function checkbox(ctx, x, y) {
  box(ctx, x - 17, y - 17, 34, 34, 6, C.blue);
  line(ctx, [[x - 9, y], [x - 2, y + 8], [x + 10, y - 8]], C.paper, 3);
}

function pointer(ctx, g, time) {
  const [x, y, w] = g.button, u = progress(time, 0, 0.8), leave = progress(time, 1, 0.5);
  const px = lerp(x + w + 8, x + w - 38, u) + leave * 16;
  const py = lerp(y + 106, y + 39, u) + leave * 71;
  ctx.save(); ctx.translate(px, py);
  const pulse = progress(time, 0.8, 0.4);
  if (pulse > 0 && pulse < 1) {
    ctx.save(); ctx.globalAlpha *= 1 - pulse;
    ctx.beginPath(); ctx.arc(0, 0, 14 + 34 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = C.blue; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(5, 35); ctx.lineTo(14, 26);
  ctx.lineTo(26, 40); ctx.lineTo(33, 34); ctx.lineTo(22, 20); ctx.lineTo(35, 16);
  ctx.closePath(); ctx.fillStyle = C.ink; ctx.fill();
  ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
}

function header(ctx, W, H, g, assets, s) {
  const x = g.p ? 64 : 90, y = g.p ? 285 : 78;
  if (assets.logo) ctx.drawImage(assets.logo, x, y - 38, 48, 48);
  text(ctx, '叮咚 / 权限测试', x + (assets.logo ? 66 : 0), y, g.size, C.body, 600);
  text(ctx, '同一请求，三种身份。', x, g.p ? 366 : 156, g.p ? 54 : 64, C.ink, 700);
  shadow(ctx, () => box(ctx, ...g.board, 24, C.paper, C.line, 2));
  text(ctx, URL, g.sourceX, g.sourceY, g.p ? 40 : 44, C.ink, 600, 'left', true);
  text(ctx, '复用已启用会话 · URL 不变', g.sourceX, g.sourceY + 62, g.size, C.body, 600);
  const [bx, by, bw, bh] = g.button;
  box(ctx, bx, by, bw, bh, 12, s.started ? C.pale : C.blue);
  text(ctx, s.complete ? '已完成' : s.started ? '测试中' : '开始测试', bx + bw / 2, by + 43, g.size, s.started ? C.blue : C.paper, 600, 'center');
  text(ctx, '测试', g.testX, g.headerY, g.size, C.muted, 500, 'center');
  text(ctx, '基线', g.baselineX, g.headerY, g.size, C.muted, 500, 'center');
  text(ctx, g.p ? '角色 / 字段 / 响应' : '复用会话', g.nameX, g.headerY, g.size, C.muted);
  if (!g.p) {
    text(ctx, 'Authorization 替换', g.fieldX, g.headerY, g.size, C.muted);
    text(ctx, '响应 / 正文比较', 1120, g.headerY, g.size, C.muted);
    text(ctx, '判决', 1540, g.headerY, g.size, C.muted);
  }
  text(ctx, '功能演绎 · 示例数据 · 仅用于授权测试', x, g.footerY, g.size, C.muted);
}

function rowGeometry(g, index) {
  const top = g.rowTop + index * g.gap;
  return { top, first: top + 53, fieldY: g.p ? top + 70 : top + 10,
    railY: top + (g.p ? 143 : 85), responseY: top + (g.p ? 186 : 53),
    verdictY: top + (g.p ? 235 : 53) };
}

function route(ctx, g, r, geom) {
  const { railY } = geom;
  const trunkX = g.p ? 82 : 608;
  line(ctx, [[trunkX, g.sourceY + 80], [trunkX, railY], [g.railEnd, railY]], C.line, 3);
  line(ctx, [[g.railEnd - 12, railY - 7], [g.railEnd, railY], [g.railEnd - 12, railY + 7]], C.line, 3);
  if (!r.sent || r.returned) return;
  const out = r.motion.outbound, back = r.motion.inbound;
  line(ctx, [[g.railStart, railY], [lerp(g.railStart, g.railEnd, out), railY]], C.blue, 4);
  const cx = back > 0 ? lerp(g.railEnd, g.railStart, back) : lerp(g.railStart, g.railEnd, out);
  dot(ctx, cx, railY, 10, C.blue);
  dot(ctx, cx, railY, 4, C.paper);
}

function identity(ctx, g, r, geom) {
  const { first, fieldY } = geom;
  checkbox(ctx, g.testX, first - 13);
  if (r.baselineSelectable) {
    ctx.beginPath(); ctx.arc(g.baselineX, first - 13, 16, 0, Math.PI * 2);
    ctx.strokeStyle = r.baseline ? C.blue : C.muted; ctx.lineWidth = 3; ctx.stroke();
    if (r.baseline) dot(ctx, g.baselineX, first - 13, 9, C.blue);
  } else text(ctx, '—', g.baselineX, first, g.size, C.muted, 400, 'center');
  text(ctx, r.name, g.nameX, first, g.size, C.ink, 600);
  if (g.p && !r.baselineSelectable) text(ctx, '不可作基线', 778, first, g.size, C.muted);
  if (!g.p) text(ctx, r.role === 'anonymous' ? '不可选作基线' : '启用 · 复用会话', g.nameX, first + 69, g.size, C.muted);
  if (g.p) text(ctx, 'Authorization:', 124, fieldY + 43, g.size, C.body, 500, 'left', true);
  box(ctx, g.fieldX - 10, fieldY, g.fieldW, 62, 10, r.sent ? C.pale : C.bg);
  text(ctx, r.authRemoved ? '移除该字段' : r.requestAuth, g.fieldX + 7, fieldY + 43, g.size, r.sent ? C.blue : C.muted, 600);
  if (!r.replacing) return;
  const u = r.motion.field;
  const x = lerp(g.nameX, g.fieldX, u), y = lerp(first - 40, fieldY, u);
  shadow(ctx, () => box(ctx, x - 10, y, g.fieldW, 62, 10, C.paper, C.blue, 2));
  text(ctx, r.role === 'anonymous' ? '移除 Authorization' : PLAN.find(p => p.role === r.role).auth,
    x + 7, y + 43, g.size, C.blue, 600);
}

function response(ctx, g, s, r, geom) {
  const { responseY, verdictY, top } = geom;
  const rx = g.p ? 124 : 1120, vx = g.p ? 124 : 1540;
  if (!r.returned) {
    text(ctx, r.sent ? '等待响应…' : r.baseline ? '等待发送' : s.baselineReceived ? '准备组合' : '等待管理基线',
      rx, responseY, g.size, C.muted);
    return;
  }
  ctx.save(); ctx.globalAlpha *= r.motion.arrival;
  box(ctx, rx - 12, responseY - 43, g.p ? 848 : 380, 63, 10, C.pale, C.blue, 2);
  ctx.restore();
  text(ctx, String(r.status), rx, responseY, g.p ? 44 : 40, C.blue, 700, 'left', true);
  text(ctx, g.p ? r.body : r.role === 'anonymous' ? '无订单正文' : '订单 #42', rx + 112, responseY, g.size, C.body, 500);
  if (r.role === 'user' && r.similarity !== null) {
    const cx = g.p ? 716 : 1120, cy = g.p ? verdictY : top + 122;
    text(ctx, '相似度 98%', cx, cy, g.size, C.blue, 700);
  }
  if (r.verdict === null) {
    text(ctx, g.p ? '响应已到达 · 尚未判决' : '待比对', vx, g.p ? verdictY : top + 122, g.size, C.muted);
    return;
  }
  const verdictColor = r.needsReview ? '#B91C1C' : r.role === 'anonymous' ? '#166534' : C.blue;
  text(ctx, r.needsReview && g.p ? '疑似越权 · 需人工复核' : r.verdict, vx, verdictY, g.size, verdictColor, 700);
  if (!g.p && r.needsReview) text(ctx, '需人工复核', vx, top + 122, g.size, C.body, 600);
  if (g.p && r.role === 'anonymous') text(ctx, '401 · 未返回订单', 370, verdictY, g.size, C.body);
}

function comparison(ctx, g, s) {
  if (!s.results[1].returned) return;
  const a = rowGeometry(g, 0), b = rowGeometry(g, 1);
  const x = g.p ? 978 : 1508;
  const y1 = a.responseY - 15, y2 = b.responseY - 15;
  line(ctx, [[x - 12, y1], [x, y1], [x, y2], [x - 12, y2]], C.line, 3);
  const p = s.motion.compare;
  line(ctx, [[x, y1], [x, lerp(y1, y2, p)]], C.blue, 4);
  dot(ctx, x, lerp(y1, y2, p), 7, C.blue);
  if (s.results[1].ruleMatched) {
    const barX = g.p ? 124 : 1120, barW = g.p ? 825 : 365;
    line(ctx, [[barX, b.responseY + 10], [barX + barW * s.motion.rule, b.responseY + 10]], C.blue, 4);
  }
}

function rule(ctx, g, s) {
  const x = g.p ? 106 : 126;
  line(ctx, [[x, g.ruleY - 44], [g.board[0] + g.board[2] - 36, g.ruleY - 44]], C.line, 2);
  text(ctx, s.rule.label, x, g.ruleY, g.size, C.blue, 600);
  const note = s.needsManualReview ? '200 ≠ 漏洞 · 疑似结果需人工复核' : '先收响应，再比正文；200 ≠ 漏洞';
  text(ctx, note, g.p ? x : 944, g.p ? g.ruleY + 62 : g.ruleY, g.size, C.body, 600);
}

export function drawAuthzSequence(ctx, W, H, t, assets = {}, options = {}) {
  const g = layout(W, H), s = authzAt(t, options.frameTime ?? t);
  ctx.save(); background(ctx, W, H); header(ctx, W, H, g, assets, s);
  for (const [index, r] of s.results.entries()) {
    const geom = rowGeometry(g, index);
    box(ctx, 96, geom.top, W - 192, g.rowH, 0, index % 2 ? C.bg : C.paper);
    line(ctx, [[96, geom.top], [W - 96, geom.top]], C.line, 2);
    route(ctx, g, r, geom); identity(ctx, g, r, geom); response(ctx, g, s, r, geom);
  }
  comparison(ctx, g, s); rule(ctx, g, s); pointer(ctx, g, seconds(t));
  const x = g.p ? 64 : 90, y = g.p ? 1610 : 975;
  if (!options.film) {
    box(ctx, x, y, W - x * 2, 5, 2, C.line);
    box(ctx, x, y, (W - x * 2) * clamp(seconds(t) / 8), 5, 2, C.blue);
  }
  ctx.restore();
  return s;
}
