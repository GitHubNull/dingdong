// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { playStartupSound, STARTUP_SOUND_PRESETS } from './startupSound'

interface RampCall {
  method: string
  value: number
  time: number
}

class FakeAudioParam {
  value: number
  readonly calls: RampCall[] = []

  constructor(initial: number) {
    this.value = initial
  }

  setValueAtTime(value: number, time: number): this {
    this.value = value
    this.calls.push({ method: 'setValueAtTime', value, time })
    return this
  }

  linearRampToValueAtTime(value: number, time: number): this {
    this.value = value
    this.calls.push({ method: 'linearRampToValueAtTime', value, time })
    return this
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    this.value = value
    this.calls.push({ method: 'exponentialRampToValueAtTime', value, time })
    return this
  }
}

class FakeOscillatorNode {
  type = 'sine'
  readonly frequency = new FakeAudioParam(440)
  readonly startCalls: number[] = []
  readonly stopCalls: number[] = []
  readonly targets: unknown[] = []
  disconnected = false

  connect(target: unknown): unknown {
    this.targets.push(target)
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
  readonly gain = new FakeAudioParam(1)
  readonly targets: unknown[] = []
  disconnected = false

  connect(target: unknown): unknown {
    this.targets.push(target)
    return target
  }

  disconnect(): void {
    this.disconnected = true
  }
}

class FakeBiquadFilterNode {
  type = 'lowpass'
  readonly frequency = new FakeAudioParam(350)
  readonly targets: unknown[] = []

