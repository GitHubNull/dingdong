<!--
  编解码器输入栏：文本/Hex 模式、导入、复制、清空
-->
<template>
  <div class="input-panel">
    <GPanelHeader :title="t('decoder.input.title')" :stats="statsText" truncate-stats>
      <template #actions>
        <div class="mode-switch" role="group" :aria-label="t('decoder.input.modeAria')">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: decoderStore.inputMode.value === 'text' }"
            @click="decoderStore.inputMode.value = 'text'"
          >{{ t('decoder.input.text') }}</button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: decoderStore.inputMode.value === 'hex' }"
            @click="decoderStore.inputMode.value = 'hex'"
          >{{ t('decoder.input.hex') }}</button>
        </div>
        <button type="button" class="icon-btn" :title="t('decoder.input.importFile')" :aria-label="t('decoder.input.importFile')" @click="fileInput?.click()">
          <DdUpload size="14" />
        </button>
        <button type="button" class="icon-btn" :title="t('decoder.input.copy')" :aria-label="t('decoder.input.copy')" @click="copyInput">
          <DdCopy size="14" />
        </button>
        <button type="button" class="icon-btn" :title="t('decoder.input.clear')" :aria-label="t('decoder.input.clear')" @click="decoderStore.clearInput()">
          <DdClose size="14" />
        </button>
      </template>
    </GPanelHeader>

    <div class="editor-wrap">
      <GCodeEditor
        :model-value="decoderStore.input.value"
        language="text"
        :font-family="codeFontSettings.family"
        :font-size="codeFontSettings.size"
        :line-height="editorLineHeight"
        :show-toolbar="false"
        :show-minimap="false"
        fill
        min-height="0"
        :auto-resize="false"
        @update:model-value="onInputChange"
      />
    </div>

    <div v-if="parseError" class="parse-error" role="alert">
      <DdWarning size="14" />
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
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { DdClose, DdCopy, DdUpload, DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import { codeFontSettings } from '@/stores/codeFont'
import GPanelHeader from 'dingdong-ui/components/display/GPanelHeader.vue'

const { t } = useI18n()
import { decoderStore } from '@/stores/decoder'
import { bytesToHex } from '@/utils/codec'
import { useToast } from '@/composables/useToast'
import { useMessageTransfer } from '@/composables/useMessageTransfer'

const { success: toastSuccess, error: toastError } = useToast()
const { copyText } = useMessageTransfer()

const fileInput = ref<HTMLInputElement | null>(null)

const statsText = computed(() => {
  const stats = decoderStore.inputStats.value
  return t('decoder.input.stats', { chars: stats.chars, bytes: stats.bytes })
})

// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)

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
    await copyText(decoderStore.input.value)
    toastSuccess(t('decoder.input.copied'))
  } catch {
    toastError(t('decoder.input.copyFail'))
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
    toastSuccess(t('decoder.input.imported', { name: file.name }))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toastError(t('decoder.input.importFail', { message }))
  }
}
</script>

<style scoped>
.input-panel {
  @apply flex flex-col h-full min-h-0;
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
