import { computed, reactive, ref } from 'vue'

import type { StartupAnimationSettings, StartupAnimationStyle } from '@/services/api/settingsTypes'
import type { StartupInitProgress } from '@/services/api/startupTypes'
import {
  playStartupBgm,
  playStartupCompleteSound,
  type StartupBgmPlayback
} from '@/services/audio/startupBgm'
import { startupSoundStore } from '@/stores/startupSound'
import {
  BGM_FADE_OUT_MS,
  DEFAULT_STARTUP_ANIMATION_SETTINGS,
  EXIT_TRANSITION_MS,
  HARD_CAP_MS,
  markStartupAnimationAttempted,
  PREVIEW_DEMO_TASK_IDS,
  resetStartupAnimationAttempted,
  styleMetaOf,
  type StartupAnimationPhase,
  type StartupBootstrapTaskDef,
  type StartupInitTask
} from './startupAnimationTypes'

export { STARTUP_ANIMATION_ATTEMPT_KEY } from './startupAnimationTypes'
export type {
  StartupAnimationPhase,
  StartupBootstrapTaskDef,
  StartupInitTask,
  StartupTaskId,
  StartupTaskStatus
} from './startupAnimationTypes'

const settings = reactive<StartupAnimationSettings>({ ...DEFAULT_STARTUP_ANIMATION_SETTINGS })
const visible = ref(false)
const isPreview = ref(false)
const activeStyle = ref<StartupAnimationStyle>('modern')
const phase = ref<StartupAnimationPhase>('idle')
const muted = ref(false)
const skipRequested = ref(false)
const animationDone = ref(false)
const initDone = ref(false)
const initTasks = ref<StartupInitTask[]>([])
const remoteInit = ref<StartupInitProgress | null>(null)
let externalWindow = false

let runToken = 0
let bgmHandle: StartupBgmPlayback | null = null
let completeHandle: StartupBgmPlayback | null = null
let timers: number[] = []
let finishCallback: (() => void) | null = null

const initProgress = computed(() => {
  if (remoteInit.value) return remoteInit.value.progress
  if (initTasks.value.length === 0) return initDone.value ? 100 : 0
  const settled = initTasks.value.filter(
    (task) => task.status === 'done' || task.status === 'error'
  ).length
  return Math.round((settled / initTasks.value.length) * 100)
})

