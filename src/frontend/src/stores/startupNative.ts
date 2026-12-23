import { watch } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { StartupCompletion } from '@/services/api/startupTypes'
import type { StartupBootstrapTaskDef } from './startupAnimation'
import { startupAnimationStore } from './startupAnimation'

export const isNativeSplashBoot = '__TAURI_INTERNALS__' in window
  && new URLSearchParams(window.location.search).get('nativeSplash') === '1'

export function startNativeBackgroundBoot(
  tasks: readonly StartupBootstrapTaskDef[],
  onEnter: () => void
): () => void {
  let disposed = false
  let finished = false
  let entered = false
  let chimed = false
  let unlisten: (() => void) | undefined
  const enterIfReady = () => {
    if (!disposed && !entered && finished && startupAnimationStore.initDone.value) {
      entered = true
      onEnter()
    }
  }
  const handleCompletion = (payload: StartupCompletion) => {
    if (disposed) return
    finished = true
    if (!chimed) {
      chimed = true
      if (!payload.muted) void startupAnimationStore.previewCompleteSound(payload.style)
        .catch((error) => console.warn('Failed to play startup completion sound', error))
    }
    enterIfReady()
  }
  const stopWatch = watch(
    [startupAnimationStore.initProgress, startupAnimationStore.currentTaskId, startupAnimationStore.initDone],
    ([progress, currentTaskId, done]) => {
      void ipcApiService.notifyStartupInitState({ progress, currentTaskId, done })
        .catch((error) => console.warn('Failed to publish startup progress', error))
      enterIfReady()
    },
    { immediate: true }
  )
  const listening = ipcApiService.listenStartupFinished(handleCompletion).then((off) => {
    if (disposed) off()
    else unlisten = off
  })
  void Promise.all([listening, startupAnimationStore.startBackgroundBoot(tasks)])
    .then(async () => {
      const state = await ipcApiService.getStartupInitState()
      if (disposed) return
      if (state.completion) handleCompletion(state.completion)
      else if (state.finished) { finished = true; enterIfReady() }
    })
    .catch((error) => console.error('Native startup coordination failed', error))
  return () => { disposed = true; stopWatch(); unlisten?.() }
}
