<template>
  <div class="pool-detail">
    <template v-if="preset">
      <div class="detail-grid">
        <span class="label">名称</span>
        <span class="value">{{ preset.name }}</span>
        <span class="label">并发线程</span>
        <span class="value">{{ preset.concurrency }}</span>
        <span class="label">延迟</span>
        <span class="value">{{ preset.delayMs }}ms（{{ delayModeLabel(preset.delayMode) }}）</span>
        <template v-if="preset.delayMode === 'increment'">
          <span class="label">递增步长</span>
          <span class="value">{{ preset.incrementStepMs ?? 100 }}ms</span>
        </template>
        <span class="label">自动节流</span>
        <span class="value" :class="{ on: preset.autoThrottle }">
          {{ preset.autoThrottle ? '开' : '关' }}
        </span>
        <template v-if="preset.autoThrottle">
          <span class="label">状态码</span>
          <span class="value chips">
            <span v-for="status in preset.throttleStatuses ?? []" :key="status" class="chip">{{ status }}</span>
            <span v-if="!preset.throttleStatuses?.length" class="muted">（未配置）</span>
          </span>
        </template>
      </div>
      <p class="detail-hint">双击行可编辑；启用开关决定下一次攻击使用的池。</p>
    </template>
    <div v-else class="detail-empty">选择一条预设查看配置</div>
  </div>
</template>

<script setup lang="ts">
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
