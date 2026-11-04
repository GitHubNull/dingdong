<template>
  <div class="positions-bar">
    <div class="attack-type-group">
      <label class="bar-label">攻击类型</label>
      <select
        class="attack-type-select"
        :value="attackType"
        :disabled="running"
        @change="handleTypeChange"
      >
        <option value="sniper">Sniper（逐个位置）</option>
        <option value="batteringRam">Battering ram（同值全位置）</option>
        <option value="pitchfork">Pitchfork（多集同步）</option>
        <option value="clusterBomb">Cluster bomb（笛卡尔积）</option>
      </select>
    </div>

    <div class="marker-actions">
      <button type="button" class="action-btn" :disabled="running" title="自动标记 query/Cookie/表单/JSON 值" @click="emit('auto-mark')">
        <RiMagicLine size="14" class="mr-1" />Auto §
      </button>
      <button type="button" class="action-btn" :disabled="running" title="清除全部位置标记" @click="emit('clear-marks')">
        <RiEraserLine size="14" class="mr-1" />Clear §
      </button>
      <button type="button" class="action-btn" :disabled="running" title="为编辑器中选中文本添加 § 标记" @click="emit('add-mark')">
        <RiAddLine size="14" class="mr-1" />Add §
      </button>
      <span class="position-count">{{ positionCount }} 个位置</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiAddLine, RiEraserLine, RiMagicLine } from '@remixicon/vue'

import type { AttackType } from '@/services/api'

interface Props {
  attackType: AttackType
  positionCount: number
  running: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  'update:attackType': [value: AttackType]
  'auto-mark': []
  'clear-marks': []
  'add-mark': []
}>()

const handleTypeChange = (event: Event) => {
  emit('update:attackType', (event.target as HTMLSelectElement).value as AttackType)
}
</script>

<style scoped>
.positions-bar {
  @apply flex items-center justify-between gap-2 px-2 py-1.5 border-b border-gray-200 bg-gray-50 flex-wrap;
}

.attack-type-group {
  @apply flex items-center gap-2;
}

.bar-label {
  @apply text-xs text-gray-500 whitespace-nowrap;
}

.attack-type-select {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700;
}

.marker-actions {
  @apply flex items-center gap-1.5;
}

.action-btn {
  @apply inline-flex items-center text-xs px-2 py-1 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed;
}

.position-count {
  @apply text-xs text-gray-400 ml-1;
}
</style>
