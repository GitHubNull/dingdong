<template>
  <GTooltip placement="bottom">
    <div class="stats-numbers" role="group" aria-label="HTTP 统计">
      <span class="stat-number stat-number--total">{{ stats.totalRequests }}</span>
      <span class="stat-number stat-number--success">{{ stats.successfulResponses }}</span>
      <span
        class="stat-number stat-number--error"
        :class="{ 'stat-number--zero': stats.errorResponses === 0 }"
      >{{ stats.errorResponses }}</span>
    </div>

    <template #content>
      <div class="stats-tooltip">
        <div>请求总数：{{ stats.totalRequests }}</div>
        <div>成功响应：{{ stats.successfulResponses }}</div>
        <div>失败响应：{{ stats.errorResponses }}</div>
        <div>平均耗时：{{ averageResponseTime }} ms</div>
        <div>请求速率：{{ stats.requestRate }} 次/分</div>
        <div class="stats-tooltip__time">更新于 {{ lastUpdateText }}</div>
      </div>
    </template>
  </GTooltip>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { computeRequestStats, type RequestStats } from '@/stores/requestStats'
import { requestsStore } from '@/stores/requests'

const stats = ref<RequestStats>(computeRequestStats([]))
const lastUpdate = ref(new Date())

const averageResponseTime = computed(() => Math.round(stats.value.averageResponseTime))
const lastUpdateText = computed(() => lastUpdate.value.toLocaleTimeString('zh-CN', { hour12: false }))

let updateTimer: ReturnType<typeof setInterval> | null = null

function refreshStats() {
  stats.value = computeRequestStats(requestsStore.requests.value)
  lastUpdate.value = new Date()
}

onMounted(() => {
  refreshStats()
  updateTimer = setInterval(refreshStats, 2000)
})

onUnmounted(() => {
  if (updateTimer !== null) {
    clearInterval(updateTimer)
  }
})
</script>

<style scoped>
.stats-numbers {
  @apply flex items-center gap-2.5 rounded bg-gray-50 px-2 py-1 select-none;
}

.stat-number {
  @apply font-mono text-sm font-medium leading-none;
}

.stat-number--total {
  @apply text-blue-600;
}

.stat-number--success {
  @apply text-green-600;
}

.stat-number--error {
  @apply text-red-500;
}

.stat-number--zero {
  @apply text-gray-400;
}

.stats-tooltip {
  @apply flex flex-col gap-0.5 text-xs leading-5 text-gray-200;
}

.stats-tooltip__time {
  @apply mt-1 text-gray-400;
}
</style>
