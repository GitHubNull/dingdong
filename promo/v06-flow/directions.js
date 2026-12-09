import {
  C, background, brand, footer, text, box, line, dot,
  clamp, progress, lerp, bezierPoint,
} from './primitives.js';
import { COPY } from './copy.js';
import { drawBrowser } from './ui/browser.js';
import { stateAt } from './state.js';

function browserSource(ctx, portrait, t, variant) {
  const rect = portrait
    ? { x: variant === 'b' ? 475 : 520, y: 490, w: 480, h: 257 }
    : variant === 'b' ? { x: 600, y: 310, w: 440, h: 236 }
      : { x: 94, y: 300, w: 320, h: 172 };
  const start = [rect.x + rect.w, rect.y + rect.h * 0.6];
  const end = variant === 'b' ? (portrait ? [916, 976] : [1237, 657])
    : mapPlane(foldedPlanes(portrait, progress(t, 0.25, 2.6))[0], portrait ? 0.78 : 0, portrait ? 0 : 0.65);
  const controls = variant === 'c' && !portrait
    ? [start[0] + 25, start[1], end[0] - 100, end[1] - 60, ...end]
    : [start[0] + 35, start[1], end[0] + 75, end[1] - 80, ...end];
  const path = pathPoints(start, [controls]);
  traced(ctx, path, 1, C.line, 4);
  const p = traced(ctx, path, progress(t, 0.7, 1.8), C.blue, 4);
  if (t >= 0.7 && t < 2.5) dot(ctx, ...p, 9, C.blue);
  drawBrowser(ctx, rect, stateAt(t));
}


// Eight-second direction studies, not the approved narration timeline.
const DUR = 8;
const caption = i => COPY.captions[i];

function heading(ctx, portrait, t, title, subtitle) {
  ctx.save();
  ctx.globalAlpha = progress(t, 0, 0.7);
  const x = portrait ? 74 : 94;
  text(ctx, title, x, portrait ? 414 : 230, portrait ? 74 : 80, C.ink, 600);
  text(ctx, subtitle, x + 3, portrait ? 450 : 260, portrait ? 26 : 22, C.body);
  ctx.restore();
}

// Arc-length reveal keeps the line speed independent of cubic control-point spacing.
function pathPoints(start, commands) {
  const points = [start];
  for (const command of commands) {
    if (command.length === 2) points.push(command);
    else {
      const cubic = [points[points.length - 1], command.slice(0, 2),
        command.slice(2, 4), command.slice(4, 6)];
      for (let i = 1; i <= 28; i++) {
        const p = bezierPoint(cubic, i / 28);
        points.push([p.x, p.y]);
      }
    }
  }
  return points;
}

function traced(ctx, points, amount, color, width) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let remaining = lengths.reduce((sum, value) => sum + value, 0) * clamp(amount);
  const visible = [points[0]];
  for (let i = 0; i < lengths.length && remaining > 0; i++) {
    const p = clamp(remaining / (lengths[i] || 1));
    visible.push([lerp(points[i][0], points[i + 1][0], p), lerp(points[i][1], points[i + 1][1], p)]);
    remaining -= lengths[i];
  }
  if (visible.length > 1) line(ctx, visible, color, width);
  return visible[visible.length - 1];
}

function phoneOutline({ x, y, w, h }) {
  const r = 25, right = x + w, bottom = y + h;
  return {
    start: [right, y + h * 0.52],
    commands: [[right, y + r], [right, y, right, y, right - r, y],
      [x + r, y], [x, y, x, y, x, y + r], [x, bottom - r],
      [x, bottom, x, bottom, x + r, bottom], [right - r, bottom],
      [right, bottom, right, bottom, right, bottom - r], [right, y + h * 0.82]],
  };
}

