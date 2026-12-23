<template>
  <div class="startup-floating-overlay">
    <StartupSplashStage v-if="visible" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import StartupSplashStage from './StartupSplashStage.vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { StartupAnimationStyle } from '@/services/api/settingsTypes'
import { startupAnimationStore } from '@/stores/startupAnimation'

const { visible, activeStyle, muted } = startupAnimationStore
let unlisten: (() => void) | undefined
let disposed = false
onMounted(async () => {
  const requested = new URLSearchParams(window.location.search).get('style')
  const style: StartupAnimationStyle = requested === 'elegant' || requested === 'playful' ? requested : 'modern'
  startupAnimationStore.startWindowBoot(style, () => {
    void ipcApiService.finishStartupSplash({ style: activeStyle.value, muted: muted.value })
      .catch((error) => console.error('Failed to finish splash window', error))
  })
  try {
    const off = await ipcApiService.listenStartupInit(startupAnimationStore.applyWindowInit)
    if (disposed) { off(); return }
    unlisten = off
    const state = await ipcApiService.getStartupInitState()
    if (!disposed) startupAnimationStore.applyWindowInit(state)
  } catch (error) {
    console.error('Failed to synchronize startup progress', error)
  }
})
onUnmounted(() => {
  disposed = true
  unlisten?.()
  startupAnimationStore.dispose()
})
</script>
