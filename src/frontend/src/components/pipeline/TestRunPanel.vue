<template>
  <GModal
    :model-value="modelValue"
    size="large"
    :title="t('pipeline.test.title')"
    maximizable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="test-panel">
      <div class="test-form">
        <div class="form-row">
          <div class="form-field">
            <span class="field-label">{{ t('pipeline.test.direction') }}</span>
            <GSelect v-model="direction" :options="directionOptions" />
          </div>
          <div class="form-field">
            <span class="field-label">{{ t('pipeline.test.method') }}</span>
            <GInput v-model="method" />
          </div>
          <div class="form-field">
            <span class="field-label">{{ t('pipeline.test.statusCode') }}</span>
            <GInput v-model="statusCode" :disabled="direction === 'request'" />
          </div>
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.test.url') }}</span>
          <GInput v-model="url" />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.test.headers') }}</span>
          <GTextarea v-model="headersText" :rows="3" />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.test.body') }}</span>
          <GTextarea v-model="bodyText" :rows="5" />
        </div>
        <div class="test-actions">
          <GButton variant="primary" size="sm" :loading="running" :disabled="!graph" @click="run">
            <template #icon><DdFlask size="14" /></template>
            {{ t('pipeline.test.run') }}
          </GButton>
          <span v-if="!graph" class="field-hint">{{ t('pipeline.test.noGraph') }}</span>
        </div>
      </div>

      <div class="test-result">
        <template v-if="result">
          <div class="result-status" :class="{ 'result-status--ok': result.applied }">
            {{ result.applied ? t('pipeline.test.applied') : t('pipeline.test.notApplied') }}
          </div>
          <div class="result-section">
            <div class="result-title">{{ t('pipeline.test.outcomes') }}</div>
            <div
              v-for="outcome in result.outcomes"
              :key="outcome.nodeId"
              class="outcome-row"
              :class="{ 'outcome-row--error': !outcome.ok, 'outcome-row--skipped': outcome.skipped }"
            >
              <span class="outcome-name">{{ outcomeLabel(outcome) }}</span>
              <span class="outcome-meta">
                <template v-if="outcome.skipped">{{ t('pipeline.test.skipped') }}</template>
                <template v-else-if="outcome.error">{{ outcome.error }}</template>
                <template v-else>{{ outcome.durationMs }}ms</template>
              </span>
            </div>
          </div>
          <div v-if="varEntries.length" class="result-section">
            <div class="result-title">{{ t('pipeline.test.vars') }}</div>
            <div v-for="[name, value] in varEntries" :key="name" class="var-row">
              <code>{{ name }}</code>
              <span class="var-value">{{ value }}</span>
            </div>
          </div>
          <div class="result-section">
            <div class="result-title">{{ t('pipeline.test.resultUrl') }}</div>
            <code class="result-code">{{ result.url }}</code>
          </div>
          <div class="result-section">
            <div class="result-title">{{ t('pipeline.test.resultBody') }}</div>
            <GHttpMessageViewer
              :request="result.direction === 'request' ? { content: resultMessage } : null"
              :response="result.direction === 'request' ? null : { content: resultMessage }"
              :panels="result.direction === 'request' ? 'request' : 'response'"
              :editable="false"
              :export-download="false"
              :font-settings="codeFontSettings"
              :header-view-options="headerViewOptions"
              :screenshot-services="screenshotServices"
              screenshot-filename="pipeline-test-message"
              class="result-viewer"
              @export="onViewerExport"
            />
          </div>
        </template>
        <div v-else class="result-empty">
          <span class="field-hint">{{ t('pipeline.test.result') }}</span>
        </div>
      </div>
    </div>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFlask } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GHttpMessageViewer from 'dingdong-ui/components/display/GHttpMessageViewer.vue'
import { codeFontSettings } from '@/stores/codeFont'
import { useHeaderViewOptions } from '@/components/repeater/composables/headerViewOptions'
import { buildResultMessage, useTestRunViewer } from './useTestRunViewer'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineDebugStore } from '@/stores/pipelineDebug'
import { pipelineTrace } from '@/stores/pipelineTrace'
import { toast } from '@/composables/useToast'
import { bytesToBase64 } from '@/utils/encoding'
import type {
  PipelineGraph,
  PipelineNodeOutcome,
  PipelineTestRunResult
} from '@/services/api/pipelineTypes'

