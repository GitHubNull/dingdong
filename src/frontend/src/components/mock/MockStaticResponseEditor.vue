<template>
  <div class="mock-static-editor">
    <div class="static-toolbar">
      <span class="status-chip">HTTP {{ response.status }}</span>
      <label class="delay-field">
        <span class="delay-label">{{ t('mock.static.delay') }}</span>
        <GNumberInput
          :model-value="response.delayMs"
          size="small"
          :min="0"
          :max="MAX_DELAY"
          :step="100"
          @update:model-value="updateDelay"
        />
      </label>
      <span class="toolbar-hint">{{ t('mock.static.hint') }}</span>
    </div>

    <div class="editor-body">
      <HttpMessageSection
        :message="message"
        type="response"
        v-model:display-mode="displayMode"
        :font-settings="fontSettings"
        @update-bytes="onBytesEdited"
        @copy="handleCopy"
        @download="handleDownload"
        @open-font-settings="showFontSettings = true"
      />
    </div>

    <div class="editor-footer">
      <p v-if="parseError" class="parse-error">{{ t('mock.static.parseError') }}</p>
      <p class="limits">{{ t('mock.static.limits') }}</p>
    </div>

    <FontSettingsDialog
      v-if="showFontSettings"
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="fontSettings = { ...$event }"
      @close="showFontSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FontSettingsDialog from '@/components/common/FontSettingsDialog.vue'
import HttpMessageSection from '@/components/repeater/HttpMessageSection.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import type { MockRule } from '@/services/api'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { snapshotCodeFont } from '@/stores/codeFont'
import {
  applyStaticResponseBytes,
  staticResponseMessage
} from '@/components/mock/composables/staticResponseMessage'

const MAX_DELAY = 60_000

const props = defineProps<{ rule: MockRule }>()
const emit = defineEmits<{ 'update:rule': [rule: MockRule] }>()

const { t } = useI18n()
const { copyText, downloadText } = useMessageTransfer()

const displayMode = ref<'raw' | 'pretty' | 'hex' | 'render'>('raw')
const fontSettings = ref(snapshotCodeFont())
const showFontSettings = ref(false)
const parseError = ref(false)

const response = computed(() => {
  const resp = props.rule.response
  return resp.type === 'static'
    ? resp
    : { type: 'static' as const, status: 200, headers: {}, bodyBase64: '', delayMs: 0 }
})
const message = computed(() => staticResponseMessage(props.rule))

function updateDelay(value: number | string | undefined): void {
  const delayMs = Math.min(MAX_DELAY, Math.max(0, Number(value) || 0))
  emit('update:rule', { ...props.rule, response: { ...response.value, delayMs } })
}

function onBytesEdited(bytes: Uint8Array): void {
  const next = applyStaticResponseBytes(props.rule, bytes)
  parseError.value = next === null
  if (next) emit('update:rule', next)
}

function handleCopy(content: string): void {
  void copyText(content)
}

function handleDownload(content: string, filename: string): void {
  void downloadText({
    content,
    filename,
    filters: [{ name: t('mock.responseTypes.static'), extensions: ['txt'] }]
  })
}
</script>

<style scoped>
.mock-static-editor {
  @apply flex h-full min-h-0 flex-col;
}

.static-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-2 py-1;
}

.status-chip {
  @apply shrink-0 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-emerald-700;
}

.delay-field {
  @apply flex shrink-0 items-center gap-1;
}

.delay-label {
  @apply text-xs text-gray-600;
}

.delay-field :deep(.g-number-input) {
  @apply w-24;
}

.toolbar-hint {
  @apply min-w-0 flex-1 truncate text-xs text-gray-400;
}

.editor-body {
  @apply min-h-0 flex-1;
}

.editor-footer {
  @apply shrink-0 px-2 pb-1;
}

.parse-error {
  @apply rounded bg-red-50 px-2 py-1 text-xs text-red-600;
}

.limits {
  @apply px-0.5 pt-1 text-[10px] text-gray-400;
}
</style>
