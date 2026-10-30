<template>
  <div class="status-bar">
    <div class="status-center">
      <ProxyListenerControl />

      <!-- HTTP 统计 -->
      <HttpStatsDisplay />
    </div>
    
    <div class="status-right">
      <button
        class="collapse-btn"
        @click="emit('collapse')"
        title="收起状态栏"
        aria-label="收起状态栏"
      >
        <RiArrowUpSLine size="16" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import ProxyListenerControl from '@/components/status/ProxyListenerControl.vue'
import HttpStatsDisplay from '@/components/status/HttpStatsDisplay.vue'
import { RiArrowUpSLine } from '@remixicon/vue'

const emit = defineEmits<{
  collapse: []
}>()
</script>

<style scoped>
.status-bar {
  @apply h-full w-full bg-white border-b border-gray-200 px-4 py-1 flex items-center justify-between text-sm;
}

.status-center,
.status-right {
  @apply flex items-center gap-4;
}

.status-center {
  @apply flex-1 justify-center;
}

.collapse-btn {
  @apply w-6 h-6 flex items-center justify-center rounded text-gray-400
         hover:text-gray-700 hover:bg-gray-100 transition-colors;
}
</style>