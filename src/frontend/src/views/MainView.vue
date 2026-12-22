<template>
  <div class="main-view flex h-screen flex-col">
    <AppTitleBar />
    <div class="min-h-0 flex-1">
      <BorderLayoutMain />
    </div>
    <ProjectOperationOverlay />
    <OnboardingTour />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

import AppTitleBar from '@/components/layout/AppTitleBar.vue'
import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import ProjectOperationOverlay from '@/components/panels/project/ProjectOperationOverlay.vue'
import OnboardingTour from '@/components/onboarding/OnboardingTour.vue'
import GToast from 'dingdong-ui/components/feedback/GToast.vue'
import { shortcutsStore } from '@/stores/shortcuts'
import { projectStore } from '@/stores/project'
import { onboardingStore } from '@/stores/onboarding'
import { startupSoundStore } from '@/stores/startupSound'

onMounted(() => {
  shortcutsStore.installDispatcher()
  void projectStore.init().then(() => {
    startupSoundStore.tryAutoPlay()
    onboardingStore.maybeAutoStart()
  }).catch((error) => {
    console.error('Failed to initialize project state:', error)
  })
})

onUnmounted(() => {
  shortcutsStore.uninstallDispatcher()
})
</script>

<style scoped>
.main-view {
  background-color: rgb(var(--c-page));
}
</style>
