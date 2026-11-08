<template>
  <div class="pool-detail">
    <template v-if="preset">
      <div class="detail-grid">
        <span class="label">{{ t('intruder.poolDetail.name') }}</span>
        <span class="value">{{ preset.name }}</span>
        <span class="label">{{ t('intruder.poolDetail.concurrency') }}</span>
        <span class="value">{{ preset.concurrency }}</span>
        <span class="label">{{ t('intruder.poolDetail.delay') }}</span>
        <span class="value">{{ preset.delayMs }}ms（{{ delayModeLabel(preset.delayMode) }}）</span>
        <template v-if="preset.delayMode === 'increment'">
          <span class="label">{{ t('intruder.poolDetail.ramp') }}</span>
          <span class="value">{{ preset.incrementStepMs ?? 100 }}ms</span>
        </template>
        <span class="label">{{ t('intruder.poolDetail.autoThrottle') }}</span>
        <span class="value" :class="{ on: preset.autoThrottle }">
          {{ preset.autoThrottle ? t('intruder.poolDetail.on') : t('intruder.poolDetail.off') }}
        </span>
        <template v-if="preset.autoThrottle">
          <span class="label">{{ t('intruder.poolDetail.statuses') }}</span>
          <span class="value chips">
            <span v-for="status in preset.throttleStatuses ?? []" :key="status" class="chip">{{ status }}</span>
            <span v-if="!preset.throttleStatuses?.length" class="muted">{{ t('intruder.poolDetail.notConfigured') }}</span>
          </span>
        </template>
      </div>
      <p class="detail-hint">{{ t('intruder.poolDetail.dblclickHint') }}</p>
    </template>
    <div v-else class="detail-empty">{{ t('intruder.poolDetail.empty') }}</div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import type { PoolPreset } from './intruderPoolStorage'
import { delayModeLabel } from './poolPresetFormat'

defineProps<{ preset: PoolPreset | null }>()
</script>

<style scoped>
.pool-detail {
  @apply border border-gray-200 rounded bg-gray-50/60 px-2 py-1.5;
}

.detail-grid {
  @apply grid items-center gap-x-3 gap-y-0.5;
  grid-template-columns: 64px minmax(0, 1fr) 64px minmax(0, 1fr);
}

.label {
  @apply text-[11px] text-gray-400;
}

.value {
  @apply text-xs text-gray-700 truncate;
}

.value.on {
  @apply text-amber-600;
}

.chips {
  @apply flex flex-wrap items-center gap-1;
}

.chip {
  @apply inline-flex px-1 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] leading-none;
}

.muted {
  @apply text-gray-400;
}

.detail-hint {
  @apply mt-1 text-[11px] text-gray-400;
}

.detail-empty {
  @apply py-1 text-center text-xs text-gray-400;
}
</style>