function monitorOutline({ x, y, w, h }) {
  const r = 17, right = x + w, bottom = y + h;
  return [[x, bottom - r], [x, bottom, x, bottom, x + r, bottom],
    [right - r, bottom], [right, bottom, right, bottom, right, bottom - r],
    [right, y + r], [right, y, right, y, right - r, y], [x + r, y],
    [x, y, x, y, x, y + r], [x, y + h * 0.46]];
}

function deviceDetails(ctx, phone, desktop, portrait, t) {
  const { x, y, w, h } = phone;
  ctx.save(); ctx.globalAlpha = progress(t, 0.4, 1);
  line(ctx, [[x + w * 0.37, y + 21], [x + w * 0.63, y + 21]], C.ink, 3);
  line(ctx, [[x + w * 0.35, y + h - 20], [x + w * 0.65, y + h - 20]], C.line, 3);
  dot(ctx, x + w * 0.5, y + h * 0.53, 9, C.blue);
  text(ctx, caption(17), x, y + h + 47, 26, C.muted);
  ctx.globalAlpha = progress(t, 2.6, 1);
  const mid = desktop.x + desktop.w / 2, bottom = desktop.y + desktop.h;
  line(ctx, [[mid, bottom + 9], [mid, bottom + 46]], C.ink, 3);
  line(ctx, [[mid - 72, bottom + 46], [mid + 72, bottom + 46]], C.ink, 3);
  text(ctx, 'HTTP/1.1', desktop.x + 37, desktop.y + 75, 27, C.body, 400, 'left', true);
  line(ctx, [[desktop.x + 37, desktop.y + 113], [desktop.x + desktop.w - 37, desktop.y + 113]], C.line, 2);
  line(ctx, [[desktop.x + 37, desktop.y + 149], [desktop.x + desktop.w * 0.57, desktop.y + 149]], C.line, 2);
  text(ctx, caption(18), desktop.x + desktop.w, bottom + (portrait ? 47 : 78), 26, C.muted, 400, 'right');
  ctx.restore();
}

function auditBounds(ctx, W, H, portrait) {
  ctx.save(); ctx.setLineDash([9, 12]); ctx.globalAlpha = 0.7;
  const x = portrait ? 74 : 94;
  box(ctx, x, portrait ? 550 : 340, W - x * 2, portrait ? 950 : 550, 0, null, C.line, 1);
  if (portrait) {
    line(ctx, [[x, H * 0.12], [W - x, H * 0.12]], C.line, 1);
    line(ctx, [[x, H * 0.88], [W - x, H * 0.88]], C.line, 1);
  }
  ctx.restore();
}

export function drawB(ctx, W, H, t, { logo, audit = false }) {
  const portrait = H > W;
  t = clamp(t, 0, DUR);
  ctx.save();
  background(ctx, W, H);
  brand(ctx, W, H, logo, `B / ${COPY.labels[2]}`, portrait);
  heading(ctx, portrait, t, caption(4), caption(5));
  const phone = portrait ? { x: 158, y: 590, w: 190, h: 332 }
    : { x: 234, y: 410, w: 216, h: 340 };
  const desktop = portrait ? { x: 310, y: 1175, w: 598, h: 264 }
    : { x: 1270, y: 407, w: 426, h: 304 };
  const outline = phoneOutline(phone);
  const entry = [desktop.x, desktop.y + desktop.h * 0.6];
  const wire = portrait
    ? [[560, 862, 920, 780, 916, 976], [912, 1114, 214, 1003, 248, 1210],
      [258, 1252, 276, 1333, ...entry]]
    : [[650, 710, 622, 493, 846, 500], [1040, 506, 1087, 755, 1237, 657],
      [1255, 645, 1260, 610, ...entry]];
  const points = pathPoints(outline.start, [...outline.commands, ...wire, ...monitorOutline(desktop)]);
  // One unbroken stroke contains both silhouettes and the space between them.
  const reveal = progress(t, 0.1, 4.1);
  traced(ctx, points, 1, C.line, 2);
  traced(ctx, points, reveal, C.blue, portrait ? 5 : 4.5);
  deviceDetails(ctx, phone, desktop, portrait, t);
  ctx.save(); ctx.globalAlpha = progress(t, 1.6, 0.8);
  text(ctx, '#009', portrait ? 584 : 970, portrait ? 984 : 718, 28, C.blue, 500, 'left', true);
  ctx.restore();
  // A single packet follows the same continuous wire; no carousel or cuts.
  const wirePoints = pathPoints(outline.commands[outline.commands.length - 1], wire);
  ctx.save(); ctx.globalAlpha = progress(t, 3.5, 0.5);
  const packet = traced(ctx, wirePoints, progress(t, 3.7, 3.3), C.blue, portrait ? 5 : 4.5);
  dot(ctx, packet[0], packet[1], 13, C.paper);
  dot(ctx, packet[0], packet[1], 7, C.blue);
  ctx.restore();
  browserSource(ctx, portrait, t, 'b');
  if (audit) auditBounds(ctx, W, H, portrait);
  footer(ctx, W, H, portrait);
  ctx.restore();
}

