<!--
  编解码器模块：左输入 ｜ 中转换链 ｜ 右输出，底部历史记录条
-->
<template>
  <div class="decoder-module">
    <div class="decoder-header">
      <span class="decoder-title">
        <RiBracesLine size="16" />
        {{ t('decoder.module.title') }}
      </span>
      <div class="decoder-header-actions">
        <button
          type="button"
          class="header-btn"
          :class="{ active: showHistory }"
          :title="showHistory ? t('decoder.module.historyHide') : t('decoder.module.historyShow')"
          @click="showHistory = !showHistory"
        >
          <RiHistoryLine size="14" />
          <span>{{ t('decoder.module.history') }}</span>
        </button>
      </div>
    </div>

    <div class="decoder-body">
      <DecoderInputPanel class="decoder-col" />
      <PipelinePanel class="decoder-col decoder-col-center" />
      <DecoderOutputPanel class="decoder-col" />
    </div>

    <DecoderHistory v-if="showHistory" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { RiBracesLine, RiHistoryLine } from '@remixicon/vue'
import DecoderInputPanel from './decoder/DecoderInputPanel.vue'
import PipelinePanel from './decoder/PipelinePanel.vue'

const { t } = useI18n()
import DecoderOutputPanel from './decoder/DecoderOutputPanel.vue'
import DecoderHistory from './decoder/DecoderHistory.vue'

const showHistory = ref(false)
</script>

<style scoped>
.decoder-module {
  @apply flex h-full flex-col bg-gray-50;
}

.decoder-header {
  @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 bg-white;
}

.decoder-title {
  @apply flex items-center gap-1.5 text-sm font-semibold text-gray-800;
}

.decoder-header-actions {
  @apply flex items-center gap-2;
}

.header-btn {
  @apply flex items-center gap-1 px-2 py-1 text-xs text-gray-600 border border-gray-200 rounded
         hover:text-gray-900 hover:bg-gray-50 transition-colors;
}

.header-btn.active {
  @apply text-blue-600 bg-blue-50 border-blue-200;
}

.decoder-body {
  @apply grid flex-1 min-h-0 gap-2 p-2;
  grid-template-columns: 2fr 300px 2fr;
}

.decoder-col {
  @apply flex flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}

.decoder-col-center {
  @apply bg-gray-50;
}
</style>
