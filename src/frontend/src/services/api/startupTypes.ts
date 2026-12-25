import type { StartupAnimationStyle } from './settingsTypes'

export interface StartupInitProgress {
  progress: number
  currentTaskId: string | null
  done: boolean
}

export interface StartupCompletion {
  style: StartupAnimationStyle
  muted: boolean
}

export interface StartupSnapshot extends StartupInitProgress {
  finished: boolean
  completion: StartupCompletion | null
}
