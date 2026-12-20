import { describe, expect, it } from 'vitest'

import {
  ECG_BASELINE_Y,
  ECG_COLUMNS,
  advanceEcgFrame,
  createEcgColumns,
  ecgSignal,
  pulseTravelDuration,
  sweepPenX,
  type EcgPulse
} from './ecgWaveform'

function makePulse(direction: 'sent' | 'received', startTime = 0, duration = 2000): EcgPulse {
  return { id: 1, direction, startTime, duration, amplitude: 8 }
}

function peakX(columns: ReturnType<typeof createEcgColumns>, direction: 'sent' | 'received'): number {
  let best = -1
  let bestY = ECG_BASELINE_Y
  columns.forEach((col, x) => {
    if (col.direction === direction && col.y < bestY) {
      bestY = col.y
      best = x
    }
  })
  return best
}

describe('ecgWaveform', () => {
  it('生成生理 P-QRS-T 高斯波形，边界归零', () => {
    expect(ecgSignal(-0.1)).toBe(0)
    expect(ecgSignal(1.1)).toBe(0)
    expect(ecgSignal(0.16)).toBeGreaterThan(0.1)
    expect(ecgSignal(0.345)).toBeLessThan(-0.1)
    expect(ecgSignal(0.385)).toBeGreaterThan(0.95)
    expect(ecgSignal(0.43)).toBeLessThan(-0.3)
    expect(ecgSignal(0.68)).toBeGreaterThan(0.2)
  })

  it('扫描笔经过后波形原地留存，不随笔尖继续移动', () => {
    const columns = createEcgColumns()
    const pulse = makePulse('sent')
    let now = 0
    for (let step = 1; step <= 30; step += 1) {
      const next = step * (2000 / 60)
      advanceEcgFrame(columns, [pulse], now, next)
      now = next
    }
    const rAtMidSweep = peakX(columns, 'sent')
    expect(rAtMidSweep).toBeGreaterThan(30)

    for (let step = 31; step <= 55; step += 1) {
      const next = step * (2000 / 60)
      advanceEcgFrame(columns, [pulse], now, next)
      now = next
    }
    expect(peakX(columns, 'sent')).toBe(rAtMidSweep)
  })

  it('发送从左往右盖章、响应从右往左盖章', () => {
    const sentCols = createEcgColumns()
    const receivedCols = createEcgColumns()
    const sent = makePulse('sent')
    const received = makePulse('received')

    expect(sweepPenX(sent, 800)).toBeLessThan(ECG_COLUMNS / 2)
    expect(sweepPenX(received, 800)).toBeGreaterThan(ECG_COLUMNS / 2)

    advanceEcgFrame(sentCols, [sent], 0, 200)
    advanceEcgFrame(sentCols, [sent], 200, 400)
    const sentFrame = advanceEcgFrame(sentCols, [sent], 400, 500)
    advanceEcgFrame(receivedCols, [received], 0, 200)
    advanceEcgFrame(receivedCols, [received], 200, 400)
    const receivedFrame = advanceEcgFrame(receivedCols, [received], 400, 500)
    expect(sentFrame.pens[0].x).toBeGreaterThan(0)
    expect(receivedFrame.pens[0].x).toBeLessThan(ECG_COLUMNS - 1)
    expect(sentCols.slice(0, 20).some((c) => c.direction === 'sent')).toBe(true)
    expect(receivedCols.slice(-20).some((c) => c.direction === 'received')).toBe(true)
  })

  it('不同帧步进下描绘出的波形几何一致', () => {
    const coarse = createEcgColumns()
    const fine = createEcgColumns()
    const pulse = makePulse('sent')
    let coarseNow = 0
    for (let i = 0; i < 5; i += 1) {
      advanceEcgFrame(coarse, [pulse], coarseNow, coarseNow + 200)
      coarseNow += 200
    }
    let now = 0
    for (let i = 0; i < 50; i += 1) {
      advanceEcgFrame(fine, [pulse], now, now + 20)
      now += 20
    }
    coarse.forEach((col, x) => {
      expect(Math.abs(col.y - fine[x].y)).toBeLessThan(0.05)
    })
  })

  it('脉冲结束后余辉逐渐衰减至平线并停止激活', () => {
    const columns = createEcgColumns()
    const pulse = makePulse('sent', 0, pulseTravelDuration(1500))
    const mid = advanceEcgFrame(columns, [pulse], 0, 600)
    expect(mid.active).toBe(true)
    expect(mid.segments.length).toBeGreaterThan(0)

    let result = mid
    for (const t of [800, 1000, 1200, 1350]) {
      result = advanceEcgFrame(columns, result.alive, t - 200, t)
    }
    expect(result.alive).toHaveLength(0)
    expect(result.active).toBe(true)
    expect(result.segments.some((s) => s.opacity < 1)).toBe(true)

    result = advanceEcgFrame(columns, result.alive, 1500, 5000)
    expect(result.active).toBe(false)
    expect(result.segments).toHaveLength(0)
    expect(columns.every((c) => c.energy === 0 && c.y === ECG_BASELINE_Y)).toBe(true)
  })
})
