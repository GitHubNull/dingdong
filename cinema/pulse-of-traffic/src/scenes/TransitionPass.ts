import type {FrameContext} from '../film/types';
import {clamp, outCubic, segment} from '../film/easing';

export function drawTransitionPass(ctx: CanvasRenderingContext2D, frame: FrameContext) {
  const enter = 1 - segment(frame.localTime, 0, .48);
  const exit = segment(frame.localTime, frame.duration - .32, frame.duration);
  const strength = Math.max(frame.shot.index === 0 ? 0 : enter, frame.shot.id === 'brand' ? 0 : exit);
  if (strength <= 0) return;
  const width = 2560;
  const height = 1080;
  ctx.save();
  ctx.scale(frame.width / width, frame.height / height);
  ctx.globalCompositeOperation = 'screen';
  const isEnter = enter >= exit;
  const phase = isEnter ? segment(frame.localTime, 0, .48) : segment(frame.localTime, frame.duration - .32, frame.duration);
  const radius = isEnter ? outCubic(phase) * 1500 : (1 - outCubic(phase)) * 1500;
  const x = width / 2;
  const y = height / 2;
  const gradient = ctx.createRadialGradient(x, y, Math.max(0, radius - 110), x, y, radius + 80);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(.7, `rgba(233,187,104,${strength * .05})`);
  gradient.addColorStop(.84, `rgba(255,220,153,${strength * .4})`);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = `rgba(255,223,161,${strength * .65})`;
  ctx.lineWidth = 1.5 + strength * 3;
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 28; i++) {
    const angle = i / 28 * Math.PI * 2 + frame.shot.index * .37;
    const inner = Math.max(0, radius - 60 - (i % 5) * 22);
    ctx.strokeStyle = `rgba(235,195,123,${strength * (.05 + (i % 3) * .025)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * (radius + 90), y + Math.sin(angle) * (radius + 90));
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(1,2,5,${clamp(strength * .16)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