  connect(target: unknown): unknown {
    this.targets.push(target)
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

function lastContext(): FakeAudioContext {
  const ctx = FakeAudioContext.instances[FakeAudioContext.instances.length - 1]
  if (!ctx) throw new Error('未创建 AudioContext')
  return ctx
}

const BELL_RATIOS = [0.5, 1.0, 2.37, 2.94, 4.16]
const BELL_WEIGHTS = [0.18, 0.4, 0.2, 0.14, 0.08]
const FADE_IN = 0.012
const MIN_GAIN = 0.0001
const STOP_MARGIN = 0.05

describe('playStartupSound', () => {
  beforeEach(() => {
    FakeAudioContext.instances = []
    FakeAudioContext.nextOptions = {}
    vi.stubGlobal('AudioContext', FakeAudioContext)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('暴露三预设元信息（顺序与时长）', () => {
    expect(STARTUP_SOUND_PRESETS.map((p) => p.id)).toEqual([
      'moyeBell',
      'clearDingdong',
      'nightChime'
    ])
    expect(STARTUP_SOUND_PRESETS.map((p) => p.durationMs)).toEqual([5600, 5300, 6000])
  })

  it('moyeBell：两次舒展的金钟敲击、纯四度下行、非整数泛音列、包络与 5.6s 时长', async () => {
    const playback = await playStartupSound('moyeBell')
    const ctx = lastContext()

    // 5 泛音 × 2 击
    expect(ctx.oscillators).toHaveLength(10)
    // 第一击基频 392，第二击下行纯四度（×3/4 = 294）
    const freqs = ctx.oscillators.map((o) => o.frequency.value)
    const expected = [...BELL_RATIOS.map((r) => 392 * r), ...BELL_RATIOS.map((r) => 294 * r)]
    freqs.forEach((f, i) => expect(f).toBeCloseTo(expected[i] ?? 0, 3))
    // 非整数泛音列
    expect(BELL_RATIOS.filter((r) => Number.isInteger(r)).length).toBeLessThan(BELL_RATIOS.length)

    // 时序：第一击 0s，第二击 1.55s
    ctx.oscillators.slice(0, 5).forEach((o) => expect(o.startCalls).toEqual([0]))
    ctx.oscillators.slice(5).forEach((o) => expect(o.startCalls).toEqual([1.55]))

    // 统一主增益，连接到 destination
    const master = ctx.gains[0]
    expect(master?.gain.value).toBe(0.5)
    expect(master?.targets).toContain(ctx.destination)

    // 包络：短淡入 + 指数淡出；同一击峰值按权重归一化（和 = 1）
    const envelopes = ctx.gains.slice(1)
    expect(envelopes).toHaveLength(10)
    const strikePeaks = [
      envelopes.slice(0, 5).map((g) => g.gain.calls[1]?.value ?? 0),
      envelopes.slice(5).map((g) => g.gain.calls[1]?.value ?? 0)
    ]
    strikePeaks.forEach((peaks) => {
      const sum = peaks.reduce((a, b) => a + b, 0)
      expect(sum).toBeCloseTo(1, 6)
      peaks.forEach((peak, i) => expect(peak).toBeCloseTo(BELL_WEIGHTS[i] ?? 0, 6))
    })
    // 第一击 setValue(0,0) → linear(peak, 0.012) → exponential(MIN, 3.0)
    const env0 = envelopes[0]?.gain.calls ?? []
    expect(env0[0]).toEqual({ method: 'setValueAtTime', value: 0, time: 0 })
    expect(env0[1]?.method).toBe('linearRampToValueAtTime')
    expect(env0[1]?.time).toBeCloseTo(FADE_IN, 6)
    expect(env0[2]).toMatchObject({ method: 'exponentialRampToValueAtTime', value: MIN_GAIN })
    expect(env0[2]?.time).toBeCloseTo(3.0, 6)
    // 第二击起始 1.55s，衰减 3.8s，总时长约 5.6s
    const env5 = envelopes[5]?.gain.calls ?? []
    expect(env5[0]).toEqual({ method: 'setValueAtTime', value: 0, time: 1.55 })
    expect(env5[2]?.time).toBeCloseTo(5.35, 6)
    ctx.oscillators.slice(5).forEach((o) =>
      expect(o.stopCalls[0]).toBeCloseTo(1.55 + 3.8 + STOP_MARGIN, 6)
    )

    playback.stop()
    await playback.done
  })

  it('clearDingdong：放慢间隔的明亮双音（叮 1046.5 → 咚 784）、约 5.3s', async () => {
    const playback = await playStartupSound('clearDingdong')
    const ctx = lastContext()

    expect(ctx.oscillators).toHaveLength(6)
    expect(ctx.oscillators[0]?.frequency.value).toBeCloseTo(1046.5, 3)
    expect(ctx.oscillators[3]?.frequency.value).toBeCloseTo(784, 3)
    ctx.oscillators.slice(0, 3).forEach((o) => expect(o.startCalls).toEqual([0]))
    ctx.oscillators.slice(3).forEach((o) => expect(o.startCalls).toEqual([1.65]))
    // 总时长：最后一击 1.65 + 3.4 + 收尾余量 ≤ 5.3s
    const lastStop = ctx.oscillators[3]?.stopCalls[0] ?? 0
    expect(lastStop).toBeLessThanOrEqual(5.3)
    // 轻量泛音列权重归一化
    const envelopes = ctx.gains.slice(1, 4)
    const sum = envelopes.reduce((acc, g) => acc + (g.gain.calls[1]?.value ?? 0), 0)
    expect(sum).toBeCloseTo(1, 6)

    playback.stop()
    await playback.done
  })

  it('nightChime：低沉单击远钟、低通滤波、约 6s 长尾', async () => {
    const playback = await playStartupSound('nightChime')
    const ctx = lastContext()

    expect(ctx.filters).toHaveLength(1)
    expect(ctx.filters[0]?.type).toBe('lowpass')
    expect(ctx.filters[0]?.frequency.value).toBe(1200)
    expect(ctx.oscillators).toHaveLength(5)
    expect(ctx.oscillators[1]?.frequency.value).toBeCloseTo(174.61, 3)
    const env = ctx.gains[1]?.gain.calls ?? []
    expect(env[2]?.time).toBeCloseTo(5.1, 6)
    expect(ctx.oscillators[0]?.stopCalls[0]).toBeCloseTo(5.1 + STOP_MARGIN, 6)

    playback.stop()
    await playback.done
  })

  it('stop 立即停止全部 oscillator、断开 gain 并关闭 context，幂等', async () => {
    const playback = await playStartupSound('moyeBell')
    const ctx = lastContext()

    playback.stop()
    await playback.done

    for (const osc of ctx.oscillators) {
      expect(osc.stopCalls.length).toBeGreaterThanOrEqual(1)
      expect(osc.disconnected).toBe(true)
    }
    for (const gain of ctx.gains.slice(1)) {
      expect(gain.disconnected).toBe(true)
    }
    expect(ctx.close).toHaveBeenCalledTimes(1)

    playback.stop()
    expect(ctx.close).toHaveBeenCalledTimes(1)
  })

  it('自然播完后自动清理并关闭 context', async () => {
    vi.useFakeTimers()
    try {
      const playback = await playStartupSound('clearDingdong')
      const ctx = lastContext()
      vi.advanceTimersByTime(5450)
      await playback.done
      expect(ctx.close).toHaveBeenCalledTimes(1)
      expect(ctx.oscillators.every((o) => o.disconnected)).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('suspended 时仅尝试一次 resume，成功后正常播放', async () => {
    FakeAudioContext.nextOptions = { state: 'suspended' }
    const playback = await playStartupSound('nightChime')
    const ctx = lastContext()
    expect(ctx.resume).toHaveBeenCalledTimes(1)
    expect(ctx.oscillators.length).toBeGreaterThan(0)
    playback.stop()
    await playback.done
  })

  it('resume 拒绝时清理并抛错，不产生未处理 Promise', async () => {
    FakeAudioContext.nextOptions = { state: 'suspended', resumeError: new Error('NotAllowedError') }
    await expect(playStartupSound('moyeBell')).rejects.toThrow('启动提示音播放失败')
    const ctx = lastContext()
    expect(ctx.oscillators).toHaveLength(0)
    expect(ctx.close).toHaveBeenCalledTimes(1)
  })

  it('AudioContext 构造失败直接抛错', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no audio')
        }
      }
    )
    await expect(playStartupSound('moyeBell')).rejects.toThrow('AudioContext 创建失败')
  })
})
