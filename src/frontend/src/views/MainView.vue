<template>
  <div class="main-view h-screen">
    <BorderLayoutMain />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import GToast from '@/components/ui/feedback/GToast.vue'
import { shortcutsStore } from '@/stores/shortcuts'

onMounted(() => {
  shortcutsStore.installDispatcher()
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