const { t } = useI18n()

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const direction = ref<'request' | 'response'>('response')
const method = ref('POST')
const url = ref('http://example.com/api')
const statusCode = ref('200')
const headersText = ref('Content-Type: application/json\nX-Enc-Key: 0123456789abcdef')
const bodyText = ref('')
const running = ref(false)
const result = ref<PipelineTestRunResult | null>(null)

const graph = pipelineStore.selectedGraph
const headerViewOptions = useHeaderViewOptions()

const directionOptions = computed(() => [
  { value: 'request' as const, label: t('pipeline.direction.request') },
  { value: 'response' as const, label: t('pipeline.direction.response') }
])

const varEntries = computed(() => Object.entries(result.value?.vars ?? {}))

function outcomeLabel(outcome: PipelineNodeOutcome): string {
  if (outcome.nodeName) return outcome.nodeName
  const node = graph.value?.nodes.find((item) => item.id === outcome.nodeId)
  if (!node) return outcome.nodeId
  return node.name || t(`pipeline.node.kinds.${node.kind}`)
}

const resultBody = computed(() => {
  if (!result.value) return ''
  try {
    const bytes = Uint8Array.from(atob(result.value.bodyBase64), (ch) => ch.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  } catch {
    return result.value.bodyBase64
  }
})

const resultMessage = computed(() =>
  result.value ? buildResultMessage(result.value, resultBody.value) : ''
)

const { screenshotServices, onViewerExport } = useTestRunViewer()

function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const index = line.indexOf(':')
    if (index <= 0) continue
    headers[line.slice(0, index).trim()] = line.slice(index + 1).trim()
  }
  return headers
}

async function run(): Promise<void> {
  const current = graph.value
  if (!current || running.value) return
  running.value = true
  try {
    const payload = JSON.parse(JSON.stringify(current)) as PipelineGraph
    const bodyBase64 = bytesToBase64(new TextEncoder().encode(bodyText.value))
    const next = await pipelineStore.testRun({
      graph: payload,
      scripts: JSON.parse(JSON.stringify(pipelineStore.config.value.scripts)),
      direction: direction.value,
      method: method.value,
      url: url.value,
      statusCode: Number(statusCode.value) || 0,
      headers: parseHeaders(headersText.value),
      bodyBase64
    })
    result.value = next
    pipelineDebugStore.pushRun('test', payload, next)
    pipelineTrace.playTestOrInject('test', current.id, next)
    pipelineStore.setRightTab('debug')
    emit('update:modelValue', false)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  } finally {
    running.value = false
  }
}

function runFromShortcut(): void {
  void run()
}

defineExpose({ run, runFromShortcut })
</script>

<style scoped>
.test-panel {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  min-height: 480px;
}

.test-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 10px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 12px;
  color: rgb(var(--c-gray-700));
}

.field-hint {
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.test-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.test-result {
  border-left: 1px solid rgb(var(--c-gray-200));
  padding-left: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.result-status {
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--c-amber-700));
}

.result-status--ok {
  color: rgb(var(--c-green-700));
}

.result-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.result-title {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--c-gray-700));
}

.outcome-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 4px;
  background: rgb(var(--c-page));
}

.outcome-row--error {
  color: rgb(var(--c-red-700));
}

.outcome-row--skipped {
  opacity: 0.6;
}

.outcome-meta {
  word-break: break-all;
  text-align: right;
}

.var-row {
  display: flex;
  gap: 8px;
  font-size: 12px;
}

.var-value {
  word-break: break-all;
}

.result-code {
  font-size: 12px;
  word-break: break-all;
}

.result-viewer {
  height: 320px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  overflow: hidden;
}

.result-body {
  font-size: 12px;
  background: rgb(var(--c-page));
  border-radius: 6px;
  padding: 8px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 240px;
  overflow-y: auto;
}

.result-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
