<!--
  编解码器输入栏：文本/Hex 模式、导入、复制、清空
-->
<template>
  <div class="input-panel">
    <div class="panel-header">
      <span class="panel-title">输入</span>
      <span class="panel-stats">{{ statsText }}</span>
      <div class="panel-actions">
        <div class="mode-switch" role="group" aria-label="输入模式">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: decoderStore.inputMode.value === 'text' }"
            @click="decoderStore.inputMode.value = 'text'"
          >Text</button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: decoderStore.inputMode.value === 'hex' }"
            @click="decoderStore.inputMode.value = 'hex'"
          >Hex</button>
        </div>
        <button type="button" class="icon-btn" title="从文件导入" aria-label="从文件导入" @click="fileInput?.click()">
          <RiUploadLine size="14" />
        </button>
        <button type="button" class="icon-btn" title="复制输入" aria-label="复制输入" @click="copyInput">
          <RiFileCopyLine size="14" />
        </button>
        <button type="button" class="icon-btn" title="清空" aria-label="清空" @click="decoderStore.clearInput()">
          <RiCloseLine size="14" />
        </button>
      </div>
    </div>

    <div class="editor-wrap">
      <MonacoEditor
        :value="decoderStore.input.value"
        language="plaintext"
        height="100%"
        @change="onInputChange"
      />
    </div>

    <div v-if="parseError" class="parse-error" role="alert">
      <RiErrorWarningLine size="14" />
      <span>{{ parseError }}</span>
    </div>

    <input
      ref="fileInput"
      type="file"
      class="hidden"
      @change="onFilePicked"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiUploadLine, RiFileCopyLine, RiCloseLine, RiErrorWarningLine } from '@remixicon/vue'
import MonacoEditor from '@/components/common/MonacoEditor.vue'
import { decoderStore } from '@/stores/decoder'
import { bytesToHex } from '@/utils/codec'
import { useToast } from '@/composables/useToast'

const { success: toastSuccess, error: toastError } = useToast()

const fileInput = ref<HTMLInputElement | null>(null)

const statsText = computed(() => {
  const stats = decoderStore.inputStats.value
  return `${stats.chars} 字符 · ${stats.bytes} 字节`
})

const parseError = computed(() => {
  const parsed = decoderStore.parsedInput.value
  return parsed.ok ? '' : parsed.error
})

function onInputChange(value: string): void {
  decoderStore.input.value = value
}

async function copyInput(): Promise<void> {
  if (!decoderStore.input.value) return
  try {
    await navigator.clipboard.writeText(decoderStore.input.value)
    toastSuccess('已复制输入')
  } catch {
    toastError('复制失败')
  }
}

async function onFilePicked(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  try {
    const buffer = await file.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    if (decoderStore.inputMode.value === 'hex') {
      decoderStore.input.value = bytesToHex(bytes)
    } else {
      decoderStore.input.value = new TextDecoder('utf-8').decode(bytes)
    }
    toastSuccess(`已导入 ${file.name}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toastError(`导入失败：${message}`)
  }
}
</script>

<style scoped>
.input-panel {
  @apply flex flex-col h-full min-h-0;
}

.panel-header {
  @apply flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-white;
}

.panel-title {
  @apply text-xs font-semibold text-gray-700;
}

.panel-stats {
  @apply text-xs text-gray-400 truncate;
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

.editor-wrap {
  @apply flex-1 min-h-0 p-2;
}

.editor-wrap :deep(.monaco-editor-container) {
  height: 100%;
}

.editor-wrap :deep(textarea) {
  height: 100% !important;
}

.parse-error {
  @apply flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-700 bg-red-50 border-t border-red-200;
}
</style>
