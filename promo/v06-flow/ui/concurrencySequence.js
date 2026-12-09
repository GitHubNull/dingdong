import { C, background, box, clamp, dot, lerp, line, progress, shadow, text } from '../primitives.js';
import { binaryTrain, measureRoute } from './dataFlow.js';

// Local illustration only: no requests, clocks, accumulated frames, or measured performance.
const EVENTS = Object.freeze({ launch: 1.8, send: 2.05, target: 3.05, mark: 5.95, detail: 6.85 });
const BUSINESS_ID = 'B-1042';
const REQUEST = Object.freeze([
  'POST /api/submit HTTP/1.1', 'Host: demo.example',
  `Idempotency-Key: ${BUSINESS_ID}`, `{"business_id":"${BUSINESS_ID}"}`,
]);
// Verified against src/backend/src/hammer/templates/idempotency_test.go.
// Two local excerpts, not a complete runnable script; 6 is this illustration's parameter.
const SCRIPT = Object.freeze([
  'func Attack() {', '  hammer.SetConcurrency(6)',
  'hammer.Queue(req,', '  func(resp *hammer.Response) {', '    status := resp.StatusCode',
]);

export function concurrencyAt(t, frameTime = t) {
  const time = clamp(t, 0, 8), frame = clamp(frameTime, 0, 8);
  const launched = frame >= EVENTS.launch;
  const results = Array.from({ length: 6 }, (_, i) => {
    const replyAt = 3.15 + i * 0.28, returnAt = 4 + i * 0.28;
    const sent = launched && frame >= EVENTS.send;
    const returned = sent && frame >= returnAt;
    const status = returned ? (i < 2 ? 200 : 409) : null;
    return { id: i + 1, businessId: BUSINESS_ID, sent, returned, status,
      marked: returned && status === 200 && frame >= EVENTS.mark,
      serverReplied: sent && frame >= replyAt,
      events: { send: EVENTS.send, target: EVENTS.target, reply: replyAt, return: returnAt } };
  });
  const received = results.filter(row => row.returned).length;
  const marked = results.filter(row => row.marked).length;
  return { time, frameTime: frame, launched, results, received, marked,
    detailOpen: marked === 2 && frame >= EVENTS.detail, events: { ...EVENTS } };
}

function layout(p) {
  return p ? {
    w: 1080, h: 1920, p, font: 36, x: 48, y: 364, width: 984, height: 1186,
    bodyY: 516, bodyH: 1008, run: [822, 385, 182, 62],
    lanes: { x1: 164, x2: 914, y: 632, step: 74, labelY: 559 },
    table: { x: 76, y: 1068, w: 928, head: 1150, first: 1200, step: 50 },
    mark: [752, 1063, 252, 58], drawer: [76, 1222, 928, 302],
  } : {
    w: 1920, h: 1080, p, font: 30, x: 76, y: 160, width: 1768, height: 826,
    bodyY: 308, bodyH: 650, run: [1624, 181, 188, 60],
    lanes: { x1: 178, x2: 798, y: 414, step: 80, labelY: 341 },
    table: { x: 928, y: 314, w: 884, head: 418, first: 485, step: 66 },
    mark: [1452, 313, 360, 60], drawer: [928, 537, 884, 416],
  };
}

function button(ctx, rect, label, size, active = false) {
  const [x, y, w, h] = rect;
  box(ctx, x, y, w, h, 10, active ? C.blue : C.paper, C.blue, 2);
  text(ctx, label, x + w / 2, y + h / 2 + size * 0.34, size,
    active ? C.paper : C.blue, 600, 'center');
}

