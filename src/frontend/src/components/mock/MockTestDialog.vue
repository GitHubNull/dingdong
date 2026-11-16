<template>
  <GModal
    :model-value="modelValue"
    :title="t('mock.test.title')"
    size="xlarge"
    :width="960"
    :height="700"
    compact
    body-class="g-modal__body--flush"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="mock-test-dialog">
      <section class="request-form">
        <div class="form-row">
          <GSelect
            v-model="method"
            :label="t('mock.test.method')"
            :options="methodOptions"
            size="small"
          />
          <GInput
            v-model="url"
            :label="t('mock.test.url')"
            :placeholder="t('mock.test.urlPlaceholder')"
            size="sm"
            class="url-input"
          />
        </div>

        <GTextarea
          v-model="headersText"
          :label="t('mock.test.headers')"
          :placeholder="t('mock.test.headersPlaceholder')"
          :rows="4"
          resize="none"
        />

        <GTextarea
          v-model="bodyText"
          :label="t('mock.test.body')"
          :rows="8"
          resize="none"
          class="body-input"
        />

        <div class="form-actions">
          <GButton variant="primary" size="sm" :loading="running" :disabled="!source.trim()" @click="run">
            <RiPlayLine size="14" />
            {{ running ? t('mock.test.running') : t('mock.test.run') }}
          </GButton>
        </div>
      </section>

      <section class="result-pane">
        <div class="result-header">
          <span class="result-title">{{ t('mock.test.result') }}</span>
          <span v-if="result" class="duration">{{ t('mock.test.duration', { ms: result.durationMs }) }}</span>
        </div>

        <div v-if="resultMessage" class="result-message">
          <HttpMessageSection
            :message="resultMessage"
            type="response"
            v-model:display-mode="displayMode"
            :font-settings="fontSettings"
            readonly
            @open-font-settings="showFontSettings = true"
            @copy="handleCopy"
            @download="handleDownload"
          />
        </div>
        <div v-else class="result-empty">
          <DdIcon name="dd-mock" size="32" class="empty-icon" />
          <p>{{ t('mock.test.noResult') }}</p>
        </div>

        <div v-if="result?.stderr" class="stderr-block">
          <div class="stderr-title">{{ t('mock.test.stderr') }}</div>
          <pre class="stderr-text">{{ result.stderr }}</pre>
        </div>
      </section>
    </div>

    <FontSettingsDialog
      v-if="showFontSettings"
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="fontSettings = { ...$event }"
      @close="showFontSettings = false"
    />
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiPlayLine } from '@remixicon/vue'

import FontSettingsDialog from '@/components/common/FontSettingsDialog.vue'
import HttpMessageSection from '@/components/repeater/HttpMessageSection.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GTextarea from '@/components/ui/basic/GTextarea.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import { DdIcon } from '@/components/ui/icon'
import type { MockScriptTestResult, RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { useToast } from '@/composables/useToast'
import { snapshotCodeFont } from '@/stores/codeFont'
import { bytesToBase64 } from '@/utils/encoding'

const props = defineProps<{
  modelValue: boolean
  source: string
  initialMethod?: string
  initialUrl?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const { t } = useI18n()
const { error: toastError } = useToast()
const { copyText, downloadText } = useMessageTransfer()

const method = ref('GET')
const url = ref('')
const headersText = ref('')
const bodyText = ref('')
const running = ref(false)
const result = ref<MockScriptTestResult | null>(null)
const displayMode = ref<'raw' | 'pretty' | 'hex' | 'render'>('raw')
const fontSettings = ref(snapshotCodeFont())
const showFontSettings = ref(false)

const methodOptions = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((value) => ({
  label: value,
  value
}))

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    method.value = (props.initialMethod || 'GET').toUpperCase() || 'GET'
    url.value = /^https?:\/\//i.test(props.initialUrl ?? '') ? props.initialUrl! : ''
    headersText.value = ''
    bodyText.value = ''
    result.value = null
  }
)

const resultMessage = computed<RequestItem | null>(() => {
  const value = result.value
  if (!value) return null
  const contentType = Object.entries(value.headers).find(
    ([name]) => name.toLowerCase() === 'content-type'
  )?.[1] ?? ''
  return {
    id: 'mock-test',
    dataSequence: 0,
    method: method.value,
    host: 'mock.local',
    targetPort: 80,
    url: url.value,
    path: '/',
    statusCode: value.status,
    dateTime: new Date(0),
    responseLength: 0,
    contentType,
    hasParams: false,
    hasBodyParams: false,
    hasResponse: true,
    isModified: false,
    isTLS: false,
    timestamp: new Date(0),
    duration: value.durationMs,
    headers: {},
    requestBody: '',
    responseHeaders: { ...value.headers },
    responseBody: '',
    responseBodyBase64: value.bodyBase64
  }
})

async function run(): Promise<void> {
  if (!url.value.trim()) {
    toastError(t('mock.test.urlRequired'))
    return
  }
  running.value = true
  result.value = null
  try {
    result.value = await apiService.testMockScript(props.source, {
      method: method.value,
      url: url.value.trim(),
      headers: parseHeaders(headersText.value),
      bodyBase64: bytesToBase64(new TextEncoder().encode(bodyText.value))
    })
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    running.value = false
  }
}

function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    headers[line.slice(0, separator).trim()] = line.slice(separator + 1).trim()
  }
  return headers
}

function handleCopy(content: string): void {
  void copyText(content)
}

function handleDownload(content: string, filename: string): void {
  void downloadText({ content, filename })
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.mock-test-dialog {
  @apply flex h-full min-h-0;
}

.request-form {
  @apply flex w-[360px] shrink-0 flex-col gap-2 overflow-y-auto border-r border-gray-200 bg-gray-50 p-3;
}

.form-row {
  @apply flex items-end gap-2;
}

.form-row :deep(.g-select-wrapper) {
  @apply w-24 shrink-0;
}

.url-input {
  @apply min-w-0 flex-1;
}

.body-input {
  @apply min-h-[120px] flex-1;
}

.form-actions {
  @apply flex justify-end;
}

.result-pane {
  @apply flex min-w-0 flex-1 flex-col;
}

.result-header {
  @apply flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50 px-2 py-1;
}

.result-title {
  @apply text-xs font-semibold text-gray-700;
}

.duration {
  @apply font-mono text-xs text-gray-500;
}

.result-message {
  @apply min-h-0 flex-1;
}

.result-empty {
  @apply flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-xs text-gray-400;
}

.empty-icon {
  @apply text-gray-300;
}

.stderr-block {
  @apply max-h-40 shrink-0 overflow-y-auto border-t border-red-200 bg-red-50 px-2 py-1;
}

.stderr-title {
  @apply text-[10px] font-semibold uppercase text-red-500;
}

.stderr-text {
  @apply whitespace-pre-wrap break-all font-mono text-[11px] leading-4 text-red-700;
}
</style>
