export const ECG_WIDTH = 104
export const ECG_HEIGHT = 24
export const ECG_BASELINE_Y = 14
export const ECG_COLUMNS = 104
export const ECG_BEAT_START_X = 6
export const ECG_BEAT_SPAN = 92
export const ECG_SWEEP_MARGIN = 8
export const ECG_PERSISTENCE_MS = 520

const MAX_FRAME_DELTA_MS = 300
const MIN_ENERGY = 0.035

export type EcgDirection = 'sent' | 'received'

export interface EcgPulse {
  id: number
  direction: EcgDirection
  startTime: number
  duration: number
  amplitude: number
}

export interface EcgColumn {
  y: number
  stampedY: number
  stampedAt: number
  direction: EcgDirection | null
  energy: number
}

export interface EcgTraceSegment {
  id: string
  direction: EcgDirection
  d: string
  opacity: number
}

export interface EcgPenTip {
  id: number
  direction: EcgDirection
  x: number
  y: number
}

export interface EcgFrameResult {
  segments: EcgTraceSegment[]
  pens: EcgPenTip[]
  alive: EcgPulse[]
  active: boolean
}

const gaussian = (t: number, center: number, width: number): number =>
  Math.exp(-((t - center) ** 2) / (2 * width * width))

/** 高斯叠加的生理 P-QRS-T 波形：u∈[0,1]，返回 -1（S 波）到 +1（R 峰）的纵向偏移。 */
export function ecgSignal(u: number): number {
  if (u <= 0 || u >= 1) return 0
  return (
    0.15 * gaussian(u, 0.16, 0.035)
    - 0.16 * gaussian(u, 0.345, 0.011)
    + 1.0 * gaussian(u, 0.385, 0.013)
    - 0.34 * gaussian(u, 0.43, 0.015)
    + 0.25 * gaussian(u, 0.68, 0.05)
  )
}

export const ECG_GRID_PATH = (() => {
  const parts: string[] = []
  for (let x = 8; x < ECG_WIDTH; x += 8) parts.push(`M${x} 0V${ECG_HEIGHT}`)
  for (let y = 4; y < ECG_HEIGHT; y += 8) parts.push(`M0 ${y}H${ECG_WIDTH}`)
  return parts.join(' ')
})()

export function createEcgColumns(): EcgColumn[] {
  return Array.from({ length: ECG_COLUMNS }, () => ({
    y: ECG_BASELINE_Y,
    stampedY: ECG_BASELINE_Y,
    stampedAt: 0,
    direction: null,
    energy: 0
  }))
}

export function pulseAmplitude(count: number, bytes: number): number {
  const intensity = Math.min(
    1,
    0.45 + Math.log2(1 + Math.max(0, count)) * 0.16 + Math.log10(1 + Math.max(0, bytes) / 512) * 0.18
  )
  return 4.8 + intensity * 4.7
}

export function pulseTravelDuration(intervalMs: number): number {
  return Math.min(2500, Math.max(1350, Math.round(intervalMs * 0.5)))
}

/** 扫描笔在 now 时刻的横坐标：发送从左缘外向右，响应从右缘外向左。 */
export function sweepPenX(pulse: EcgPulse, now: number): number {
  const progress = Math.max(0, (now - pulse.startTime) / pulse.duration)
  const travel = ECG_WIDTH + ECG_SWEEP_MARGIN * 2
  return pulse.direction === 'sent'
    ? -ECG_SWEEP_MARGIN + progress * travel
    : ECG_WIDTH + ECG_SWEEP_MARGIN - progress * travel
}

function beatPhaseAtX(x: number, direction: EcgDirection): number {
  return direction === 'sent'
    ? (x - ECG_BEAT_START_X) / ECG_BEAT_SPAN
    : (ECG_WIDTH - ECG_BEAT_START_X - x) / ECG_BEAT_SPAN
}

function penYAtX(x: number, pulse: EcgPulse): number {
  return ECG_BASELINE_Y - ecgSignal(beatPhaseAtX(x, pulse.direction)) * pulse.amplitude
}

