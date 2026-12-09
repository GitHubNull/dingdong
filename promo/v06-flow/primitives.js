export const C = Object.freeze({
  bg: '#F4F7FB', paper: '#FFFFFF', ink: '#111827', body: '#374151', muted: '#6B7280',
  blue: '#2563EB', pale: '#DBEAFE', line: '#DCE3ED', gold: '#C9A45C',
  mobile: '#0A0C10', mobileCard: '#12161D', mobileText: '#F2EFE8', mobileMuted: '#9AA3AF',
});
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const lerp = (a, b, p) => a + (b - a) * p;
export const ease = p => { const v = clamp(p); return v * v * (3 - 2 * v); };
export const progress = (t, start, duration) => ease((t - start) / duration);

export function box(ctx, x, y, w, h, r = 0, fill = null, stroke = null, lineWidth = 1) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}
export function text(ctx, str, x, y, size = 24, color = C.ink, weight = 400, align = 'left', mono = false) {
  ctx.font = `${weight} ${size}px ${mono ? 'JetBrainsMono' : 'Inter'}, NotoSansSC, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
export function line(ctx, points, color = C.line, width = 2) {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.stroke();
}
export function dot(ctx, x, y, r, fill = C.blue) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
export function shadow(ctx, draw, strength = 0.10) {
  ctx.save(); ctx.shadowColor = `rgba(28, 49, 82, ${strength})`; ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20; draw(); ctx.restore();
}
export function badge(ctx, label, x, y, { size = 18, fill = C.pale, color = C.blue, pad = 14 } = {}) {
  ctx.font = `600 ${size}px Inter, NotoSansSC, sans-serif`;
  const w = ctx.measureText(label).width + pad * 2, h = size + 18;
  box(ctx, x, y, w, h, h / 2, fill); text(ctx, label, x + pad, y + size + 5, size, color, 600);
  return w;
}
export function bezierPoint(points, t) {
  const v = clamp(t), q = 1 - v;
  return { x: q ** 3 * points[0][0] + 3 * q ** 2 * v * points[1][0] + 3 * q * v ** 2 * points[2][0] + v ** 3 * points[3][0],
    y: q ** 3 * points[0][1] + 3 * q ** 2 * v * points[1][1] + 3 * q * v ** 2 * points[2][1] + v ** 3 * points[3][1] };
}
export function curve(ctx, points, color = C.blue, width = 3) {
  ctx.beginPath(); ctx.moveTo(...points[0]); ctx.bezierCurveTo(...points[1], ...points[2], ...points[3]);
  ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.stroke();
}
export function background(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W * 0.25, H);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#EDF1F6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
export function brand(ctx, W, H, logo, label, portrait) {
  const x = portrait ? 74 : 94, y = portrait ? 280 : 76;
  ctx.drawImage(logo, x, y - 37, 48, 48);
  text(ctx, '叮咚', x + 62, y, portrait ? 34 : 30, C.ink, 600);
  text(ctx, 'DINGDONG', x + 142, y, 16, C.muted, 600);
  text(ctx, label, W - x, y, portrait ? 17 : 18, C.muted, 400, 'right', true);
}
export function footer(ctx, W, H, portrait) {
  const y = portrait ? H - 239 : H - 55;
  text(ctx, '功能演绎 · 示例数据 · 仅用于授权测试', portrait ? 74 : 94, y, portrait ? 28 : 17, C.muted);
  text(ctx, 'WEB + ANDROID', W - (portrait ? 74 : 94), y, portrait ? 15 : 16, C.muted, 400, 'right', true);
}
