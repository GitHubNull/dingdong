// chat-kit.js — 虚构项目群「启源电商 · 交付群」：标题栏 / 置顶倒计时 / 左右气泡 / 文件卡 /
// 正在输入 / 输入框逐字 / 新消息滚动跟随。宽度可变（重排推近，不做位图缩放）。
import { seg, lerp, clamp, ease, glide, spring, pulse, hash, rgba, TAU } from './motion.js';
import { COPY, CHAT } from './copy.js';
import { DARK, winFrame } from './screenworld.js';

function rrP(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0.01, w), Math.max(0.01, h), Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = ch; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

const BODY_FS = 27, BODY_LH = 34, META_H = 22, GAP = 16, PAD_X = 16, PAD_Y = 12;

function measureMsg(ctx, msg, bodyW) {
  ctx.font = `400 ${BODY_FS}px Inter, NotoSansSC, sans-serif`;
  if (msg.kind === 'file') return { lines: 1, h: 78 };
  const lines = wrapText(ctx, msg.text, bodyW - PAD_X * 2);
  return { lines: lines.length, h: lines.length * BODY_LH + PAD_Y * 2 };
}

function drawBubble(ctx, o) {
  const { msg, x, y, w, bw, h, k, U } = o;
  const me = msg.from === 'me';
  const role = CHAT.roles[msg.from];
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.6);
  const s = 0.94 + 0.06 * k;
  ctx.translate(x + bw / 2, y + h / 2); ctx.scale(s, s); ctx.translate(-(x + bw / 2), -(y + h / 2));
  if (msg.kind === 'file') {
    rrP(ctx, x, y, bw, h, 12 * U);
    ctx.fillStyle = me ? 'rgba(59,130,246,0.20)' : 'rgba(30,39,51,1)';
    ctx.fill();
    ctx.strokeStyle = me ? 'rgba(96,165,250,0.4)' : 'rgba(231,235,241,0.08)';
    ctx.lineWidth = 1; rrP(ctx, x, y, bw, h, 12 * U); ctx.stroke();
    ctx.fillStyle = 'rgba(59,130,246,0.2)';
    rrP(ctx, x + 12 * U, y + 12 * U, 54 * U, 54 * U, 10 * U); ctx.fill();
    ctx.fillStyle = DARK.blue2; ctx.font = `600 ${15 * U}px Inter, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PDF', x + 39 * U, y + 39 * U);
    ctx.textAlign = 'left';
    ctx.fillStyle = DARK.txt; ctx.font = `600 ${20 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(msg.text, x + 78 * U, y + 32 * U);
    ctx.fillStyle = DARK.mute; ctx.font = `400 ${14 * U}px Inter, NotoSansSC, sans-serif`;
    ctx.fillText(msg.meta, x + 78 * U, y + 56 * U);
  } else {
    const r = 14 * U;
    rrP(ctx, x, y, bw, h, r);
    ctx.fillStyle = me ? 'rgba(59,130,246,0.22)' : 'rgba(30,39,51,1)';
    ctx.fill();
    ctx.strokeStyle = me ? 'rgba(96,165,250,0.38)' : 'rgba(231,235,241,0.08)';
    ctx.lineWidth = 1; rrP(ctx, x, y, bw, h, r); ctx.stroke();
    ctx.fillStyle = DARK.txt;
    ctx.font = `400 ${BODY_FS * U}px Inter, NotoSansSC, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const bcx = x + PAD_X * U, bcy = y + PAD_Y * U;
    // 重新按目标宽度换行（推近重排）
    const lines = wrapText(ctx, msg.text, bw - PAD_X * 2 * U);
    lines.forEach((ln, i) => ctx.fillText(ln, bcx, bcy + i * BODY_LH * U));
  }
  void role;
  ctx.restore();
}

/** 聊天窗。rect 随幕变化（宽度重排实现「推近」）；返回内容区。 */
export function drawChat(ctx, o) {
  const { x, y, w, h, t, U = 1, open = 1 } = o;
  const box = winFrame(ctx, { x, y, w, h, title: CHAT.title, U, k: open, accent: DARK.blue });
  if (!box) return null;
  const ix = x + 1, iy = y + 47 * U, iw = w - 2, ih = h - 48 * U;
  ctx.save();
  rrP(ctx, ix, iy, iw, ih, 0); ctx.clip();
  ctx.fillStyle = '#0A0E14'; ctx.fillRect(ix, iy, iw, ih);
  // 置顶条
  const pinH = 34 * U;
  ctx.fillStyle = 'rgba(59,130,246,0.10)'; ctx.fillRect(ix, iy, iw, pinH);
  ctx.fillStyle = DARK.blue2;
  rrP(ctx, ix + 16 * U, iy + 11 * U, 8 * U, 12 * U, 2 * U); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ix + 16 * U, iy + 23 * U); ctx.lineTo(ix + 24 * U, iy + 23 * U); ctx.lineTo(ix + 20 * U, iy + 28 * U); ctx.closePath(); ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.fillStyle = DARK.blue2;
  ctx.fillText(CHAT.pinned, ix + 34 * U, iy + 18 * U);
  ctx.fillStyle = DARK.mute; ctx.font = `400 ${12 * U}px Inter, NotoSansSC, sans-serif`;
  ctx.textAlign = 'right'; ctx.fillText(CHAT.sub, ix + iw - 20 * U, iy + 18 * U);

  const viewX = ix + 18 * U, viewY = iy + pinH + 10 * U;
  const viewW = iw - 36 * U, viewH = ih - pinH - 10 * U - 62 * U;
  // 输入框（先画，气泡区裁到它上方）
  const inY = iy + ih - 56 * U;
  ctx.fillStyle = 'rgba(231,235,241,0.04)'; ctx.fillRect(ix, inY, iw, 56 * U);
  rrP(ctx, ix + 14 * U, inY + 12 * U, iw - 90 * U, 34 * U, 17 * U);
  ctx.fillStyle = 'rgba(231,235,241,0.06)'; ctx.fill();
  // 正在输入 / 输入中
  const next = CHAT.msgs.find(m => m.at > t);
  const typingIn = next && next.from !== 'me' && t > next.at - 0.6 && t < next.at;
  const typingMe = next && next.from === 'me' && t > next.at - 0.9 && t < next.at;
  ctx.textBaseline = 'middle';
  if (typingMe) {
    const p = clamp((t - (next.at - 0.9)) / 0.7);
    const chars = [...next.text].slice(0, Math.floor([...next.text].length * p)).join('');
    ctx.fillStyle = DARK.txt; ctx.font = `400 ${17 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'left';
    ctx.fillText(chars, ix + 28 * U, inY + 29 * U);
  } else {
    ctx.fillStyle = DARK.mute; ctx.font = `400 ${15 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'left';
    ctx.fillText(CHAT.inputPlaceholder, ix + 28 * U, inY + 29 * U);
  }
  ctx.fillStyle = 'rgba(59,130,246,0.9)';
  rrP(ctx, ix + iw - 64 * U, inY + 12 * U, 50 * U, 34 * U, 17 * U); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `600 ${13 * U}px Inter, NotoSansSC, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('发送', ix + iw - 39 * U, inY + 29 * U);

  // 消息排版（自顶部累计，滚动看尾巴）
  const shown = CHAT.msgs.filter(m => m.at <= t);
  const bodyW = viewW - 64 * U; // 头像 + gap
  const items = [];
  let total = 0, prevFrom = null;
  for (const m of shown) {
    const met = measureMsg(ctx, m, bodyW);
    const metaH = prevFrom === m.from ? 0 : META_H * U;
    const hh = met.h * U;
    items.push({ m, metaH, hh, y: total });
    total += metaH + hh + GAP * U;
    prevFrom = m.from;
  }
  const target = Math.max(0, total - viewH);
  const last = shown[shown.length - 1];
  let scroll = target;
  if (last) {
    const k = glide(seg(t, last.at, last.at + 0.35));
    const lastItem = items[items.length - 1];
    scroll = target - (1 - k) * (lastItem.hh + lastItem.metaH);
  }
  ctx.beginPath(); ctx.rect(viewX, viewY, viewW, viewH); ctx.clip();
  for (const it of items) {
    const yy = viewY + it.y - scroll;
    if (yy < viewY - 200 * U || yy > viewY + viewH + 50 * U) continue;
    const me = it.m.from === 'me';
    const role = CHAT.roles[it.m.from];
    if (it.metaH > 0) {
      ctx.fillStyle = role.color; ctx.font = `600 ${13 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = me ? 'right' : 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(role.name, me ? viewX + viewW - 8 * U : viewX + 40 * U, yy + 10 * U);
    }
    const by = yy + it.metaH;
    ctx.font = `400 ${BODY_FS * U}px Inter, NotoSansSC, sans-serif`;
    const bw = it.m.kind === 'file' ? 300 * U : Math.min(bodyW, Math.max(...wrapText(ctx, it.m.text, bodyW).map(l => ctx.measureText(l).width)) + PAD_X * 2 * U + 4 * U);
    const bx = me ? viewX + viewW - bw : viewX + 40 * U;
    if (!me) {
      ctx.fillStyle = role.color;
      ctx.beginPath(); ctx.arc(viewX + 18 * U, by + 18 * U, 14 * U, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0A0E14'; ctx.font = `600 ${12 * U}px Inter, NotoSansSC, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(role.tag, viewX + 18 * U, by + 19 * U);
    }
    drawBubble(ctx, { msg: it.m, x: bx, y: by, w: viewW, bw, h: it.hh, k: spring(t - it.m.at, { freq: 2.7, damp: 0.72 }), U });
  }
  // 对方正在输入
  if (typingIn) {
    const ty = Math.min(viewY + viewH - 30 * U, viewY + total - scroll + 6 * U);
    rrP(ctx, viewX + 40 * U, ty, 86 * U, 34 * U, 17 * U);
    ctx.fillStyle = 'rgba(30,39,51,1)'; ctx.fill();
    for (let i = 0; i < 3; i++) {
      const bob = Math.sin(TAU * (t * 2.2 + i * 0.22));
      ctx.fillStyle = 'rgba(163,173,187,0.9)';
      ctx.beginPath(); ctx.arc(viewX + 62 * U + i * 18 * U, ty + 17 * U + bob * 2.4 * U, 3.4 * U, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  return { x: ix, y: iy, w: iw, h: ih };
}

/** 聊天窗外的发送闪光（新消息到达时轻扫）。 */
export function chatPulse(ctx, rect, t, at, U = 1) {
  const k = seg(t, at, at + 0.5);
  if (k <= 0 || k >= 1) return;
  ctx.save();
  ctx.strokeStyle = rgba(DARK.blue2, 0.35 * (1 - k));
  ctx.lineWidth = 2 * U;
  rrP(ctx, rect.x, rect.y, rect.w, rect.h, 16 * U); ctx.stroke();
  ctx.restore();
}
