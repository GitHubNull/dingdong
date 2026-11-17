<template>
  <div class="hammer-stats-bar">
    <span class="stat">
      <span class="label">{{ t('hammer.stats.total') }}</span>
      <span class="value">{{ hammerStore.total.value }}</span>
    </span>
    <span class="stat">
      <span class="label">{{ t('hammer.stats.successRate') }}</span>
      <span class="value" :class="{ 'text-emerald-600': rate >= 80, 'text-red-600': rate < 50 }">
        {{ rate }}%
      </span>
    </span>
    <span class="stat">
      <span class="label">{{ t('hammer.stats.avg') }}</span>
      <span class="value">{{ hammerStore.avgMs.value }}ms</span>
    </span>
    <span class="stat">
      <span class="label">{{ t('hammer.stats.max') }}</span>
      <span class="value">{{ hammerStore.maxMs.value }}ms</span>
    </span>
    <span class="stat">
      <span class="label">{{ t('hammer.stats.min') }}</span>
      <span class="value">{{ hammerStore.minMs.value }}ms</span>
    </span>
    <span class="stat">
      <span class="label">{{ t('hammer.stats.rps') }}</span>
      <span class="value">{{ rps }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { hammerStore } from '@/stores/hammer'

const { t } = useI18n()

const rate = computed(() => hammerStore.successRate.value)
const rps = computed(() => {
  const stats = hammerStore.finishedStats.value
  return stats ? String(stats.rps) : '—'
})
</script>

<style scoped>
.hammer-stats-bar {
  @apply flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.stat {
  @apply flex items-baseline gap-1;
}

.label {
  @apply text-[10px] text-gray-400;
}

.value {
  @apply font-mono text-xs font-semibold text-gray-700;
}
</style>