const currentTaskId = computed<string | null>(() => {
  if (remoteInit.value) return remoteInit.value.currentTaskId
  const running = initTasks.value.find((task) => task.status === 'running')
  if (running) return running.id
  const pending = initTasks.value.find((task) => task.status === 'pending')
  return pending ? pending.id : null
})
function clearTimers(): void {
  for (const id of timers) {
    window.clearTimeout(id)
  }
  timers = []
}
function scheduleTimer(fn: () => void, ms: number): void {
  timers.push(window.setTimeout(fn, ms))
}
function stopAudio(fadeBgmMs = 0): void {
  bgmHandle?.stop(fadeBgmMs)
  bgmHandle = null
  if (fadeBgmMs === 0) {
    completeHandle?.stop()
    completeHandle = null
  }
}
function configure(next?: Partial<StartupAnimationSettings> | null): void {
  if (!next) return
  if (next.enabled !== undefined) settings.enabled = next.enabled
  if (next.style !== undefined) settings.style = next.style
}
async function runTasksInParallel(
  tasks: readonly StartupBootstrapTaskDef[],
  token: number
): Promise<void> {
  initTasks.value = tasks.map((task) => ({ id: task.id, status: 'running' }))
  initDone.value = false

  await Promise.allSettled(
    tasks.map(async (task, index) => {
      try {
        await task.run()
        if (token !== runToken) return
        initTasks.value[index] = { id: task.id, status: 'done' }
      } catch (error) {
        console.warn(`[startup-animation] 初始化任务 ${task.id} 失败:`, error)
        if (token !== runToken) return
        initTasks.value[index] = { id: task.id, status: 'error' }
      }
    })
  )

  if (token !== runToken) return
  initDone.value = true
  maybeBeginExit(token)
}
function playDedicatedCompleteChime(style: StartupAnimationStyle, token: number): void {
  if (muted.value) return
  completeHandle?.stop()
  completeHandle = null
  void playStartupCompleteSound(style)
    .then((handle) => {
      if (token !== runToken) {
        handle.stop()
        return
      }
      completeHandle = handle
      void handle.done.then(() => {
        if (completeHandle === handle) completeHandle = null
      })
    })
    .catch((error) => {
      console.warn('[startup-animation] 专属启动成功提示音播放被跳过:', error)
    })
}
function maybeBeginExit(token: number): void {
  if (token !== runToken || !visible.value) return
  if (phase.value === 'exiting' || phase.value === 'idle') return
  const readyToLeave = animationDone.value || skipRequested.value
  if (!readyToLeave) return

  if (!initDone.value) {
    phase.value = 'waitingInit'
    return
  }

  phase.value = 'exiting'
  clearTimers()
  bgmHandle?.stop(BGM_FADE_OUT_MS)
  bgmHandle = null
  if (!externalWindow) playDedicatedCompleteChime(activeStyle.value, token)

  const cb = finishCallback
  finishCallback = null
  scheduleTimer(() => {
    if (token !== runToken) return
    visible.value = false
    phase.value = 'idle'
    isPreview.value = false
    cb?.()
  }, EXIT_TRANSITION_MS)
}
function beginPlayback(style: StartupAnimationStyle, token: number): void {
  const meta = styleMetaOf(style)
  const durationMs = Math.min(meta.durationMs, HARD_CAP_MS)

  // 确保不与独立启动提示音叠音
  startupSoundStore.stop()
  stopAudio(0)

  void playStartupBgm(style)
    .then((handle) => {
      if (token !== runToken || !visible.value || phase.value === 'exiting') {
        handle.stop()
        return
      }
      bgmHandle = handle
      if (muted.value) handle.setMuted(true)
      void handle.done.then(() => {
        if (bgmHandle === handle) bgmHandle = null
      })
    })
    .catch((error) => {
      console.warn('[startup-animation] BGM 自动播放被跳过:', error)
    })

  scheduleTimer(() => {
    if (token !== runToken) return
    animationDone.value = true
    maybeBeginExit(token)
  }, durationMs)

  // 严格保证任何异常情况下启动动画都不超过 30 秒
  scheduleTimer(() => {
    if (token !== runToken) return
    animationDone.value = true
    initDone.value = true
    maybeBeginExit(token)
  }, HARD_CAP_MS)
}
function beginOverlay(style: StartupAnimationStyle, previewMode: boolean): number {
  remoteInit.value = null
  externalWindow = false
  clearTimers()
  const token = ++runToken
  activeStyle.value = style
  isPreview.value = previewMode
  visible.value = true
  phase.value = 'playing'
  muted.value = false
  skipRequested.value = false
  animationDone.value = false
  initDone.value = false
  return token
}
async function startBackgroundBoot(tasks: readonly StartupBootstrapTaskDef[]): Promise<void> {
  await runTasksInParallel(tasks, ++runToken)
}
function startWindowBoot(style: StartupAnimationStyle, onFinish: () => void): void {
  const token = beginOverlay(style, false)
  externalWindow = true
  remoteInit.value = { progress: 0, currentTaskId: null, done: false }
  finishCallback = onFinish
  beginPlayback(style, token)
}
function applyWindowInit(payload: StartupInitProgress): void {
  if (!externalWindow || payload.progress < (remoteInit.value?.progress ?? 0)) return
  remoteInit.value = payload
  initDone.value = payload.done
  maybeBeginExit(runToken)
}
function startColdBoot(
  tasks: readonly StartupBootstrapTaskDef[],
  onEnterWorkbench?: () => void
): Promise<void> {
  const shouldShowAnimation = settings.enabled && markStartupAnimationAttempted()
  if (!shouldShowAnimation) {
    return (async () => {
      await Promise.allSettled(
        tasks.map(async (task) => {
          try {
            await task.run()
          } catch (error) {
            console.warn(`[startup] 初始化任务 ${task.id} 失败:`, error)
          }
        })
      )
      if (!settings.enabled) {
        startupSoundStore.tryAutoPlay()
      }
      onEnterWorkbench?.()
    })()
  }

  const token = beginOverlay(settings.style, false)
  finishCallback = onEnterWorkbench ?? null
  beginPlayback(settings.style, token)
  return runTasksInParallel(tasks, token)
}
function preview(style: StartupAnimationStyle = settings.style): void {
  const token = beginOverlay(style, true)
  finishCallback = null

  initTasks.value = PREVIEW_DEMO_TASK_IDS.map((id) => ({ id, status: 'pending' }))
  PREVIEW_DEMO_TASK_IDS.forEach((id, index) => {
    const startAt = index * 900 + 250
    scheduleTimer(() => {
      if (token !== runToken) return
      initTasks.value[index] = { id, status: 'running' }
    }, startAt)
    scheduleTimer(() => {
      if (token !== runToken) return
      initTasks.value[index] = { id, status: 'done' }
      if (index === PREVIEW_DEMO_TASK_IDS.length - 1) {
        initDone.value = true
        maybeBeginExit(token)
      }
    }, startAt + 750)
  })

  beginPlayback(style, token)
}
async function previewCompleteSound(
  style: StartupAnimationStyle = settings.style
): Promise<void> {
  startupSoundStore.stop()
  completeHandle?.stop()
  completeHandle = null
  const handle = await playStartupCompleteSound(style)
  completeHandle = handle
  await handle.done.then(() => {
    if (completeHandle === handle) completeHandle = null
  })
}
function requestSkip(): void {
  if (!visible.value || phase.value === 'exiting' || phase.value === 'idle') return
  skipRequested.value = true
  if (isPreview.value) {
    initDone.value = true
  }
  maybeBeginExit(runToken)
}
function toggleMute(): void {
  muted.value = !muted.value
  bgmHandle?.setMuted(muted.value)
}
function dispose(): void {
  runToken += 1
  clearTimers()
  stopAudio(0)
  visible.value = false
  phase.value = 'idle'
  isPreview.value = false
  finishCallback = null
}
function resetForTests(): void {
  dispose()
  settings.enabled = DEFAULT_STARTUP_ANIMATION_SETTINGS.enabled
  settings.style = DEFAULT_STARTUP_ANIMATION_SETTINGS.style
  muted.value = false
  skipRequested.value = false
  animationDone.value = false
  initDone.value = false
  initTasks.value = []
  resetStartupAnimationAttempted()
}

export const startupAnimationStore = {
  settings,
  visible,
  isPreview,
  activeStyle,
  phase,
  muted,
  skipRequested,
  initDone,
  initTasks,
  initProgress,
  currentTaskId,
  configure,
  startColdBoot,
  startBackgroundBoot,
  startWindowBoot,
  applyWindowInit,
  preview,
  previewCompleteSound,
  requestSkip,
  toggleMute,
  dispose,
  resetForTests
}