function mapPlane(plane, u, v) {
  return [plane.o[0] + plane.u[0] * u + plane.v[0] * v,
    plane.o[1] + plane.u[1] * u + plane.v[1] * v];
}

function foldedPlanes(portrait, opened) {
  const planes = [];
  let o = portrait ? [200, 876] : [435, 450];
  for (let i = 0; i < 3; i++) {
    const u = portrait ? [580, -112 * opened] : [lerp(240, 350, opened), [-84, 115, -69][i] * opened];
    const v = portrait ? [[90, -100, 92][i] * opened, lerp(100, [224, 215, 231][i], opened)]
      : [90 * opened, 310];
    planes.push({ o, u, v, w: portrait ? 580 : 350, h: portrait ? 240 : 310 });
    o = [o[0] + (portrait ? v[0] : u[0]), o[1] + (portrait ? v[1] : u[1])];
  }
  return planes;
}

function planeFace(ctx, plane, i, portrait) {
  const { o, u, v, w, h } = plane;
  ctx.save();
  ctx.transform(u[0] / w, u[1] / w, v[0] / h, v[1] / h, ...o);
  // Shared edges make an accordion: these are surfaces, not floating UI cards.
  box(ctx, 0, 0, w, h, 0, i === 1 ? C.bg : C.paper, C.line, 1.4);
  box(ctx, portrait ? 0 : w - 9, portrait ? h - 8 : 0, portrait ? w : 9, portrait ? 8 : h, 0, C.pale);
  text(ctx, [caption(19), caption(14), caption(15)][i], 30, 48, portrait ? 28 : 26, C.ink, 600);
  text(ctx, `0${i + 1}`, w - 26, 46, 22, C.muted, 400, 'right', true);
  if (i === 0) {
    text(ctx, portrait ? 'GET /api/web' : 'GET', 30, 111, 32, C.ink, 500, 'left', true);
    if (!portrait) text(ctx, '/api/web', 30, 157, 32, C.ink, 500, 'left', true);
    text(ctx, 'HTTP/1.1', 30, portrait ? 162 : 277, 26, C.muted, 400, 'left', true);
  } else if (i === 1) {
    text(ctx, 'Content-Type:', 30, 108, portrait ? 28 : 25, C.body, 400, 'left', true);
    text(ctx, 'application/json', 30, 151, portrait ? 26 : 24, C.body, 400, 'left', true);
  } else {
    text(ctx, '{ "demo": true }', 30, 112, portrait ? 28 : 25, C.body, 400, 'left', true);
    line(ctx, [[30, 150], [portrait ? 273 : 235, 150]], C.line, 2);
  }
  ctx.restore();
}

