// call-kit.js — v04 视频/语音通话小窗：抽象头像 + 声波 + 字幕；ring / pip / stage / pill / end。
import { seg, lerp, clamp, spring, glide, pulse, rgba, TAU, hash } from './motion.js';
import { CALL_LINES, CALL_STATES } from './timeline.js';
import { COPY } from './copy.js';
import { DARK } from './screenworld.js';

export function callStateAt(t) {
  for (const s of CALL_STATES) if (t >= s.t0 && t < s.t1) return s.state;
  return 'end';
}

export function activeLine(t) {
  let cur = null;
  for (const l of CALL_LINES) if (t >= l.at && t < l.at + l.dur + 0.25) cur = l;
  return cur;
}

export function callRect(state) {
  if (state === 'ring') return { x: 720, y: 430, w: 480, h: 260 };
  if (state === 'stage') return { x: 430, y: 245, w: 800, h: 450 };
  if (state === 'pill') return { x: 1588, y: 930, w: 276, h: 56 };
  if (state === 'pip') return { x: 1548, y: 64, w: 296, h: 160 };
  return null;
}

const ROLE = { lin: { name: '林工', tag: '林', color: '#60A5FA' }, zhou: { name: '周野', tag: '我', color: '#3FBF8F' } };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

function speechEnv(t, line) {
  if (!line) return 0.12;
  const k = seg(t, line.at, line.at + 0.25) * (1 - seg(t, line.at + line.dur - 0.2, line.at + line.dur));
  return 0.25 + 1.4 * k;
}

function wave(ctx, x, y, w, h, t, env, color, U) {
  const n = 18, bw = w / n;
  for (let i = 0; i < n; i++) {
    const ph = Math.sin(t * 7 + i * 0.9) * 0.5 + 0.5;
    const amp = clamp(0.15 + env * (0.35 + 0.65 * ph) * (0.6 + 0.4 * hash(i, 7)), 0.08, 1);
    const bh = h * amp;
    rr(ctx, x + i * bw + bw * 0.18, y + (h - bh) / 2, bw * 0.64, bh, bw * 0.32);
    ctx.fillStyle = rgba(color, 0.55 + 0.4 * amp);
    ctx.fill();
  }
  void U;
}