function chrome(ctx, l, state, assets) {
  const { p, font: f, x, y, width: w } = l;
  const titleY = p ? 281 : 101;
  if (assets.logo) ctx.drawImage(assets.logo, x, titleY - 41, 48, 48);
  text(ctx, '并发测试', x + (assets.logo ? 66 : 0), titleY, 48, C.ink, 700);
  const headline = state.detailOpen ? '展开报文，核对实际业务是否重复生效'
    : state.marked ? '两条 200，同一业务 ID：人工复核'
      : state.launched ? '同时出发，差异逐条显现' : '一份报文，六路并发，逐条复核';
  text(ctx, headline, p ? x : 432, p ? 337 : 100, f, C.body, 500);
  shadow(ctx, () => box(ctx, x, y, w, l.height, 18, C.paper, C.line, 2), 0.07);
  text(ctx, '接口幂等性并发检测', x + 28, y + 60, p ? 38 : 36, C.ink, 600);
  if (!p) text(ctx, 'Go 内置模板 · 演绎参数 6', x + 472, y + 60, f, C.muted);
  button(ctx, l.run, state.launched ? (state.received === 6 ? '已结束' : '运行中') : '运行', f, true);
  line(ctx, [[x + 1, y + 98], [x + w - 1, y + 98]], C.line, 2);
  text(ctx, 'POST /api/submit', x + 28, y + 140, p ? 38 : 34, C.blue, 600, 'left', true);
  text(ctx, 'demo.example', x + w - 28, y + 140, p ? 38 : 34, C.body, 500, 'right', true);
  if (p) {
    text(ctx, '示例数据，非性能成绩', x, 1606, 36, C.body);
    text(ctx, '仅用于授权测试', x, 1660, 36, C.muted);
  } else {
    text(ctx, '示例数据，非性能成绩', x, 1040, 30, C.body);
    text(ctx, '仅用于授权测试', x + w, 1040, 30, C.muted, 400, 'right');
  }
}

function editor(ctx, l) {
  const { p, font: f, x } = l;
  const rawX = x + 32, codeX = p ? rawX : 966;
  text(ctx, '原始报文 · 六次复用', rawX, p ? 560 : 354, f, C.body, 600);
  REQUEST.forEach((value, i) => text(ctx, value, rawX, (p ? 622 : 418) + i * (p ? 52 : 54),
    p ? 38 : 32, i === 0 ? C.blue : C.ink, 500, 'left', true));
  const headerY = p ? 902 : 354;
  if (p) line(ctx, [[rawX, 834], [l.x + l.width - 32, 834]], C.line, 2);
  else line(ctx, [[906, 320], [906, 912]], C.line, 2);
  text(ctx, 'Go 脚本局部 · 并发数 6', codeX, headerY, f, C.body, 600);
  SCRIPT.forEach((value, i) => {
    const gap = i >= 2 ? (p ? 44 : 36) : 0;
    text(ctx, value, codeX, headerY + 64 + i * (p ? 51 : 48) + gap,
      p ? 36 : 30, i === 1 || i === 2 ? C.blue : C.ink, 500, 'left', true);
  });
  text(ctx, '片段省略了请求准备与回调收尾', codeX, p ? 1325 : 775, f, C.muted);
  text(ctx, '同一业务 ID，观察返回再复核', rawX, p ? 1436 : 908, p ? 38 : 34, C.blue, 600);
}

// Make the last bit, rather than just the leading bit, arrive at the discrete event.
function bits(ctx, measured, time, start, finish, reverse, side, size, color) {
  const spacing = Math.max(0.055, size * 1.15 / measured.length);
  const count = Math.max(3, Math.floor(0.55 / spacing));
  const headEnd = start + (finish - start) / (1 + (count - 1) * spacing);
  for (const sample of binaryTrain(time, start, headEnd, reverse, spacing)) {
    const point = measured.pointAt(sample.u, side);
    ctx.save(); ctx.globalAlpha *= sample.alpha;
    text(ctx, sample.bit, point.x, point.y + size * 0.34, size, color, 600, 'center', true);
    ctx.restore();
  }
}

