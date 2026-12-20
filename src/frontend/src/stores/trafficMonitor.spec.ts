import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  applyTrafficMonitor,
  ensureTrafficMonitorSubscription,
  normalizeTrafficMonitorInterval,
  recordTraffic,
  sampleTrafficWindow,
  trafficMonitorEnabled,
  trafficMonitorIntervalMs
} from './trafficMonitor'

const handlers = vi.hoisted(() => ({
  onRequestCaptured: vi.fn(),
  onResponseCaptured: vi.fn(),
  onWebsocketFrameCaptured: vi.fn()
}))

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: handlers }))

describe('trafficMonitor store', () => {
  afterEach(() => {
    applyTrafficMonitor({ enabled: true, intervalMs: 5000 })
    sampleTrafficWindow()
  })

  it('缺省与异常配置回退为默认开启、5 秒采样', () => {
    applyTrafficMonitor(undefined)
    expect(trafficMonitorEnabled.value).toBe(true)
    expect(trafficMonitorIntervalMs.value).toBe(5000)

    applyTrafficMonitor(null)
    expect(trafficMonitorEnabled.value).toBe(true)
    expect(trafficMonitorIntervalMs.value).toBe(5000)

    applyTrafficMonitor({ enabled: false, intervalMs: Number.NaN })
    expect(trafficMonitorEnabled.value).toBe(false)
    expect(trafficMonitorIntervalMs.value).toBe(5000)
  })

  it('采样间隔钳制在 1500–15000 毫秒', () => {
    expect(normalizeTrafficMonitorInterval(200)).toBe(1500)
    expect(normalizeTrafficMonitorInterval(99999)).toBe(15000)
    expect(normalizeTrafficMonitorInterval(1500)).toBe(1500)
    expect(normalizeTrafficMonitorInterval(15000)).toBe(15000)
    expect(normalizeTrafficMonitorInterval('3500')).toBe(3500)
    expect(normalizeTrafficMonitorInterval('')).toBe(5000)
    expect(normalizeTrafficMonitorInterval(undefined)).toBe(5000)
  })

  it('按方向累计并在采样后清零窗口', () => {
    recordTraffic('sent', 120)
    recordTraffic('sent', 0)
    recordTraffic('received', 2048)
    recordTraffic('received', -5)

    expect(sampleTrafficWindow()).toEqual({
      sentCount: 2,
      sentBytes: 120,
      receivedCount: 2,
      receivedBytes: 2048
    })
    expect(sampleTrafficWindow()).toEqual({
      sentCount: 0,
      sentBytes: 0,
      receivedCount: 0,
      receivedBytes: 0
    })
  })

  it('关闭时不累计流量', () => {
    applyTrafficMonitor({ enabled: false, intervalMs: 5000 })
    recordTraffic('sent', 500)
    recordTraffic('received', 500)
    expect(sampleTrafficWindow().sentCount).toBe(0)
    expect(sampleTrafficWindow().receivedCount).toBe(0)
  })

  it('HTTP 与 WS 事件映射到发送/响应方向且仅订阅一次', () => {
    ensureTrafficMonitorSubscription()
    ensureTrafficMonitorSubscription()
    expect(handlers.onRequestCaptured).toHaveBeenCalledTimes(1)
    expect(handlers.onResponseCaptured).toHaveBeenCalledTimes(1)
    expect(handlers.onWebsocketFrameCaptured).toHaveBeenCalledTimes(1)

    const onRequest = handlers.onRequestCaptured.mock.calls[0][0]
    const onResponse = handlers.onResponseCaptured.mock.calls[0][0]
    const onFrame = handlers.onWebsocketFrameCaptured.mock.calls[0][0]

    onRequest({ request: { body: 'hello' } })
    onResponse({ size: 300 })
    onFrame({ direction: 'c2s', size: 40 })
    onFrame({ direction: 's2c', size: 60 })

    expect(sampleTrafficWindow()).toEqual({
      sentCount: 2,
      sentBytes: 45,
      receivedCount: 2,
      receivedBytes: 360
    })

    applyTrafficMonitor({ enabled: false, intervalMs: 5000 })
    onRequest({ request: { body: 'ignored' } })
    onFrame({ direction: 'c2s', size: 99 })
    expect(sampleTrafficWindow().sentCount).toBe(0)
  })
})
