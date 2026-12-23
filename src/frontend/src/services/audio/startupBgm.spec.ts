// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  playStartupBgm,
  playStartupCompleteSound,
  STARTUP_ANIMATION_MAX_DURATION_MS,
  STARTUP_ANIMATION_STYLES
} from './startupBgm'
import type { StartupAnimationStyle } from '@/services/api'

class FakeAudioParam {
  value = 0
  setValueAtTime = vi.fn((v: number) => {
    this.value = v
  })
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
  cancelScheduledValues = vi.fn()
}

class FakeAudioNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeGainNode extends FakeAudioNode {
  gain = new FakeAudioParam()
}

class FakeFilterNode extends FakeAudioNode {
  type: BiquadFilterType = 'lowpass'
  frequency = new FakeAudioParam()
  Q = new FakeAudioParam()
}

class FakeOscillatorNode extends FakeAudioNode {
  type: OscillatorType = 'sine'
  frequency = new FakeAudioParam()
  detune = new FakeAudioParam()
  start = vi.fn()
  stop = vi.fn()
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  currentTime = 0
  state: AudioContextState = 'running'
  destination = new FakeAudioNode()
  oscillators: FakeOscillatorNode[] = []
  gains: FakeGainNode[] = []
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  close = vi.fn(async () => {
    this.state = 'closed'
  })

  constructor() {
    FakeAudioContext.instances.push(this)
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode()
    this.gains.push(node)
    return node
  }

  createBiquadFilter(): FakeFilterNode {
    return new FakeFilterNode()
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode()
    this.oscillators.push(node)
    return node
  }
}

describe('services/audio/startupBgm', () => {
  const originalAudioContext = globalThis.AudioContext

  afterEach(() => {
    vi.useRealTimers()
    FakeAudioContext.instances = []
    if (originalAudioContext) {
      globalThis.AudioContext = originalAudioContext
    } else {
      delete (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
    }
  })

  it('keeps all three styles within the 10–20s target range and under 30s max', () => {
    expect(STARTUP_ANIMATION_STYLES.map((s) => s.id)).toEqual(['modern', 'elegant', 'playful'])
    for (const style of STARTUP_ANIMATION_STYLES) {
      expect(style.durationMs).toBeGreaterThanOrEqual(10_000)
      expect(style.durationMs).toBeLessThanOrEqual(20_000)
      expect(style.durationMs).toBeLessThan(STARTUP_ANIMATION_MAX_DURATION_MS)
    }
  })

  it.each<StartupAnimationStyle>(['modern', 'elegant', 'playful'])(
    'synthesizes %s BGM, supports live mute, and stops cleanly with fade-out',
    async (style) => {
      vi.useFakeTimers()
      globalThis.AudioContext = FakeAudioContext as unknown as typeof AudioContext

      const playback = await playStartupBgm(style)
      expect(FakeAudioContext.instances).toHaveLength(1)
      const ctx = FakeAudioContext.instances[0]
      expect(ctx.oscillators.length).toBeGreaterThan(20)

      playback.setMuted(true)
      playback.setMuted(false)

      const stopPromise = playback.stop(120)
      await vi.advanceTimersByTimeAsync(200)
      await stopPromise
      await playback.done

      expect(ctx.close).toHaveBeenCalledTimes(1)
    }
  )

  it.each<StartupAnimationStyle>(['modern', 'elegant', 'playful'])(
    'synthesizes %s single startup completion chime and closes AudioContext',
    async (style) => {
      vi.useFakeTimers()
      globalThis.AudioContext = FakeAudioContext as unknown as typeof AudioContext

      const playback = await playStartupCompleteSound(style)
      expect(FakeAudioContext.instances).toHaveLength(1)
      const ctx = FakeAudioContext.instances[0]
      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(3)

      await vi.advanceTimersByTimeAsync(2500)
      await playback.done

      expect(ctx.close).toHaveBeenCalledTimes(1)
    }
  )
})