function channels(ctx, l, state) {
  const { x1, x2, y, step, labelY } = l.lanes, f = l.font;
  text(ctx, '请求发出', x1 - 16, labelY, f, C.blue, 600);
  text(ctx, '示例目标', x2 + 10, labelY, f, C.body, 600, 'right');
  state.results.forEach((row, i) => {
    const cy = y + step * i, side = l.p ? 19 : 17;
    const route = [[x1, cy], [lerp(x1, x2, 0.33), cy], [lerp(x1, x2, 0.66), cy], [x2, cy]];
    const measured = measureRoute(route);
    for (const offset of [-side, side]) {
      line(ctx, [[x1, cy + offset], [x2, cy + offset]], C.bg, l.p ? 37 : 33);
      line(ctx, [[x1, cy + offset], [x2, cy + offset]], C.line, 1);
    }
    text(ctx, String(row.id).padStart(2, '0'), x1 - 34, cy + 12, f, row.sent ? C.blue : C.muted, 600, 'right', true);
    line(ctx, [[x2 - 11, cy - side - 7], [x2, cy - side], [x2 - 11, cy - side + 7]], C.blue, 2);
    line(ctx, [[x1 + 11, cy + side - 7], [x1, cy + side], [x1 + 11, cy + side + 7]], C.body, 2);
    if (row.sent && !row.serverReplied) bits(ctx, measured, state.time, row.events.send,
      row.events.target, false, -side, f, C.blue);
    if (row.serverReplied && !row.returned) bits(ctx, measured, state.time, row.events.reply,
      row.events.return, true, side, f, C.ink);
    const pulse = row.serverReplied ? 1 - progress(state.time, row.events.reply, 0.35) : 0;
    dot(ctx, x2 + 20, cy, 5 + pulse * 7, row.serverReplied ? C.ink : C.line);
    if (row.returned) dot(ctx, x1 - 8, cy + side, 5, row.marked ? C.blue : C.body);
  });
  if (!l.p) text(ctx, '蓝 01 去 · 墨 01 回', x1 - 16, 923, f, C.muted);
}

function resultsTable(ctx, l, state) {
  const { x, y, w, head, first, step } = l.table, f = l.font;
  text(ctx, `结果 ${state.received} / 6`, x + 12, y + (l.p ? 35 : 43), f + 2, C.ink, 600);
  if (state.received === 6) button(ctx, l.mark, state.marked ? '待复核 2 条' : '标记 2 条', f, !!state.marked);
  const columns = [x + 12, x + 112, x + w * 0.59, x + w * 0.79];
  ['序号', '业务 ID', '状态', '标记'].forEach((value, i) => text(ctx, value, columns[i], head, f, C.muted, 500));
  line(ctx, [[x, head + 16], [x + w, head + 16]], C.line, 2);
  state.results.forEach((row, i) => {
    const baseline = first + i * step;
    line(ctx, [[x, baseline + 17], [x + w, baseline + 17]], C.line, 1);
    if (!row.returned) return;
    const reveal = progress(state.time, row.events.return, 0.18);
    ctx.save(); ctx.translate((1 - reveal) * 24, 0);
    if (row.marked) box(ctx, x, baseline - f - 6, w, step - 2, 5, C.pale);
    else if (reveal < 1) {
      ctx.save(); ctx.globalAlpha *= 1 - reveal;
      box(ctx, x, baseline - f - 6, w, step - 2, 5, C.pale); ctx.restore();
    }
    const values = [String(row.id).padStart(2, '0'), row.businessId, String(row.status), row.marked ? '待复核' : '—'];
    values.forEach((value, n) => text(ctx, value, columns[n], baseline, f,
      row.marked || (n === 2 && row.status === 200) ? C.blue : C.body, row.marked ? 600 : 400, 'left', n < 3));
    ctx.restore();
  });
  if (!l.p && !state.detailOpen) {
    text(ctx, state.marked ? '仅标记线索，不自动判定漏洞' : '响应逐条抵达，结果逐行入表', x + 12, 931, f, C.body);
  }
}

