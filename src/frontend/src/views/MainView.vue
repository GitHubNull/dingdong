<template>
  <div class="main-view flex h-screen flex-col">
    <AppTitleBar />
    <div class="min-h-0 flex-1">
      <BorderLayoutMain />
    </div>
    <ProjectOperationOverlay />
    <OnboardingTour />
    <StartupSplashOverlay />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

import AppTitleBar from '@/components/layout/AppTitleBar.vue'
import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import ProjectOperationOverlay from '@/components/panels/project/ProjectOperationOverlay.vue'
import OnboardingTour from '@/components/onboarding/OnboardingTour.vue'
import StartupSplashOverlay from '@/components/startup/StartupSplashOverlay.vue'
import GToast from 'dingdong-ui/components/feedback/GToast.vue'
import { shortcutsStore } from '@/stores/shortcuts'
import { projectStore } from '@/stores/project'
import { proxyStore } from '@/stores/proxy'
import { scopeStore } from '@/stores/scope'
import { pluginsStore } from '@/stores/plugins'
import { onboardingStore } from '@/stores/onboarding'
import { startupAnimationStore } from '@/stores/startupAnimation'
import { isNativeSplashBoot, startNativeBackgroundBoot } from '@/stores/startupNative'

let stopNativeBoot: (() => void) | undefined

onMounted(() => {
  shortcutsStore.installDispatcher()
  const bootTasks = [
    { id: 'shortcuts' as const, run: () => shortcutsStore.init() },
    { id: 'project' as const, run: () => projectStore.init() },
    {
      id: 'proxy' as const,
      run: async () => {
        proxyStore.init()
        await Promise.allSettled([proxyStore.refresh(), proxyStore.loadConfig()])
      }
    },
    { id: 'scope' as const, run: () => scopeStore.load() },
    { id: 'plugins' as const, run: () => pluginsStore.ensureLoaded() }
  ]

  const onEnter = () => onboardingStore.maybeAutoStart()
  if (isNativeSplashBoot) stopNativeBoot = startNativeBackgroundBoot(bootTasks, onEnter)
  else void startupAnimationStore.startColdBoot(bootTasks, onEnter)
})

onUnmounted(() => {
  stopNativeBoot?.()
  shortcutsStore.uninstallDispatcher()
  startupAnimationStore.dispose()
})
</script>

<style scoped>
.main-view {
  background-color: rgb(var(--c-page));
}
</style>
