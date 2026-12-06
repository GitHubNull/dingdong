// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载（与 codeFont.spec 同款）。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { STARTUP_SOUND_ATTEMPT_KEY, startupSoundStore } from './startupSound'

class FakeOscillatorNode {
  type = 'sine'
  readonly frequency = { value: 440 }
  readonly startCalls: number[] = []
  readonly stopCalls: number[] = []
  disconnected = false

  connect(target: unknown): unknown {
    return target
  }

  disconnect(): void {
    this.disconnected = true
  }

  start(time = 0): void {
    this.startCalls.push(time)
  }

  stop(time = 0): void {
    this.stopCalls.push(time)
  }
}

class FakeGainNode {
  readonly gain = {
    value: 1,
    setValueAtTime: (_v: number, _t: number) => undefined,
    linearRampToValueAtTime: (_v: number, _t: number) => undefined,
    exponentialRampToValueAtTime: (_v: number, _t: number) => undefined
  }
  disconnected = false

  connect(target: unknown): unknown {
    return target
  }

  disconnect(): void {
    this.disconnected = true
  }
}

class FakeBiquadFilterNode {
  type = 'lowpass'
  readonly frequency = { value: 1600 }

  connect(target: unknown): unknown {
    return target
  }
}

interface FakeContextOptions {
  state?: 'running' | 'suspended'
  resumeError?: Error
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  static nextOptions: FakeContextOptions = {}

  currentTime = 0
  state: 'running' | 'suspended' | 'closed'
  readonly destination = { id: 'destination' }
  readonly oscillators: FakeOscillatorNode[] = []
  readonly gains: FakeGainNode[] = []
  readonly filters: FakeBiquadFilterNode[] = []
  readonly resume: ReturnType<typeof vi.fn>
  readonly close: ReturnType<typeof vi.fn>

  constructor() {
    const options = FakeAudioContext.nextOptions
    FakeAudioContext.nextOptions = {}
    this.state = options.state ?? 'running'
    this.resume = vi.fn(() => {
      this.state = 'running'
      return Promise.resolve()
    })
    if (options.resumeError) {
      this.resume = vi.fn(() => Promise.reject(options.resumeError))
    }
    this.close = vi.fn(() => {
      this.state = 'closed'
      return Promise.resolve()
    })
    FakeAudioContext.instances.push(this)
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode()
    this.oscillators.push(node)
    return node
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode()
    this.gains.push(node)
    return node
  }

  createBiquadFilter(): FakeBiquadFilterNode {
    const node = new FakeBiquadFilterNode()
    this.filters.push(node)
    return node
  }
}

async function flushMicrotasks(times = 8): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve()
  }
}

describe('startupSoundStore', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    FakeAudioContext.instances = []
    FakeAudioContext.nextOptions = {}
    startupSoundStore.resetForTests()
    startupSoundStore.configure({ enabled: true, preset: 'moyeBell' })
  })

  afterEach(() => {
    startupSoundStore.resetForTests()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('自动播放每会话只尝试一次，并写入版本化标记', async () => {
    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(window.sessionStorage.getItem(STARTUP_SOUND_ATTEMPT_KEY)).toBe('1')

    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(1)
  })

  it('enabled=false 也消耗尝试标记，不播放', async () => {
    startupSoundStore.configure({ enabled: false })
    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(0)
    expect(window.sessionStorage.getItem(STARTUP_SOUND_ATTEMPT_KEY)).toBe('1')

    startupSoundStore.configure({ enabled: true })
    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('会话已存在标记时不再自动播放', async () => {
    window.sessionStorage.setItem(STARTUP_SOUND_ATTEMPT_KEY, '1')
    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('sessionStorage 不可用时退化为模块级守卫，也只尝试一次', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('denied')
      }
    })
    try {
      startupSoundStore.tryAutoPlay()
      await flushMicrotasks()
      expect(FakeAudioContext.instances).toHaveLength(1)
      startupSoundStore.tryAutoPlay()
      await flushMicrotasks()
      expect(FakeAudioContext.instances).toHaveLength(1)
    } finally {
      if (original) Object.defineProperty(window, 'sessionStorage', original)
    }
  })

  it('自动播放 resume 失败时 console.warn 静默跳过', async () => {
    FakeAudioContext.nextOptions = { state: 'suspended', resumeError: new Error('autoplay denied') }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()

    expect(warn).toHaveBeenCalled()
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(FakeAudioContext.instances[0]?.resume).toHaveBeenCalledTimes(1)
    expect(FakeAudioContext.instances[0]?.close).toHaveBeenCalledTimes(1)
  })

  it('预览独立：不消费标记，快速连续预览先停旧段不叠音', async () => {
    const first = startupSoundStore.preview('clearDingdong')
    const second = startupSoundStore.preview('moyeBell')
    await first
    startupSoundStore.stop()
    await second

    expect(FakeAudioContext.instances).toHaveLength(2)
    const [ctxA, ctxB] = FakeAudioContext.instances
    // 第一段被取代时立即清理
    expect(ctxA?.oscillators.every((o) => o.stopCalls.length >= 1)).toBe(true)
    expect(ctxA?.close).toHaveBeenCalledTimes(1)
    // 第二段被 stop() 清理
    expect(ctxB?.close).toHaveBeenCalledTimes(1)
    // 预览不消费自动播放标记
    expect(window.sessionStorage.getItem(STARTUP_SOUND_ATTEMPT_KEY)).toBeNull()

    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(3)
  })

  it('预览失败抛给 UI', async () => {
    FakeAudioContext.nextOptions = { state: 'suspended', resumeError: new Error('denied') }
    await expect(startupSoundStore.preview()).rejects.toThrow('启动提示音播放失败')
  })

  it('dispose 停止播放但保留会话守卫，避免 HMR 后重播', async () => {
    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(1)

    startupSoundStore.dispose()
    expect(window.sessionStorage.getItem(STARTUP_SOUND_ATTEMPT_KEY)).toBe('1')

    startupSoundStore.tryAutoPlay()
    await flushMicrotasks()
    expect(FakeAudioContext.instances).toHaveLength(1)
  })
})
