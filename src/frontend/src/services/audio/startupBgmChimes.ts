import { STARTUP_BGM_SCORES } from './startupBgmScores'
import type {
  CompleteChimeSpec,
  StartupAnimationStyle,
  StartupAnimationStyleMeta
} from './startupBgmTypes'

/** 三套风格各自专属的“启动完成 / 启动成功”单独一声提示音。 */
export const STARTUP_COMPLETE_CHIMES: Record<StartupAnimationStyle, CompleteChimeSpec> = {
  // 现代酷炫：D5 晶体未来感单声定音（利落清透）
  modern: {
    baseFreq: 587.33,
    attackSec: 0.008,
    decaySec: 1.05,
    durationSec: 1.15,
    masterGain: 0.46,
    lowpassHz: 5200,
    partials: [
      { ratio: 1.0, weight: 0.42, wave: 'triangle' },
      { ratio: 1.5, weight: 0.26, wave: 'sine' },
      { ratio: 2.0, weight: 0.2, wave: 'sine', slideFromRatio: 1.94, slideSec: 0.045 },
      { ratio: 3.0, weight: 0.12, wave: 'sine' }
    ]
  },
  // 优雅气质：G5 暖金流韵单声钟韵（温润悠扬）
  elegant: {
    baseFreq: 783.99,
    attackSec: 0.016,
    decaySec: 1.72,
    durationSec: 1.85,
    masterGain: 0.44,
    lowpassHz: 2600,
    partials: [
      { ratio: 0.5, weight: 0.22, wave: 'sine' },
      { ratio: 1.0, weight: 0.46, wave: 'sine' },
      { ratio: 2.01, weight: 0.19, wave: 'sine' },
      { ratio: 2.98, weight: 0.09, wave: 'sine' },
      { ratio: 4.08, weight: 0.04, wave: 'sine' }
    ]
  },
  // 可爱调皮：C6 俏皮气泡叮铃单声（轻快灵动）
  playful: {
    baseFreq: 1046.5,
    attackSec: 0.007,
    decaySec: 0.85,
    durationSec: 0.95,
    masterGain: 0.44,
    lowpassHz: 4600,
    partials: [
      { ratio: 1.0, weight: 0.56, wave: 'sine', slideFromRatio: 0.75, slideSec: 0.065 },
      { ratio: 1.5, weight: 0.24, wave: 'triangle', slideFromRatio: 1.25, slideSec: 0.055 },
      { ratio: 2.0, weight: 0.2, wave: 'sine' }
    ]
  }
}

export const STARTUP_ANIMATION_STYLES: readonly StartupAnimationStyleMeta[] = (
  ['modern', 'elegant', 'playful'] as const
).map((id) => ({
  id,
  durationMs: Math.round(STARTUP_BGM_SCORES[id].durationSec * 1000),
  bpm: STARTUP_BGM_SCORES[id].bpm,
  completeSoundMs: Math.round(STARTUP_COMPLETE_CHIMES[id].durationSec * 1000)
}))