function buildSegments(columns: EcgColumn[]): EcgTraceSegment[] {
  const segments: EcgTraceSegment[] = []
  let i = 0
  while (i < ECG_COLUMNS) {
    const col = columns[i]
    if (!col.direction || col.energy <= 0) {
      i += 1
      continue
    }
    const direction = col.direction
    const level = Math.min(5, Math.max(1, Math.ceil(col.energy * 5)))
    const start = i
    while (i < ECG_COLUMNS) {
      const next = columns[i]
      if (!next.direction || next.energy <= 0 || next.direction !== direction) break
      const nextLevel = Math.min(5, Math.max(1, Math.ceil(next.energy * 5)))
      if (nextLevel !== level) break
      i += 1
    }
    const end = i
    // 相邻亮度/颜色分段共享边界点，避免描边圆角之间露出底色缝隙
    const lastX = Math.min(ECG_COLUMNS - 1, end)
    const points: string[] = []
    for (let x = start; x <= lastX; x += 1) {
      points.push(`${x} ${columns[x].y.toFixed(2)}`)
    }
    if (end < ECG_COLUMNS && columns[end].direction) {
      points.push(`${end} ${columns[end].y.toFixed(2)}`)
    }
    segments.push({
      id: `${direction}-${level}-${start}`,
      direction,
      d: `M${points.join(' L')}`,
      opacity: Number((0.08 + (level / 5) * 0.92).toFixed(3))
    })
  }
  return segments
}

/**
 * 推进一帧：扫描笔经过的列按精确过列时间戳原地写入波形，其余列做荧光余辉衰减。
 * 帧率变化不会改变波形几何；所有脉冲离场且余辉散尽后 active=false，调用方停止 RAF。
 */
export function advanceEcgFrame(
  columns: EcgColumn[],
  pulses: EcgPulse[],
  prevNow: number,
  now: number
): EcgFrameResult {
  let fromTime = prevNow
  const dt = now - prevNow
  if (dt > MAX_FRAME_DELTA_MS) {
    for (const col of columns) {
      col.y = ECG_BASELINE_Y
      col.stampedY = ECG_BASELINE_Y
      col.direction = null
      col.energy = 0
    }
    fromTime = now - 16
  }

  for (const pulse of pulses) {
    const stampFrom = Math.max(fromTime, pulse.startTime)
    const fromX = sweepPenX(pulse, stampFrom)
    const toX = sweepPenX(pulse, now)
    if (toX === fromX) continue
    for (let x = 0; x < ECG_COLUMNS; x += 1) {
      const crossed = pulse.direction === 'sent'
        ? x > fromX && x <= toX
        : x < fromX && x >= toX
      if (!crossed) continue
      const ratio = (x - fromX) / (toX - fromX)
      const col = columns[x]
      col.stampedY = penYAtX(x, pulse)
      col.stampedAt = stampFrom + ratio * (now - stampFrom)
      col.direction = pulse.direction
    }
  }

  for (const col of columns) {
    if (!col.direction) continue
    const age = Math.max(0, now - col.stampedAt)
    const energy = Math.exp(-age / ECG_PERSISTENCE_MS)
    if (energy < MIN_ENERGY) {
      col.y = ECG_BASELINE_Y
      col.stampedY = ECG_BASELINE_Y
      col.direction = null
      col.energy = 0
      continue
    }
    col.energy = energy
    col.y = ECG_BASELINE_Y + (col.stampedY - ECG_BASELINE_Y) * (0.55 + 0.45 * energy)
  }

  const alive = pulses.filter((pulse) => now - pulse.startTime < pulse.duration)
  const pens: EcgPenTip[] = []
  for (const pulse of alive) {
    const x = sweepPenX(pulse, now)
    if (x < 0 || x > ECG_WIDTH) continue
    const clampedX = Math.min(ECG_COLUMNS - 1, Math.max(0, Math.round(x)))
    pens.push({
      id: pulse.id,
      direction: pulse.direction,
      x: Number(x.toFixed(2)),
      y: Number(penYAtX(clampedX, pulse).toFixed(2))
    })
  }

  const active = alive.length > 0 || columns.some((col) => col.energy > 0)
  return {
    segments: active ? buildSegments(columns) : [],
    pens,
    alive,
    active
  }
}

export function formatEcgBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.floor(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
