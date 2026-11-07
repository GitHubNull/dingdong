<!--
  编解码器输出栏：文本/Hex 视图、复制、导出、JWT 专属视图
-->
<template>
  <div class="output-panel">
    <div class="panel-header">
      <span class="panel-title">输出</span>
      <span class="panel-stats">{{ statsText }}</span>
      <div class="panel-actions">
        <div class="mode-switch" role="group" aria-label="输出视图">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'text' }"
            @click="viewMode = 'text'"
          >文本</button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'hex' }"
            @click="viewMode = 'hex'"
          >Hex</button>
        </div>
        <button type="button" class="icon-btn" title="复制输出" aria-label="复制输出" @click="copyOutput">
          <RiFileCopyLine size="14" />
        </button>
        <button type="button" class="icon-btn" title="导出为文件" aria-label="导出为文件" @click="exportOutput">
          <RiDownloadLine size="14" />
        </button>
      </div>
    </div>

    <div class="output-body">
      <div v-if="inputError" class="error-box" role="alert">
        <RiErrorWarningLine size="16" />
        <div>
          <p class="error-title">输入解析失败</p>
          <p class="error-detail">{{ inputError }}</p>
        </div>
      </div>

      <template v-else-if="finalOk">
        <JwtView v-if="jwtToken" :token="jwtToken" />
        <div v-else-if="viewMode === 'hex'" class="output-view">
          <pre class="output-pre">{{ hexdumpText }}</pre>
          <div v-if="hexdumpTruncated" class="truncated-note">
            输出超过 64KB，已截断显示；复制/导出为完整内容
          </div>
        </div>
        <pre v-else class="output-view output-pre">{{ displayText }}</pre>
      </template>

      <div v-else-if="finalError" class="error-box" role="alert">
        <RiErrorWarningLine size="16" />
        <div>
          <p class="error-title">转换失败</p>
          <p class="error-detail">{{ finalError }}</p>
        </div>
      </div>

      <div v-else class="output-empty">
        <RiInboxLine size="28" />
        <p>暂无可显示输出</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RiFileCopyLine, RiDownloadLine, RiErrorWarningLine, RiInboxLine } from '@remixicon/vue'
import JwtView from './JwtView.vue'
import { decoderStore } from '@/stores/decoder'
import { dataToText, dataByteLength, hexdump } from '@/utils/codec'
import { useToast } from '@/composables/useToast'

const { success: toastSuccess, error: toastError } = useToast()

const viewMode = ref<'text' | 'hex'>('text')

const finalData = computed(() => {
  const final = decoderStore.finalResult.value
  return final && final.ok ? final.data : null
})

const jwtToken = computed(() => decoderStore.jwtToken.value)

const inputError = computed(() => {
  const parsed = decoderStore.parsedInput.value
  return parsed.ok ? '' : parsed.error
})

const finalError = computed(() => {
  const final = decoderStore.finalResult.value
  return final && !final.ok ? final.error : ''
})

const finalOk = computed(() => finalData.value !== null)

const statsText = computed(() => {
  if (!finalData.value) return ''
  const bytes = dataByteLength(finalData.value)
  return `${bytes} 字节`
})

const displayText = computed(() => {
  if (!finalData.value) return ''
  return dataToText(finalData.value)
})

const hexdumpResult = computed(() => {
  if (!finalData.value) return { text: '', truncated: false }
  const bytes = finalData.value.kind === 'bytes'
    ? finalData.value.bytes
    : new TextEncoder().encode(finalData.value.text)
  return hexdump(bytes)
})

const hexdumpText = computed(() => hexdumpResult.value.text)
const hexdumpTruncated = computed(() => hexdumpResult.value.truncated)

// 二进制输出默认切 Hex 视图
watch(finalData, (data) => {
  if (data && data.kind === 'bytes') viewMode.value = 'hex'
})

async function copyOutput(): Promise<void> {
  if (!finalData.value) return
  try {
    await navigator.clipboard.writeText(displayText.value)
    toastSuccess('已复制输出')
  } catch {
    toastError('复制失败')
  }
}

function exportOutput(): void {
  if (!finalData.value) return
  const blob = new Blob([displayText.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `decoder-output-${Date.now()}.txt`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.output-panel {
  @apply flex flex-col h-full min-h-0;
}

.panel-header {
  @apply flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-white;
}

.panel-title {
  @apply text-xs font-semibold text-gray-700;
}

.panel-stats {
  @apply text-xs text-gray-400;
}

.panel-actions {
  @apply flex items-center gap-1 ml-auto;
}

.mode-switch {
  @apply flex items-center border border-gray-200 rounded overflow-hidden;
}

.mode-btn {
  @apply px-2 py-0.5 text-xs text-gray-600 bg-white hover:bg-gray-50 transition-colors;
}

.mode-btn.active {
  @apply text-blue-600 bg-blue-50;
}

.icon-btn {
  @apply flex h-6 w-6 items-center justify-center text-gray-500 border border-transparent rounded
         hover:text-gray-800 hover:bg-gray-100 transition-colors;
}

.output-body {
  @apply flex-1 min-h-0 overflow-auto p-2;
}

.output-view {
  @apply m-0 h-full;
}

.output-pre {
  @apply m-0 p-2 text-xs font-mono text-gray-800 bg-gray-50 border border-gray-200 rounded
         whitespace-pre-wrap break-all;
}

.truncated-note {
  @apply mt-1 text-xs text-amber-600;
}

.error-box {
  @apply flex items-start gap-2 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg;
}

.error-title {
  @apply m-0 font-semibold;
}

.error-detail {
  @apply m-0 mt-0.5 text-xs break-all;
}

.output-empty {
  @apply flex flex-col items-center justify-center h-full gap-1 text-gray-300 text-xs;
}

.output-empty p {
  @apply m-0;
}
</style>
