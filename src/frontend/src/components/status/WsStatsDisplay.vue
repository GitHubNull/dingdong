<template>
  <div class="ws-stats" :title="tooltip">
    <RiArrowLeftRightLine size="14" class="ws-icon" />
    <span class="ws-total">{{ totalFrames }}</span>
    <span class="ws-direction c2s" title="发送帧">↑{{ c2sFrames }}</span>
    <span class="ws-direction s2c" title="接收帧">↓{{ s2cFrames }}</span>
    <span v-if="openSessions > 0" class="ws-open" :title="`活跃会话 ${openSessions} 个`">
      {{ openSessions }} 会话
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RiArrowLeftRightLine } from '@remixicon/vue'
import { wsStore } from '@/stores/websocket'

const totalFrames = wsStore.totalFrameCount
const c2sFrames = computed(() => wsStore.stats.value.c2sFrames)
const s2cFrames = computed(() => wsStore.stats.value.s2cFrames)
const openSessions = wsStore.openSessionCount

const tooltip = computed(() => {
  const stats = wsStore.stats.value
  return [
    `WebSocket 帧总数: ${stats.totalFrames}`,
    `发送(c2s): ${stats.c2sFrames}`,
    `接收(s2c): ${stats.s2cFrames}`,
    `会话: ${stats.openSessions} 活跃 / ${stats.totalSessions} 总计`
  ].join('\n')
})
</script>

<style scoped>
.ws-stats {
  @apply inline-flex items-center gap-1.5 px-2 py-0.5 text-xs text-gray-600 select-none;
}

.ws-icon {
  @apply text-gray-400;
}

.ws-total {
  @apply font-semibold text-gray-800 tabular-nums;
}

.ws-direction {
  @apply tabular-nums;
}

.ws-direction.c2s {
  @apply text-blue-600;
}

.ws-direction.s2c {
  @apply text-green-600;
}

.ws-open {
  @apply px-1 rounded bg-emerald-50 text-emerald-700;
}
</style>
