<!--
  编解码器历史记录条：横向滚动列表，点击恢复输入与转换链
-->
<template>
  <div class="decoder-history">
    <div class="history-header">
      <span class="history-title">
        <DdHistory size="13" />
        {{ t('decoder.history.title', { count: decoderStore.history.value.length }) }}
      </span>
      <button
        type="button"
        class="clear-btn"
        :disabled="decoderStore.history.value.length === 0"
        @click="decoderStore.history.value = []"
      >
        <DdDelete size="12" />
        {{ t('decoder.history.clear') }}
      </button>
    </div>

    <GEmpty
      v-if="decoderStore.history.value.length === 0"
      size="small"
      :description="t('decoder.history.empty')"
    />

    <div v-else class="history-list">
      <button
        v-for="(item, index) in decoderStore.history.value"
        :key="`${item.ts}-${index}`"
        type="button"
        class="history-item"
        :title="item.input"
        @click="decoderStore.loadHistory(item)"
      >
        <span class="item-preview">{{ previewOf(item) }}</span>
        <span class="item-meta">
          {{ item.inputMode === 'hex' ? 'Hex' : 'Text' }}
          <template v-if="item.steps.length">{{ t('decoder.history.stepsSuffix', { count: item.steps.length }) }}</template>
          · {{ timeOf(item.ts) }}
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatTimeOnly } from '@/stores/datetimeFormat'
import { DdDelete, DdHistory } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { decoderStore, type DecoderHistoryItem } from '@/stores/decoder'
import { getStep, stepLabel } from '@/utils/codec'

const { t } = useI18n()

function previewOf(item: DecoderHistoryItem): string {
  const flat = item.input.replace(/\r?\n/g, '⏎')
  const input = flat.length > 40 ? flat.slice(0, 40) + '…' : flat
  if (item.steps.length === 0) return input || t('decoder.history.emptyInput')
  const labels = item.steps.map(id => {
    const step = getStep(id)
    return step ? stepLabel(step) : id
  }).join(' → ')
  return t('decoder.history.summary', { input: input || t('decoder.history.emptyInput'), labels })
}

function timeOf(ts: number): string {
  return formatTimeOnly(ts)
}
</script>

<style scoped>
.decoder-history {
  @apply border-t border-gray-200 bg-white;
}

.history-header {
  @apply flex items-center justify-between px-3 py-1.5;
}

.history-title {
  @apply flex items-center gap-1 text-xs font-semibold text-gray-600;
}

.clear-btn {
  @apply flex items-center gap-1 px-2 py-0.5 text-xs text-gray-500 border border-gray-200 rounded
         hover:text-red-600 hover:border-red-200 transition-colors
         disabled:opacity-40 disabled:cursor-not-allowed;
}

.history-list {
  @apply flex gap-2 px-3 pb-2 overflow-x-auto;
}

.history-item {
  @apply flex flex-col items-start gap-0.5 max-w-64 px-2 py-1.5 text-left
         border border-gray-200 rounded-lg bg-gray-50
         hover:border-blue-300 hover:bg-blue-50/50 transition-colors;
}

.item-preview {
  @apply text-xs font-mono text-gray-700 truncate max-w-full;
}

.item-meta {
  @apply text-[10px] text-gray-400;
}
</style>
