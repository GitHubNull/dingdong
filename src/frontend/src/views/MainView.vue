<template>
  <div class="main-view flex h-screen flex-col">
    <AppTitleBar />
    <div class="min-h-0 flex-1">
      <BorderLayoutMain />
    </div>
    <ProjectOperationOverlay />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

import AppTitleBar from '@/components/layout/AppTitleBar.vue'
import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import ProjectOperationOverlay from '@/components/panels/project/ProjectOperationOverlay.vue'
import GToast from '@/components/ui/feedback/GToast.vue'
import { shortcutsStore } from '@/stores/shortcuts'
import { projectStore } from '@/stores/project'

onMounted(() => {
  shortcutsStore.installDispatcher()
  void projectStore.init().catch((error) => {
    console.error('Failed to initialize project state:', error)
  })
})

onUnmounted(() => {
  shortcutsStore.uninstallDispatcher()
})
</script>

<style scoped>
.main-view {
  background-color: #f8f9fa;
}
</style>
