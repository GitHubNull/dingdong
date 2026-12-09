import { C, bezierPoint, clamp, curve, line, text } from '../primitives.js';

export function lanePoint(route, u, offset) {
  const p = bezierPoint(route, u);
  const a = bezierPoint(route, Math.max(0, u - 0.002));
  const b = bezierPoint(route, Math.min(1, u + 0.002));
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: p.x - (b.y - a.y) / length * offset, y: p.y + (b.x - a.x) / length * offset };
}

export function binaryTrain(time, start, end, reverse = false, spacing = 0.065) {
  if (time < start) return [];
  const head = (time - start) / (end - start);
  return Array.from({ length: Math.max(3, Math.floor(0.55 / spacing)) }, (_, i) => {
    const u = head - i * spacing;
    return { u: reverse ? 1 - u : u, visible: u >= 0 && u <= 1,
      bit: (i * 7 + Math.floor(start * 100)) % 5 < 2 ? '0' : '1', alpha: 0.48 + 0.52 * (1 - i / 22) };
  }).filter(item => item.visible);
}

function rail(ctx, route, side, width) {
  const points = Array.from({ length: 65 }, (_, i) => lanePoint(route, i / 64, side));
  line(ctx, points.map(p => [p.x, p.y]), '#E5EBF3', width);
  line(ctx, points.map(p => [p.x, p.y]), C.paper, Math.max(2, width - 3));
}

function arrow(ctx, route, reverse, side, color) {
  const p = lanePoint(route, reverse ? 0.3 : 0.7, side);
  const b = lanePoint(route, reverse ? 0.28 : 0.72, side);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(b.y - p.y, b.x - p.x));
  line(ctx, [[-6, -5], [0, 0], [-6, 5]], color, 2); ctx.restore();
}

export function measureRoute(route) {
  const points = Array.from({ length: 129 }, (_, i) => bezierPoint(route, i / 128));
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const length = distances.at(-1);
  return { length, pointAt(u, side = 0) {
    const distance = clamp(u) * length;
    const i = Math.max(1, distances.findIndex(value => value >= distance));
    const span = distances[i] - distances[i - 1];
    const t = (i - 1 + (span ? (distance - distances[i - 1]) / span : 0)) / 128;
    return lanePoint(route, t, side);
  } };
}

function train(ctx, measured, samples, side, size, color) {
  for (const [index, sample] of samples.entries()) {
    const p = measured.pointAt(sample.u, side);
    ctx.save(); ctx.globalAlpha *= sample.alpha;
    text(ctx, sample.bit, p.x, p.y + size * 0.34, size, color, 600, 'center', true);
    if (index < 2) {
      ctx.globalAlpha *= 0.15;
      text(ctx, sample.bit, p.x - 4, p.y + size * 0.34, size, color, 600, 'center', true);
    }
    ctx.restore();
  }
}

export function drawDuplex(ctx, route, request, time, { opacity = 1, portrait = false, upstream = false, fontSize } = {}) {
  if (opacity <= 0) return;
  ctx.save(); ctx.globalAlpha *= opacity;
  const gap = portrait ? 21 : 18, size = fontSize ?? (portrait ? 26 : 22);
  rail(ctx, route, -gap, size + 7); rail(ctx, route, gap, size + 7);
  curve(ctx, route, '#D9E2EE', 1);
  arrow(ctx, route, false, -gap, C.blue); arrow(ctx, route, true, gap, C.body);
  const measured = measureRoute(route);
  const spacing = Math.max(0.045, size * 0.95 / measured.length);
  const e = request.events;
  const outbound = upstream ? [e.forward, e.upstream] : [e.send, e.capture];
  const inbound = upstream ? [e.reply, e.response] : [e.response, e.delivered];
  if (upstream ? request.forwarded : request.sent) {
    train(ctx, measured, binaryTrain(time, ...outbound, false, spacing), -gap, size, C.blue);
  }
  if (upstream ? request.serverReplied : request.response) {
    train(ctx, measured, binaryTrain(time, ...inbound, true, spacing), gap, size, C.body);
  }
  if (!upstream && request.captured && !request.forwarded) {
    const strength = clamp((time - e.capture) / 0.1);
    ctx.save(); ctx.globalAlpha *= strength;
    train(ctx, measured, [2, 1, 0].map(i => ({ u: Math.max(0, 0.995 - i * spacing), bit: i % 2 ? '0' : '1', alpha: 0.8 })), -gap, size, C.blue);
    ctx.restore();
  }
  ctx.restore();
}
