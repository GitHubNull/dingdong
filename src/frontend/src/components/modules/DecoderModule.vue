<!--
  编解码器模块：左输入 ｜ 中转换链 ｜ 右输出，底部历史记录条
  （历史开关在转换链面板底部，无独立页头）
-->
<template>
  <div class="decoder-module">
    <div class="decoder-body">
      <DecoderInputPanel class="decoder-col" />
      <PipelinePanel
        class="decoder-col decoder-col-center"
        :history-active="showHistory"
        @toggle-history="showHistory = !showHistory"
      />
      <DecoderOutputPanel class="decoder-col" />
    </div>

    <DecoderHistory v-if="showHistory" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DecoderInputPanel from './decoder/DecoderInputPanel.vue'
import PipelinePanel from './decoder/PipelinePanel.vue'
import DecoderOutputPanel from './decoder/DecoderOutputPanel.vue'
import DecoderHistory from './decoder/DecoderHistory.vue'

const showHistory = ref(false)
</script>

<style scoped>
.decoder-module {
  @apply flex h-full flex-col bg-gray-50;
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
