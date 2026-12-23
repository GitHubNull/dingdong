import type { StartupAnimationStyle } from '@/services/api/settingsTypes'

export type { StartupAnimationStyle } from '@/services/api/settingsTypes'

/** 启动动画 BGM 或专属启动成功音的播放句柄（幂等可随时淡出停止）。 */
export interface StartupBgmPlayback {
  readonly done: Promise<void>
  stop(fadeMs?: number): void
  setMuted(muted: boolean): void
}

export interface StartupAnimationStyleMeta {
  id: StartupAnimationStyle
  /** 动画与 BGM 的推荐总时长（毫秒），严格控制在 30 秒以内。 */
  durationMs: number
  /** 配乐节拍（BPM），供视觉渲染器做声画同频律动。 */
  bpm: number
  /** 专属启动成功单音时长（毫秒）。 */
  completeSoundMs: number
}

export interface SynthNote {
  /** 相对播放起点的发声时刻（秒）。 */
  at: number
  /** 音符持续时间（秒）。 */
  duration: number
  /** 基频（Hz）。 */
  freq: number
  /** 可选滑音目标频率（Hz），用于俏皮/科技扫频效果。 */
  slideToFreq?: number
  /** 滑音耗时（秒），默认占音符前段。 */
  slideSec?: number
  /** 波形类型。 */
  wave: OscillatorType
  /** 归一化音量（0~1，进入主总线前会再乘统一主增益）。 */
  gain: number
  /** 起音时间（秒）。 */
  attack: number
  /** 释放/衰减尾韵时间（秒）。 */
  release: number
  /** 可选独立低通截止频率（Hz）。 */
  filterHz?: number
  /** 可选双音失谐（音分），用于营造温暖 Pad 厚度。 */
  detuneCents?: number
}

export interface StyleScoreSpec {
  id: StartupAnimationStyle
  durationSec: number
  bpm: number
  masterGain: number
  busLowpassHz?: number
  notes: readonly SynthNote[]
}

export interface CompleteChimePartial {
  ratio: number
  weight: number
  wave?: OscillatorType
  slideFromRatio?: number
  slideSec?: number
}

export interface CompleteChimeSpec {
  baseFreq: number
  attackSec: number
  decaySec: number
  durationSec: number
  masterGain: number
  lowpassHz?: number
  partials: readonly CompleteChimePartial[]
}

/** MIDI 音高转频率（A4 = 69 = 440Hz）。 */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export const STARTUP_ANIMATION_MAX_DURATION_MS = 30_000