function avatar(ctx, cx, cy, r, tag, color, U) {
  ctx.fillStyle = rgba(color, 0.2);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(color, 0.6); ctx.lineWidth = 1.6 * U;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `600 ${r * 0.9}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(tag, cx, cy + 1 * U);
}

export function drawCall(ctx, o) {
  const { t, U = 1 } = o;
  const state = callStateAt(t);
  if (state === 'end') return;
  const rect = callRect(state);
  if (!rect) return;
  const line = activeLine(t);
  const who = line ? ROLE[line.who] : ROLE.lin;
  const env = speechEnv(t, line);
  const dur = Math.max(0, t - 25);
  const mm = String(Math.floor(dur / 60)).padStart(2, '0');
  const ss = String(Math.floor(dur % 60)).padStart(2, '0');
  const k = state === 'ring' ? spring(t - 12.5, { freq: 2.6, damp: 0.72 }) : 1;

  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.6);
  const isPill = state === 'pill';
  const isPip = state === 'pip';
  const isRing = state === 'ring';
  const isStage = state === 'stage';
  const x = rect.x, y = rect.y, w = rect.w, h = rect.h;
  if (isRing) {
    const s = 0.9 + 0.1 * k;
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(s, s); ctx.translate(-(x + w / 2), -(y + h / 2));
  }
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 34 * U; ctx.shadowOffsetY = 14 * U;
  rr(ctx, x, y, w, h, (isPill ? 28 : isPip ? 18 : 22) * U);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#121C28'); g.addColorStop(1, '#0B1119');
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(96,165,250,0.32)'; ctx.lineWidth = 1.2 * U;
  rr(ctx, x, y, w, h, (isPill ? 28 : isPip ? 18 : 22) * U); ctx.stroke();

  if (isPill) {
    ctx.fillStyle = ROLE.lin.color;
    ctx.beginPath(); ctx.arc(x + 26 * U, y + h / 2, 6 * U, 0, TAU); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
    ctx.fillText(`${COPY.call.ongoing} ${mm}:${ss}`, x + 42 * U, y + h / 2 + 1 * U);
    wave(ctx, x + 176 * U, y + 16 * U, 76 * U, 24 * U, t, env, ROLE.lin.color, U);
    ctx.restore();
    return;
  }

  const pad = (isPip ? 14 : 22) * U;
  if (isRing) {
    // 来电：头像 + 身份 + 接听/挂断
    avatar(ctx, x + w / 2, y + 84 * U, 44 * U, '林', ROLE.lin.color, U);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${24 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
    ctx.fillText(ROLE.lin.name, x + w / 2, y + 152 * U);
    ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.sub;
    ctx.fillText(`${COPY.call.ring} · 语音`, x + w / 2, y + 180 * U);
    const pulseK = 0.5 + 0.5 * Math.sin(t * 4);
    const by = y + 218 * U;
    for (const [cx0, col, label] of [[x + w / 2 - 54 * U, '#E5484D', COPY.call.decline], [x + w / 2 + 54 * U, '#3FBF8F', COPY.call.answer]]) {
      ctx.fillStyle = rgba(col, 0.18 + (col === '#3FBF8F' ? 0.16 * pulseK : 0));
      ctx.beginPath(); ctx.arc(cx0, by, 22 * U, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(col, 0.8); ctx.lineWidth = 1.6 * U;
      ctx.beginPath(); ctx.arc(cx0, by, 22 * U, 0, TAU); ctx.stroke();
      ctx.fillStyle = col; ctx.font = `600 ${11 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(label, cx0, by + 1 * U);
    }
    ctx.restore();
    return;
  }

  // pip / stage：头像 + 名字 + 声波
  const ar = (isPip ? 30 : 60) * U;
  avatar(ctx, x + pad + ar, y + (isPip ? h / 2 : 150 * U), ar, ROLE.lin.tag, ROLE.lin.color, U);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (isPip) {
    ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
    ctx.fillText(ROLE.lin.name, x + pad + ar * 2 + 12 * U, y + 52 * U);
    ctx.font = `400 ${12 * U}px Inter, sans-serif`; ctx.fillStyle = DARK.mute;
    ctx.fillText(`${mm}:${ss}`, x + pad + ar * 2 + 12 * U, y + 74 * U);
    wave(ctx, x + pad + ar * 2 + 12 * U, y + 96 * U, w - (pad + ar * 2 + 12 * U) - pad, 36 * U, t, env, who.color, U);
  } else {
    ctx.font = `600 ${30 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.txt;
    ctx.fillText(ROLE.lin.name, x + pad + ar * 2 + 24 * U, y + 120 * U);
    ctx.font = `400 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.sub;
    ctx.fillText(`${COPY.call.ongoing} · ${mm}:${ss}`, x + pad + ar * 2 + 24 * U, y + 156 * U);
    wave(ctx, x + pad + ar * 2 + 24 * U, y + 196 * U, w - (pad + ar * 2 + 24 * U) - pad, 80 * U, t, env, who.color, U);
    ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = rgba(who.color, 0.85);
    ctx.fillText(`${who.name} 正在说话`, x + pad + ar * 2 + 24 * U, y + 300 * U);
  }
  ctx.restore();
}

/** 全局字幕条：除 ring/end 外，通话台词在右舞台下方居中显示。 */
export function drawCallCaption(ctx, o) {
  const { t, U = 1 } = o;
  const state = callStateAt(t);
  if (state === 'ring' || state === 'end') return;
  const line = activeLine(t);
  if (!line) return;
  const k = glide(seg(t, line.at, line.at + 0.18)) * (1 - glide(seg(t, line.at + line.dur, line.at + line.dur + 0.22)));
  if (k <= 0.002) return;
  const role = ROLE[line.who];
  ctx.save();
  ctx.globalAlpha = k;
  ctx.font = `600 ${28 * U}px Inter, NotoSansSC, sans-serif`;
  const tw = ctx.measureText(line.text).width;
  const w = Math.min(960 * U, tw + 150 * U), h = 62 * U;
  const x = 1130 * U - w / 2, y = 918 * U;
  rr(ctx, x, y, w, h, 14 * U); ctx.fillStyle = 'rgba(9,13,18,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(231,235,241,0.12)'; ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 14 * U); ctx.stroke();
  ctx.fillStyle = rgba(role.color, 0.9);
  rr(ctx, x + 6 * U, y + 14 * U, 4 * U, h - 28 * U, 2 * U); ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${16 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = role.color;
  ctx.fillText(role.name, x + 22 * U, y + h / 2);
  ctx.font = `400 ${28 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = '#E7EBF1';
  ctx.fillText(line.text, x + 84 * U, y + h / 2 + 1 * U);
  ctx.restore();
  void lerp; void pulse;
}
