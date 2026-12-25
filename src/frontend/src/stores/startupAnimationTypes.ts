import type { StartupAnimationSettings, StartupAnimationStyle } from '@/services/api/settingsTypes'
import { STARTUP_ANIMATION_STYLES } from '@/services/audio/startupBgm'
import { STARTUP_ANIMATION_MAX_DURATION_MS } from '@/services/audio/startupBgmTypes'

export const STARTUP_ANIMATION_ATTEMPT_KEY = 'dingdong.startup-animation-attempted.v1'

export type StartupTaskId = 'shortcuts' | 'project' | 'proxy' | 'scope' | 'plugins'
export type StartupTaskStatus = 'pending' | 'running' | 'done' | 'error'
export type StartupAnimationPhase = 'idle' | 'playing' | 'waitingInit' | 'exiting'

export interface StartupInitTask {
  id: StartupTaskId
  status: StartupTaskStatus
}

export interface StartupBootstrapTaskDef {
  id: StartupTaskId
  run: () => Promise<unknown> | unknown
}

export const DEFAULT_STARTUP_ANIMATION_SETTINGS: StartupAnimationSettings = {
  enabled: true,
  style: 'modern'
}

export const EXIT_TRANSITION_MS = 420
export const BGM_FADE_OUT_MS = 240
export const HARD_CAP_MS = STARTUP_ANIMATION_MAX_DURATION_MS - 1500
export const PREVIEW_DEMO_TASK_IDS: readonly StartupTaskId[] = [
  'shortcuts',
  'project',
  'proxy',
  'scope',
  'plugins'
]

export function styleMetaOf(style: StartupAnimationStyle) {
  return (
    STARTUP_ANIMATION_STYLES.find((item) => item.id === style) ??
    STARTUP_ANIMATION_STYLES[0]
  )
}

let fallbackAttempted = false

export function markStartupAnimationAttempted(): boolean {
  try {
    const storage = window.sessionStorage
    if (storage.getItem(STARTUP_ANIMATION_ATTEMPT_KEY) !== null) return false
    storage.setItem(STARTUP_ANIMATION_ATTEMPT_KEY, '1')
    return true
  } catch {
    if (fallbackAttempted) return false
    fallbackAttempted = true
    return true
  }
}

export function resetStartupAnimationAttempted(): void {
  fallbackAttempted = false
  try {
    window.sessionStorage.removeItem(STARTUP_ANIMATION_ATTEMPT_KEY)
  } catch {
    // 忽略存储不可用
  }
}
