<template>
  <div class="result-viewer">
    <div v-if="message.error" class="notice error">{{ message.error }}</div>
    <div v-if="message.requestNote" class="notice info">{{ message.requestNote }}</div>
    <div v-if="message.responseNote" class="notice warn">{{ message.responseNote }}</div>

    <HttpMessageViewer
      :request="message.request"
      :response="message.response"
      :view-mode="viewMode"
      :font-settings="fontSettings"
      show-send-to-repeater
      readonly
      @copy="handleCopy"
      @download="handleDownload"
      @open-font-settings="emit('open-font-settings')"
      @send-to-repeater="emit('send-to-repeater', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { IntruderResultRow, RequestItem } from '@/services/api'
import type { IntruderRun } from '@/stores/intruderRunModel'
import HttpMessageViewer from '@/components/repeater/HttpMessageViewer.vue'

import { buildResultMessage } from './composables/resultMessage'

const props = defineProps<{
  row: IntruderResultRow
  run: IntruderRun
  viewMode: 'tabs' | 'horizontal' | 'vertical'
  fontSettings: { family: string; size: number; lineHeight: number }
}>()

const emit = defineEmits<{
  'open-font-settings': []
  'send-to-repeater': [request: RequestItem]
}>()

const message = computed(() => buildResultMessage(props.row, props.run))

async function handleCopy(data: { type: string; content: string }): Promise<void> {
  try {
    await navigator.clipboard.writeText(data.content)
  } catch {
    // 剪贴板被拒绝时忽略
  }
}

function handleDownload(data: { type: string; content: string; filename: string }): void {
  const blob = new Blob([data.content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = data.filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.result-viewer {
  @apply flex flex-col h-full min-h-0;
}

.notice {
  @apply px-2 py-1 text-xs border-b shrink-0;
}

.notice.error {
  @apply text-red-600 bg-red-50 border-red-200;
}

.notice.info {
  @apply text-gray-500 bg-gray-50 border-gray-200;
}

.notice.warn {
  @apply text-amber-700 bg-amber-50 border-amber-200;
}

.result-viewer :deep(.http-message-viewer) {
  @apply flex-1 min-h-0;
  height: auto;
}
</style>
