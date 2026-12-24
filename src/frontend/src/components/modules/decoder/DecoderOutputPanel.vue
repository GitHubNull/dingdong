<!--
  编解码器输出栏：文本/Hex 视图、复制、导出、JWT 专属视图
-->
<template>
  <div class="output-panel">
    <GPanelHeader :title="t('decoder.output.title')" :stats="statsText">
      <template #actions>
        <div class="mode-switch" role="group" :aria-label="t('decoder.output.viewAria')">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'text' }"
            @click="viewMode = 'text'"
          >{{ t('decoder.output.text') }}</button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'hex' }"
            @click="viewMode = 'hex'"
          >{{ t('decoder.output.hex') }}</button>
        </div>
        <button type="button" class="icon-btn" :title="t('decoder.output.copy')" :aria-label="t('decoder.output.copy')" @click="copyOutput">
          <DdCopy size="14" />
        </button>
        <button type="button" class="icon-btn" :title="t('decoder.output.export')" :aria-label="t('decoder.output.export')" @click="exportOutput">
          <DdDownload size="14" />
        </button>
      </template>
    </GPanelHeader>

    <div class="output-body">
      <div v-if="inputError" class="error-box" role="alert">
        <DdWarning size="16" />
        <div>
          <p class="error-title">{{ t('decoder.output.parseFailTitle') }}</p>
          <p class="error-detail">{{ inputError }}</p>
        </div>
      </div>

      <template v-else-if="finalOk">
        <JwtView v-if="jwtToken" :token="jwtToken" />
        <div v-else-if="viewMode === 'hex'" class="output-view">
          <GHttpHexView
            :content="''"
            :bytes="finalBytes"
            :editable="false"
            :font-settings="codeFontSettings"
          />
        </div>
        <GCodeEditor
          v-else
          :model-value="displayText"
          :language="outputLanguage"
          :font-family="codeFontSettings.family"
          :font-size="codeFontSettings.size"
          :line-height="editorLineHeight"
          :show-toolbar="false"
          :show-minimap="false"
          readonly
          fill
          min-height="0"
          :auto-resize="false"
          class="output-view"
        />
      </template>

      <div v-else-if="finalError" class="error-box" role="alert">
        <DdWarning size="16" />
        <div>
          <p class="error-title">{{ t('decoder.output.convertFailTitle') }}</p>
          <p class="error-detail">{{ finalError }}</p>
        </div>
      </div>

      <div v-else class="output-empty">
        <GEmpty :description="t('decoder.output.empty')" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { DdCopy, DdDownload, DdWarning } from '@/components/ui/icon/ddCompatIcons'
import JwtView from './JwtView.vue'
import GPanelHeader from 'dingdong-ui/components/display/GPanelHeader.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import GHttpHexView from 'dingdong-ui/components/display/GHttpHexView.vue'
import { codeFontSettings } from '@/stores/codeFont'

const { t } = useI18n()
import { decoderStore } from '@/stores/decoder'
import { dataToText, dataByteLength } from '@/utils/codec'
import { useToast } from '@/composables/useToast'
import { useMessageTransfer } from '@/composables/useMessageTransfer'

const { success: toastSuccess, error: toastError } = useToast()
const { copyText, downloadText } = useMessageTransfer()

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
  return t('decoder.output.bytes', { bytes })
})

const displayText = computed(() => {
  if (!finalData.value) return ''
  return dataToText(finalData.value)
})

const finalBytes = computed(() => {
  if (!finalData.value) return new Uint8Array()
  return finalData.value.kind === 'bytes'
    ? finalData.value.bytes
    : new TextEncoder().encode(finalData.value.text)
})

// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)
/** 按内容粗判高亮语言：JSON / XML·HTML / 纯文本。 */
const outputLanguage = computed(() => {
  const text = displayText.value.trim()
  if (text.startsWith('{') || text.startsWith('[')) return 'json'
  if (/^<\?xml|^<[a-zA-Z]/.test(text)) return 'xml'
  return 'text'
})

// 二进制输出默认切 Hex 视图
watch(finalData, (data) => {
  if (data && data.kind === 'bytes') viewMode.value = 'hex'
})

async function copyOutput(): Promise<void> {
  if (!finalData.value) return
  try {
    await copyText(displayText.value)
    toastSuccess(t('decoder.output.copied'))
  } catch {
    toastError(t('decoder.output.copyFail'))
  }
}

async function exportOutput(): Promise<void> {
  if (!finalData.value) return
  await downloadText({
    content: displayText.value,
    filename: 'decoder-output.txt'
  })
}
</script>

<style scoped>
.output-panel {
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

.output-body {
  @apply flex-1 min-h-0 overflow-auto p-2;
}

.output-view {
  @apply m-0 h-full overflow-hidden rounded border border-gray-200;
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
