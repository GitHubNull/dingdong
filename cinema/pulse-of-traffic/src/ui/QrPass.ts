import QRCode from 'qrcode';
import {DEMO} from '../content/demo';
import type {FrameContext} from '../film/types';
import {clamp, outCubic, segment, smooth} from '../film/easing';

let cached: HTMLCanvasElement | undefined;

function qrCanvas() {
  if (cached) return cached;
  const qr = QRCode.create(DEMO.qr, {errorCorrectionLevel: 'M'});
  const quiet = 4;
  const cells = qr.modules.size + quiet * 2;
  const scale = 12;
  const canvas = document.createElement('canvas');
  canvas.width = cells * scale;
  canvas.height = cells * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#071116';
  for (let y = 0; y < qr.modules.size; y++) for (let x = 0; x < qr.modules.size; x++) {
    if (!qr.modules.get(x, y)) continue;
    ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  }
  cached = canvas;
  return canvas;
}

export function drawQrPass(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  if (frame.shot.id !== 'mobile') return;
  const enter = outCubic(segment(frame.localTime, .45, 1.3));
  const leave = 1 - smooth(segment(frame.localTime, 3.3, 4.1));
  ctx.save();
  ctx.scale(frame.width / 2560, frame.height / 1080);
  ctx.globalAlpha = clamp(Math.min(enter, leave));
  const size = 300;
  const x = 2070 + (1 - enter) * 80;
  const y = 180;
  ctx.shadowColor = 'rgba(58,227,215,.25)'; ctx.shadowBlur = 38;
  ctx.fillStyle = '#f4efe2'; ctx.fillRect(x - 16, y - 16, size + 32, size + 32);
  ctx.shadowBlur = 0;
  ctx.drawImage(qrCanvas(), x, y, size, size);
  ctx.font = '500 20px "Noto Mono CJK", monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = '#9cebe2';
  ctx.fillText('DINGDONG-PROXY / V1', x + size / 2, y + size + 62);
  ctx.font = '400 18px "Noto CJK", sans-serif'; ctx.fillStyle = '#c7c3b6';
  ctx.fillText('可解码 · 演示数据', x + size / 2, y + size + 94);
  ctx.restore();
}
