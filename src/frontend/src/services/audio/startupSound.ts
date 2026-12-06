/** 纯 Web Audio 实时合成的启动提示音，不依赖音频资产。 */

import type { StartupSoundPreset } from '@/services/api/settingsTypes'

export type { StartupSoundPreset } from '@/services/api/settingsTypes'

/** 播放句柄：可 await done 等待完成，或 stop() 立即终止（幂等）。 */
export interface StartupSoundPlayback {
  /** 自然播完或被 stop() 后 resolve；永不 reject。 */
  readonly done: Promise<void>
  /** 停止播放并清理 oscillator/gain 与 AudioContext。 */
  stop(): void
}

/** 预设元信息（供 UI 列表与测试断言时长）。 */
export interface StartupSoundPresetInfo {
  id: StartupSoundPreset
  durationMs: number
}

interface PartialSpec {
  /** 相对基频倍率，允许非整数（非整数泛音列更接近真实钟声）。 */
  ratio: number
  /** 归一化权重：同一击内所有泛音权重相加等于 1。 */
  weight: number
}

interface StrikeSpec {
  /** 相对播放起点的敲击时刻（秒）。 */
  at: number
  /** 基频（Hz）。 */
  baseFreq: number
  /** 单击指数衰减时长（秒）。 */
  decay: number
  partials: readonly PartialSpec[]
}

interface PresetSpec {
  strikes: readonly StrikeSpec[]
  /** 全段总时长（秒），自动清理定时器依据。 */
  duration: number
  /** 可选低通截止频率（Hz），营造远钟距离感。 */
  lowpassHz?: number
}

/** 三预设共用的统一主增益（0~1）。 */
const MASTER_GAIN = 0.5
/** 短淡入时长（秒），避免起始爆音。 */
const FADE_IN_SECONDS = 0.012
/** 指数淡出终点增益（exponentialRamp 不允许到 0）。 */
const MIN_GAIN = 0.0001
/** oscillator 在包络结束后再多留的收尾余量（秒）。 */
const STOP_MARGIN_SECONDS = 0.05
/** 自动清理定时器余量（毫秒）。 */
const CLEANUP_MARGIN_MS = 80

/** 钟类非整数泛音列（近似金钟 hum/prime/tierce/quint/nominal），权重和 = 1。 */
const BELL_PARTIALS: readonly PartialSpec[] = [
  { ratio: 0.5, weight: 0.18 },
  { ratio: 1.0, weight: 0.4 },
  { ratio: 2.37, weight: 0.2 },
  { ratio: 2.94, weight: 0.14 },
  { ratio: 4.16, weight: 0.08 }
]

/** 明亮双音用的轻量泛音列，权重和 = 1。 */
const TONE_PARTIALS: readonly PartialSpec[] = [
  { ratio: 1.0, weight: 0.82 },
  { ratio: 2.01, weight: 0.13 },
  { ratio: 4.05, weight: 0.05 }
]

const PRESETS: Record<StartupSoundPreset, PresetSpec> = {
  // 两次舒展的金钟敲击，第二击下行纯四度（392 → 294 = ×3/4）
  moyeBell: {
    strikes: [
      { at: 0, baseFreq: 392, decay: 3.0, partials: BELL_PARTIALS },
      { at: 1.55, baseFreq: 294, decay: 3.8, partials: BELL_PARTIALS }
    ],
    duration: 5.6
  },
  // 放慢间隔的明亮叮咚（C6 → G5）
  clearDingdong: {
    strikes: [
      { at: 0, baseFreq: 1046.5, decay: 2.6, partials: TONE_PARTIALS },
      { at: 1.65, baseFreq: 784, decay: 3.4, partials: TONE_PARTIALS }
    ],
    duration: 5.3
  },
  // 低沉远钟单击（F3），低通滤波与长尾营造距离感
  nightChime: {
    strikes: [{ at: 0, baseFreq: 174.61, decay: 5.1, partials: BELL_PARTIALS }],
    duration: 6.0,
    lowpassHz: 1200
  }
}

/** 三个预设的元信息列表（顺序固定）。 */
export const STARTUP_SOUND_PRESETS: readonly StartupSoundPresetInfo[] = [
  'moyeBell',
  'clearDingdong',
  'nightChime'
].map((id) => ({
  id: id as StartupSoundPreset,
  durationMs: Math.round(PRESETS[id as StartupSoundPreset].duration * 1000)
}))

function describeCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** 播放指定预设；失败会在清理资源后抛出。 */
export async function playStartupSound(preset: StartupSoundPreset): Promise<StartupSoundPlayback> {
  const spec = PRESETS[preset]
  let ctx: AudioContext
  try {
    ctx = new AudioContext()
  } catch (error) {
    throw new Error(`AudioContext 创建失败：${describeCause(error)}`)
  }

  const oscillators: OscillatorNode[] = []
  const envelopes: GainNode[] = []
  let cleaned = false
  let timer = 0
  let resolveDone: () => void = () => {}
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
  })

  const cleanup = (): void => {
    if (cleaned) return
    cleaned = true
    if (timer !== 0) window.clearTimeout(timer)
    for (const osc of oscillators) {
      try {
        osc.stop()
      } catch {
        // 已停止的 oscillator 重复 stop 抛错，忽略
      }
      try {
        osc.disconnect()
      } catch {
        // 已断开时忽略
      }
    }
    for (const env of envelopes) {
      try {
        env.disconnect()
      } catch {
        // 已断开时忽略
      }
    }
    if (ctx.state !== 'closed') {
      void ctx.close().catch(() => {
        // 关闭失败忽略
      })
    }
    resolveDone()
  }

  try {
    if (ctx.state === 'suspended') {
      // 只尝试一次 resume；拒绝即视为播放失败
      await ctx.resume()
    }

    const master = ctx.createGain()
    master.gain.value = MASTER_GAIN
    master.connect(ctx.destination)

    let bus: AudioNode = master
    if (spec.lowpassHz !== undefined) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = spec.lowpassHz
      filter.connect(master)
      bus = filter
    }

    for (const strike of spec.strikes) {
      const t0 = ctx.currentTime + strike.at
      const weightSum = strike.partials.reduce((sum, p) => sum + p.weight, 0) || 1
      for (const partial of strike.partials) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.value = strike.baseFreq * partial.ratio

        const env = ctx.createGain()
        // 按泛音数量归一化：同一击各泛音峰值之和恒等于 1（再乘统一主增益）
        const peak = partial.weight / weightSum
        env.gain.setValueAtTime(0, t0)
        env.gain.linearRampToValueAtTime(peak, t0 + FADE_IN_SECONDS)
        env.gain.exponentialRampToValueAtTime(MIN_GAIN, t0 + strike.decay)

        osc.connect(env)
        env.connect(bus)
        osc.start(t0)
        osc.stop(t0 + strike.decay + STOP_MARGIN_SECONDS)

        oscillators.push(osc)
        envelopes.push(env)
      }
    }

    timer = window.setTimeout(cleanup, spec.duration * 1000 + CLEANUP_MARGIN_MS)
    return { done, stop: cleanup }
  } catch (error) {
    cleanup()
    throw new Error(`启动提示音播放失败：${describeCause(error)}`)
  }
}
