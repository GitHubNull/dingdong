<template>
  <GTooltip placement="bottom">
    <div class="stats-numbers" role="group" :aria-label="t('layout.status.stats.httpAria')">
      <span class="stat-number stat-number--total">{{ stats.totalRequests }}</span>
      <span class="stat-number stat-number--success">{{ stats.successfulResponses }}</span>
      <span
        class="stat-number stat-number--error"
        :class="{ 'stat-number--zero': stats.errorResponses === 0 }"
      >{{ stats.errorResponses }}</span>
    </div>

    <template #content>
      <div class="stats-tooltip">
        <div>{{ t('layout.status.stats.total', { count: stats.totalRequests }) }}</div>
        <div>{{ t('layout.status.stats.success', { count: stats.successfulResponses }) }}</div>
        <div>{{ t('layout.status.stats.failed', { count: stats.errorResponses }) }}</div>
        <div>{{ t('layout.status.stats.avgTime', { ms: averageResponseTime }) }}</div>
        <div>{{ t('layout.status.stats.rate', { rate: stats.requestRate }) }}</div>
        <div class="stats-tooltip__time">{{ t('layout.status.stats.updated', { time: lastUpdateText }) }}</div>
      </div>
    </template>
  </GTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatTimeOnly } from '@/stores/datetimeFormat'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import GTooltip from 'dingdong-ui/components/feedback/GTooltip.vue'
import { computeRequestStats, type RequestStats } from '@/stores/requestStats'
import { requestsStore } from '@/stores/requests'

const { t } = useI18n()

const stats = ref<RequestStats>(computeRequestStats([]))
const lastUpdate = ref(new Date())

const averageResponseTime = computed(() => Math.round(stats.value.averageResponseTime))
const lastUpdateText = computed(() => formatTimeOnly(lastUpdate.value))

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
  @apply font-mono text-sm font-medium leading-none tabular-nums;
  /* 固定最小列宽，防止每 2s 刷新时位数变化推动居中状态栏横向位移 */
  min-width: 3ch;
  text-align: center;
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
