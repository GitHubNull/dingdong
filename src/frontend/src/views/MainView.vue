<template>
  <div class="main-view h-screen">
    <BorderLayoutMain />
    <ProjectOperationOverlay />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import ProjectOperationOverlay from '@/components/panels/project/ProjectOperationOverlay.vue'
import GToast from '@/components/ui/feedback/GToast.vue'
import { shortcutsStore } from '@/stores/shortcuts'
import { projectStore } from '@/stores/project'
import { clearIntruderSessionStorage } from '@/utils/intruderStorageCleanup'

onMounted(() => {
  clearIntruderSessionStorage()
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
