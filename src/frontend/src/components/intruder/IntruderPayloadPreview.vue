<template>
  <div class="preview-panel">
    <div class="preview-head">
      <span class="preview-title">{{ t('intruder.preview.title') }}</span>
      <span class="preview-meta">
        {{ t('intruder.preview.showing', { total: preview.total.toLocaleString(), shown: preview.items.length }) }}
      </span>
    </div>

    <div class="preview-body">
      <div v-for="row in rows" :key="row.index" class="preview-row">
        <span class="idx">{{ row.index + 1 }}</span>
        <div class="values">
          <span class="final" :title="row.final">{{ row.final === '' ? t('intruder.preview.emptyValue') : row.final }}</span>
          <span v-if="row.final !== row.raw" class="raw" :title="row.raw">
            {{ t('intruder.preview.rawPrefix') }}{{ row.raw === '' ? t('intruder.preview.emptyValue') : row.raw }}
          </span>
        </div>
      </div>
      <div v-if="!rows.length" class="preview-empty">{{ t('intruder.preview.empty') }}</div>
    </div>

    <div v-if="preview.truncated" class="preview-note">
      {{ t('intruder.preview.limited', { shown: preview.items.length, total: preview.total.toLocaleString() }) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed } from 'vue'

import type { PayloadSetConfig } from '@/services/api'

import { applyProcessing, applyUrlEncoding, previewSet } from './payloadGenerators'

const props = defineProps<{ set: PayloadSetConfig }>()

const preview = computed(() => previewSet(props.set))

const rows = computed(() =>
  preview.value.items.map((raw, index) => ({
    index,
    raw,
    final: applyUrlEncoding(applyProcessing(raw, props.set.processing), props.set.urlEncodeChars)
  }))
)
</script>

<style scoped>
.preview-panel {
  @apply border border-gray-200 rounded overflow-hidden bg-white;
}

.preview-head {
  @apply flex items-center justify-between h-6 px-2 bg-gray-50 border-b border-gray-200 text-[11px] text-gray-500;
}

.preview-title {
  @apply font-medium text-gray-600;
}

.preview-meta {
  @apply text-gray-400;
}

.preview-body {
  @apply overflow-auto px-2 py-1;
  max-height: 180px;
}

.preview-row {
  @apply flex items-start gap-2 py-0.5 text-xs border-b border-gray-50 last:border-b-0;
}

.idx {
  @apply w-8 shrink-0 text-right text-gray-400 font-mono;
}

.values {
  @apply flex flex-col min-w-0;
}

.final {
  @apply font-mono text-gray-700 break-all;
}

.raw {
  @apply text-[11px] text-gray-400 break-all;
}

.preview-empty {
  @apply py-3 text-center text-xs text-gray-400;
}

.preview-note {
  @apply px-2 py-1 text-[11px] text-amber-700 bg-amber-50 border-t border-amber-200;
}
</style>
