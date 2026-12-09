import type {FrameContext} from '../film/types';
import {clamp, outCubic, segment} from '../film/easing';

const FONT = '"Noto CJK", sans-serif';
const MONO = '"Noto Mono CJK", monospace';
const ranges: Record<string, [number, number]> = {tunnel: [4.2, 6.4], prism: [4, 6.4], hammer: [10, 12.4], reports: [4, 6.2]};

function txt(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size = 22, color = '#ddd6c9', mono = false) {
  ctx.font = `${mono ? 500 : 400} ${size}px ${mono ? MONO : FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color = 'rgba(255,255,255,.055)', stroke = 'rgba(255,255,255,.1)') {
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
}

function header(ctx: CanvasRenderingContext2D, title: string, tag: string) {
  txt(ctx, '◉', 28, 43, 21, '#e9bb68');
  txt(ctx, title, 62, 44, 25, '#f0e8d8');
  txt(ctx, tag, 580, 42, 16, '#8e999f', true);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(28, 66, 704, 1);
}

function intercept(ctx: CanvasRenderingContext2D, t: number) {
  header(ctx, '拦截 / 请求', 'HTTP · WS');
  const lines = ['GET /api/orders/42 HTTP/1.1', 'Host: shop.demo.test', 'Authorization: Bearer ••••••••', 'X-Trace: REQ-042', '', '{"role":"peer"}'];
  lines.forEach((line, i) => {
    const active = i === Math.min(lines.length - 1, Math.floor(t * 2));
    if (active) box(ctx, 28, 88 + i * 38, 704, 34, 'rgba(233,187,104,.09)', 'rgba(233,187,104,.25)');
    txt(ctx, String(i + 1).padStart(2, '0'), 40, 113 + i * 38, 16, '#667078', true);
    txt(ctx, line, 88, 113 + i * 38, 19, i === 2 ? '#f0c777' : '#bfc9cb', true);
  });
  box(ctx, 424, 342, 140, 48, 'rgba(255,255,255,.04)'); txt(ctx, '丢弃', 466, 373, 20, '#a9a9a4');
  box(ctx, 580, 342, 152, 48, 'rgba(233,187,104,.2)', '#d6a955'); txt(ctx, '转发  →', 612, 373, 20, '#f7d994');
}

function authz(ctx: CanvasRenderingContext2D, t: number) {
  header(ctx, '权限测试 / 角色矩阵', '3 MODES');
  ['多角色横向', '垂直越权', 'ID 批量替换'].forEach((label, i) => {
    box(ctx, 28 + i * 238, 84, 222, 44, i === 0 ? 'rgba(215,181,255,.14)' : 'rgba(255,255,255,.035)');
    txt(ctx, label, 48 + i * 238, 113, 19, i === 0 ? '#dfc4ff' : '#969ba0');
  });
  const roles = ['基准', '同级', '低权限', '匿名'];
  roles.forEach((role, i) => {
    txt(ctx, role, 42, 173 + i * 48, 18, '#a7b0b4');
    for (let j = 0; j < 3; j++) box(ctx, 142 + j * 112, 148 + i * 48, 88, 29, 'rgba(255,255,255,.045)');
  });
  ['空 Body', '规则组', '相似度'].forEach((label, i) => txt(ctx, label, 153 + i * 112, 137, 15, '#b8a4c9'));
  const active = Math.min(3, Math.floor(t * 1.4));
  const colors = ['#6ed69a', '#e7c867', '#ef7474', '#9a9a9a'];
  const labels = ['安全', '待确认', '疑似越权', '错误'];
  labels.forEach((label, i) => {
    box(ctx, 510, 148 + i * 48, 222, 34, i === active ? `${colors[i]}33` : 'rgba(255,255,255,.03)', i === active ? colors[i] : 'rgba(255,255,255,.08)');
    txt(ctx, label, 528, 172 + i * 48, 18, colors[i]);
  });
  txt(ctx, '红色 = 疑似越权 · 需复核', 42, 372, 19, '#ef9a9a');
}

function hammer(ctx: CanvasRenderingContext2D, t: number) {
  header(ctx, 'HAMMER / 实时结果', 'HTTP/1.1');
  box(ctx, 28, 84, 286, 280);
  ['func Attack() {', '  hammer.SetPipeline(8)', '  hammer.Queue(req, cb)', '}'].forEach((line, i) => txt(ctx, line, 44, 122 + i * 42, 17, i === 2 ? '#efbd68' : '#a9c6ca', true));
  txt(ctx, 'JSONL  ⇄  Rust tokio', 44, 322, 16, '#6ee7e0', true);
  const rows = ['200    1.2 KB    18 ms', '200    1.2 KB    21 ms', '409    312 B      17 ms', '200    1.2 KB    19 ms'];
  rows.forEach((row, i) => {
    const y = 92 + i * 51;
    box(ctx, 334, y, 398, 40, i === Math.floor(t * 3) % 4 ? 'rgba(233,187,104,.11)' : 'rgba(255,255,255,.03)');
    ctx.fillStyle = i === 2 ? '#ef7474' : '#6ed69a'; ctx.fillRect(334, y, 4, 40);
    txt(ctx, row, 354, y + 27, 17, '#c5ccca', true);
  });
  txt(ctx, 'AVG 19 ms    MAX 23 ms    RPS —', 354, 327, 16, '#e7c785', true);
  txt(ctx, '结果仅内存', 610, 370, 16, '#8f9697');
}

function reports(ctx: CanvasRenderingContext2D, t: number) {
  header(ctx, '交付 / 桌面工作台', 'RUST + VUE');
  box(ctx, 28, 84, 338, 274, 'rgba(255,255,255,.04)');
  txt(ctx, '权限测试报告', 48, 122, 22, '#f0e7d7');
  txt(ctx, 'HTML  自包含单文件', 48, 162, 17, '#a8b3b5');
  txt(ctx, 'Markdown  可编辑', 48, 198, 17, '#a8b3b5');
  ['疑似越权', '安全', '待确认'].forEach((label, i) => {
    const colors = ['#ef7474', '#6ed69a', '#e7c867'];
    box(ctx, 48, 226 + i * 36, 160, 26, `${colors[i]}22`, colors[i]); txt(ctx, label, 62, 245 + i * 36, 15, colors[i]);
  });
  box(ctx, 386, 84, 346, 274, t % 4 < 2 ? 'rgba(8,12,18,.8)' : 'rgba(230,229,216,.9)');
  const light = t % 4 >= 2;
  txt(ctx, 'DINGDONG / 工作台', 406, 120, 20, light ? '#252a2e' : '#e8dfcf');
  for (let i = 0; i < 5; i++) box(ctx, 406, 145 + i * 31, 306, 20, light ? 'rgba(30,40,45,.07)' : 'rgba(255,255,255,.06)', 'transparent');
  txt(ctx, '中文  ⇄  English', 406, 329, 16, light ? '#4c5456' : '#9eb4b6');
  txt(ctx, '系统 WebView · 亮 / 暗主题', 406, 374, 16, '#a4aaa8');
}

export function drawEvidenceMacro(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  const range = ranges[frame.shot.id];
  if (!range) return;
  const local = frame.localTime - range[0];
  const duration = range[1] - range[0];
  if (local < 0 || local > duration) return;
  const enter = outCubic(segment(local, 0, .45));
  const leave = 1 - segment(local, duration - .35, duration);
  ctx.save();
  ctx.scale(frame.width / 2560, frame.height / 1080);
  ctx.globalAlpha = clamp(Math.min(enter, leave));
  ctx.translate(1640 + (1 - enter) * 180, 155 + (1 - enter) * 35);
  ctx.transform(1, -.035, -.055, 1, 0, 0);
  ctx.scale(.96 + enter * .04, .96 + enter * .04);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 50;
  box(ctx, 0, 0, 760, 420, 'rgba(7,11,17,.94)', 'rgba(231,194,126,.38)');
  ctx.shadowBlur = 0;
  if (frame.shot.id === 'tunnel') intercept(ctx, local);
  if (frame.shot.id === 'prism') authz(ctx, local);
  if (frame.shot.id === 'hammer') hammer(ctx, local);
  if (frame.shot.id === 'reports') reports(ctx, local);
  ctx.restore();
}