function detail(ctx, l, state) {
  if (!state.detailOpen) return;
  const [x, y, w, h] = l.drawer, f = l.font;
  ctx.save(); ctx.translate(0, (1 - progress(state.time, EVENTS.detail, 0.3)) * h);
  shadow(ctx, () => box(ctx, x, y, w, h, 12, C.paper, C.blue, 2), 0.08);
  text(ctx, '报文详情 · #01', x + 24, y + 45, f, C.blue, 600);
  const values = l.p ? [
    'HTTP/1.1 200 OK', `{"business_id":"${BUSINESS_ID}"}`,
  ] : [REQUEST[0], REQUEST[2], 'HTTP/1.1 200 OK', `{"business_id":"${BUSINESS_ID}"}`];
  values.forEach((value, i) => text(ctx, value, x + 24, y + 101 + i * 49, f,
    value.startsWith('HTTP') ? C.blue : C.ink, 500, 'left', true));
  text(ctx, '核对实际业务是否重复生效', x + 24, y + h - 34, f, C.body, 500);
  ctx.restore();
}

function cursor(ctx, l, state) {
  const center = rect => [rect[0] + rect[2] * 0.6, rect[1] + rect[3] * 0.6];
  const run = center(l.run), mark = center(l.mark);
  const row = [l.table.x + l.table.w * 0.64, l.table.first - 12];
  const origin = [l.x + l.width * 0.6, l.y + l.height * 0.44];
  let a = origin, b = run, amount = progress(state.time, 0.7, 0.8);
  if (state.time >= 4.9) { a = run; b = mark; amount = progress(state.time, 4.9, 0.65); }
  if (state.time >= 6.2) { a = mark; b = row; amount = progress(state.time, 6.2, 0.5); }
  const x = lerp(a[0], b[0], amount), y = lerp(a[1], b[1], amount);
  ctx.save();
  for (const at of [EVENTS.launch, EVENTS.mark, EVENTS.detail]) {
    if (state.frameTime < at) continue;
    const phase = clamp((state.time - at) / 0.34);
    if (phase >= 1) continue;
    ctx.save(); ctx.globalAlpha *= 1 - phase;
    ctx.beginPath(); ctx.arc(x, y, 11 + phase * 27, 0, Math.PI * 2);
    ctx.strokeStyle = C.blue; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
  }
  ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, 33); ctx.lineTo(13, 25);
  ctx.lineTo(22, 39); ctx.lineTo(29, 34); ctx.lineTo(20, 20); ctx.lineTo(32, 18); ctx.closePath();
  ctx.fillStyle = C.ink; ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.fill(); ctx.stroke(); ctx.restore();
}

export function drawConcurrencySequence(ctx, W, H, t, assets = {}, options = {}) {
  const l = layout(H > W), state = concurrencyAt(t, options.frameTime ?? t);
  const scale = Math.min(W / l.w, H / l.h);
  ctx.save(); background(ctx, W, H);
  ctx.translate((W - l.w * scale) / 2, (H - l.h * scale) / 2); ctx.scale(scale, scale);
  chrome(ctx, l, state, assets);
  ctx.save(); ctx.beginPath(); ctx.rect(l.x + 2, l.bodyY, l.width - 4, l.bodyH); ctx.clip();
  const change = state.launched ? progress(state.time, EVENTS.launch, 0.28) : 0;
  if (change < 1) {
    ctx.save(); ctx.globalAlpha *= 1 - change; ctx.translate(0, -change * 18); editor(ctx, l); ctx.restore();
  }
  if (state.launched) {
    ctx.save(); ctx.globalAlpha *= change;
    channels(ctx, l, state); resultsTable(ctx, l, state); detail(ctx, l, state); ctx.restore();
  }
  ctx.restore(); cursor(ctx, l, state); ctx.restore();
  return state;
}
