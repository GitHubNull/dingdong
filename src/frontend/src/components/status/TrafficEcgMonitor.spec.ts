// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

import TrafficEcgMonitor from './TrafficEcgMonitor.vue'
import { applyTrafficMonitor, sampleTrafficWindow } from '@/stores/trafficMonitor'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

const handlers = vi.hoisted(() => ({
  onRequestCaptured: vi.fn(),
  onResponseCaptured: vi.fn(),
  onWebsocketFrameCaptured: vi.fn()
}))
vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: handlers }))

let rafSeq = 0
let rafCallbacks = new Map<number, FrameRequestCallback>()

function runFrame(now: number): void {
  const callbacks = [...rafCallbacks.values()]
  rafCallbacks.clear()
  for (const callback of callbacks) callback(now)
}

describe('TrafficEcgMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    rafSeq = 0
    rafCallbacks = new Map()
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      const id = ++rafSeq
      rafCallbacks.set(id, callback)
      return id
    }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => {
      rafCallbacks.delete(id)
    }))
    applyTrafficMonitor({ enabled: true, intervalMs: 5000 })
    sampleTrafficWindow()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('无流量时保持静态基线，不调度动画帧', async () => {
    const wrapper = mount(TrafficEcgMonitor)
    await flushPromises()

    vi.advanceTimersByTime(15000)
    await flushPromises()

    expect(wrapper.find('.ecg-monitor--idle').exists()).toBe(true)
    expect(wrapper.findAll('.ecg-monitor__trace')).toHaveLength(0)
    expect(wrapper.findAll('.ecg-monitor__pen')).toHaveLength(0)
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('扫描笔实时描绘：发送向右、响应向左，余辉散尽后停止动画帧', async () => {
    const wrapper = mount(TrafficEcgMonitor)
    await flushPromises()

    const onRequest = handlers.onRequestCaptured.mock.calls[0][0]
    const onFrame = handlers.onWebsocketFrameCaptured.mock.calls[0][0]
    onRequest({ request: { body: 'hello' } })
    onFrame({ direction: 's2c', size: 512 })

    vi.advanceTimersByTime(5000)
    await flushPromises()
    expect(wrapper.find('.ecg-monitor--active').exists()).toBe(true)
    expect(rafCallbacks.size).toBe(1)

    const start = performance.now()
    runFrame(start + 200)
    await flushPromises()
    const earlyPens = wrapper.findAll('.ecg-monitor__pen')
    expect(earlyPens).toHaveLength(2)
    expect(earlyPens[0].classes()).toContain('ecg-monitor__pen--sent')
    expect(earlyPens[1].classes()).toContain('ecg-monitor__pen--received')
    const sentEarly = Number(earlyPens[0].attributes('cx'))
    const receivedEarly = Number(earlyPens[1].attributes('cx'))
    expect(wrapper.findAll('.ecg-monitor__trace').length).toBeGreaterThan(0)

    runFrame(start + 1200)
    await flushPromises()
    const latePens = wrapper.findAll('.ecg-monitor__pen')
    expect(Number(latePens[0].attributes('cx'))).toBeGreaterThan(sentEarly)
    expect(Number(latePens[1].attributes('cx'))).toBeLessThan(receivedEarly)

    for (let t = 1300; t <= 4600; t += 100) {
      runFrame(start + t)
      await flushPromises()
    }
    expect(wrapper.findAll('.ecg-monitor__pen')).toHaveLength(0)
    expect(wrapper.findAll('.ecg-monitor__trace')).toHaveLength(0)
    expect(wrapper.find('.ecg-monitor--idle').exists()).toBe(true)
    expect(rafCallbacks.size).toBe(0)
    wrapper.unmount()
  })

  it('运行中修改采样间隔会重排采样器，卸载时取消动画帧', async () => {
    const wrapper = mount(TrafficEcgMonitor)
    await flushPromises()

    applyTrafficMonitor({ enabled: true, intervalMs: 1500 })
    await flushPromises()
    handlers.onResponseCaptured.mock.calls[0][0]({ size: 128 })

    vi.advanceTimersByTime(1500)
    await flushPromises()
    expect(rafCallbacks.size).toBe(1)
    runFrame(performance.now() + 200)
    await flushPromises()
    expect(wrapper.findAll('.ecg-monitor__pen')).toHaveLength(1)
    expect(wrapper.findAll('.ecg-monitor__trace').length).toBeGreaterThan(0)

    wrapper.unmount()
    expect(cancelAnimationFrame).toHaveBeenCalled()
    expect(rafCallbacks.size).toBe(0)
  })
})
