import type { StartupAnimationStyle } from '@/services/api/settingsTypes'

export function drawSplashFx(
  canvas: HTMLCanvasElement,
  style: StartupAnimationStyle,
  seconds: number,
  bpm: number
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const w = Math.round(width * dpr)
  const h = Math.round(height * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  ctx.setTransform(dpr * width / 920, 0, 0, dpr * height / 520, 0, 0)
  ctx.clearRect(0, 0, 920, 520)
  const beat = Math.exp(-((seconds * bpm / 60) % 1) * 5)
  ctx.globalAlpha = Math.min(1, seconds / .7)
  if (style === 'modern') modern(ctx, seconds, beat)
  else if (style === 'elegant') elegant(ctx, seconds)
  else playful(ctx, seconds, beat)
  ctx.globalAlpha = 1
}

function modern(ctx: CanvasRenderingContext2D, t: number, beat: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const phase = Math.min(1, t / 8)
  for (let i = 0; i < 42; i++) {
    const angle = i * 2.399 + t * .12
    const distance = 85 + ((t * (24 + i % 9) + i * 39) % 230) * phase
    const x = 606 + Math.cos(angle) * distance
    const y = 235 + Math.sin(angle) * distance * .7
    const alpha = Math.max(0, 1 - distance / 325) * (.45 + beat * .45)
    ctx.strokeStyle = i % 3 ? `rgba(79,200,255,${alpha})` : `rgba(255,144,65,${alpha})`
    ctx.lineWidth = i % 4 === 0 ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - Math.cos(angle) * (3 + beat * 10), y - Math.sin(angle) * 6)
    ctx.stroke()
  }
  for (let i = 0; i < 3; i++) {
    const p = (t * .24 + i / 3) % 1
    ctx.strokeStyle = `rgba(97,209,255,${(1 - p) * .25})`
    ctx.lineWidth = 1 + beat
    ctx.beginPath()
    ctx.ellipse(606, 244, 65 + p * 130, 25 + p * 45, -.32, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function elegant(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save()
  for (let i = 0; i < 32; i++) {
    const p = (t * .045 + i / 32) % 1
    const x = 460 + (i * 67 % 410) + Math.sin(t * .5 + i) * 12
    const y = 430 - p * 350
    ctx.globalAlpha = Math.sin(p * Math.PI) * .7
    ctx.fillStyle = i % 3 ? '#e9c774' : '#fff4c5'
    ctx.translate(x, y)
    ctx.rotate(t * .28 + i)
    ctx.fillRect(-1.4, -2.3, 2.8, 4.6)
    ctx.rotate(-t * .28 - i)
    ctx.translate(-x, -y)
  }
  for (let i = 0; i < 3; i++) {
    const p = (t / 5.2 + i / 3) % 1
    ctx.globalAlpha = (1 - p) * .22
    ctx.strokeStyle = '#f7dba0'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(660, 312, 90 + p * 120, 22 + p * 24, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function playful(ctx: CanvasRenderingContext2D, t: number, beat: number): void {
  ctx.save()
  const colors = ['#ffd878', '#fe8cbe', '#80def8', '#c5adff']
  for (let i = 0; i < 34; i++) {
    const p = (t * .17 + i / 34) % 1
    const angle = i * 2.399
    const distance = 100 + p * 185
    const x = 640 + Math.cos(angle) * distance
    const y = 238 + Math.sin(angle) * distance * .76 + p * 25
    ctx.globalAlpha = Math.sin(p * Math.PI) * .88
    ctx.fillStyle = colors[i % colors.length]
    ctx.translate(x, y)
    ctx.rotate(i + t * (i % 2 ? 1 : -1))
    ctx.fillRect(-2, -4, 4 + beat, 8)
    ctx.rotate(-i - t * (i % 2 ? 1 : -1))
    ctx.translate(-x, -y)
  }
  ctx.globalAlpha = .45
  ctx.strokeStyle = '#f9fbff'
  ctx.lineWidth = 2
  ctx.setLineDash([2, 7])
  ctx.lineDashOffset = -t * 22
  ctx.beginPath()
  ctx.moveTo(765, 236)
  ctx.bezierCurveTo(864, 278, 911, 213, 853, 162)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(649, 390)
  ctx.bezierCurveTo(624, 473, 718, 488, 761, 440)
  ctx.stroke()
  ctx.restore()
}