function smallDevice(ctx, bounds, mobile) {
  const { x, y, w, h } = bounds;
  box(ctx, x, y, w, h, mobile ? 13 : 7, C.paper, C.body, 2);
  if (mobile) {
    line(ctx, [[x + w * 0.37, y + 12], [x + w * 0.63, y + 12]], C.body, 2);
    line(ctx, [[x + w * 0.34, y + h - 12], [x + w * 0.66, y + h - 12]], C.line, 2);
  } else {
    line(ctx, [[x + w / 2, y + h], [x + w / 2, y + h + 25]], C.body, 2);
    line(ctx, [[x + w * 0.32, y + h + 25], [x + w * 0.68, y + h + 25]], C.body, 2);
  }
}

export function drawC(ctx, W, H, t, { logo, audit = false }) {
  const portrait = H > W;
  t = clamp(t, 0, DUR);
  ctx.save();
  background(ctx, W, H);
  brand(ctx, W, H, logo, `C / ${COPY.labels[3]}`, portrait);
  heading(ctx, portrait, t, caption(6), caption(7));
  const planes = foldedPlanes(portrait, progress(t, 0.25, 2.6));
  const phone = portrait ? { x: 98, y: 564, w: 78, h: 128 }
    : { x: 164, y: 560, w: 86, h: 156 };
  const desktop = portrait ? { x: 790, y: 1535, w: 196, h: 108 }
    : { x: 1660, y: 569, w: 172, h: 124 };
  ctx.save(); ctx.globalAlpha = progress(t, 0.15, 0.8);
  // Offset silhouettes keep the paper's thickness legible without a glow.
  for (const plane of planes) {
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([u, v]) => {
      const p = mapPlane(plane, u, v); return [p[0] + 6, p[1] + 12];
    });
    line(ctx, corners, C.line, 3);
  }
  planes.forEach((plane, i) => planeFace(ctx, plane, i, portrait));
  const start = [phone.x + phone.w, phone.y + phone.h * 0.56];
  const enter = mapPlane(planes[0], portrait ? 0.78 : 0, portrait ? 0 : 0.65);
  const commands = [portrait ? [300, 550, 560, 575, ...enter] : [320, 636, 350, 670, ...enter]];
  for (const plane of planes) {
    const controls = portrait ? [[0.82, 0.3], [0.74, 0.7], [0.78, 1]]
      : [[0.32, 0.73], [0.69, 0.52], [1, 0.65]];
    commands.push(controls.flatMap(([u, v]) => mapPlane(plane, u, v)));
  }
  const end = [desktop.x, desktop.y + desktop.h / 2];
  commands.push(portrait ? [735, 1480, 765, 1530, ...end] : [1603, 675, 1610, 631, ...end]);
  const stream = pathPoints(start, commands);
  traced(ctx, stream, 1, C.pale, 16);
  traced(ctx, stream, progress(t, 0.8, 3.3), C.blue, 5);
  // White collars at the shared folds read as a flow passing through layers.
  for (let i = 1; i < planes.length; i++) {
    const seam = mapPlane(planes[i], portrait ? 0.78 : 0, portrait ? 0 : 0.65);
    dot(ctx, ...seam, 10, C.paper); dot(ctx, ...seam, 5, C.blue);
  }
  ctx.save(); ctx.globalAlpha *= progress(t, 3.6, 0.4);
  const packet = traced(ctx, stream, progress(t, 3.6, 3.8), C.blue, 5);
  dot(ctx, ...packet, 9, C.ink);
  ctx.restore();
  smallDevice(ctx, phone, true); smallDevice(ctx, desktop, false);
  text(ctx, caption(17), phone.x, phone.y + phone.h + 37, 24, C.muted);
  text(ctx, caption(18), desktop.x - (portrait ? 16 : 0), desktop.y + desktop.h + (portrait ? 36 : 77),
    24, C.muted, 400, portrait ? 'right' : 'left');
  ctx.restore();
  browserSource(ctx, portrait, t, 'c');
  if (audit) auditBounds(ctx, W, H, portrait);
  footer(ctx, W, H, portrait);
  ctx.restore();
}
