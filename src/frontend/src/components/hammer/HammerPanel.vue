<template>
  <div class="hammer-panel">
    <header class="hammer-toolbar">
      <div class="field-row">
        <span class="field-label">{{ t('hammer.panel.template') }}</span>
        <GSelect
          v-model="selectedTemplate"
          :options="templateOptions"
          :placeholder="t('hammer.panel.templatePlaceholder')"
          size="small"
          class="template-field"
        />
      </div>
      <div class="field-row">
        <span class="field-label">{{ t('hammer.panel.protocol') }}</span>
        <GSelect
          :model-value="hammerStore.protocol.value"
          :options="protocolOptions"
          size="small"
          class="protocol-field"
          @update:model-value="hammerStore.protocol.value = $event as 'http' | 'https'"
        />
      </div>
      <div class="field-row">
        <span class="field-label">{{ t('hammer.panel.port') }}</span>
        <GInput
          :model-value="portText"
          :placeholder="t('hammer.panel.portPlaceholder')"
          size="sm"
          class="port-input"
          @update:model-value="onPortInput"
        />
      </div>

      <div class="toolbar-right">
        <span v-if="hammerStore.running.value" class="running-chip">{{ t('hammer.panel.running') }}</span>
        <GButton variant="action" size="sm" :loading="validating" @click="validate">
          {{ t('hammer.panel.validate') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="pasting" @click="pasteParse">
          {{ t('hammer.panel.pasteParse') }}
        </GButton>
        <GButton
          v-if="!hammerStore.running.value"
          variant="primary"
          size="sm"
          :loading="starting"
          @click="start"
        >
          {{ starting ? t('hammer.panel.starting') : t('hammer.panel.start') }}
        </GButton>
        <GButton v-else variant="danger" size="sm" :loading="stopping" @click="stop">
          {{ stopping ? t('hammer.panel.stopping') : t('hammer.panel.stop') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="!hammerStore.rows.value.length" @click="hammerStore.clearResults()">
          {{ t('hammer.panel.clear') }}
        </GButton>
      </div>
    </header>

    <AppSplitter
      class="hammer-body"
      layout="vertical"
      :default-split="45"
      :min-percent="25"
      :max-percent="70"
      :min-size="140"
      persistent-key="dingdong_split:hammer:top"
      legacy-key="dingdong_hammer_layout"
      legacy-field="topHeight"
      legacy-shared
    >
      <template #first>
        <AppSplitter
          class="config-pane"
          layout="horizontal"
          :default-split="50"
          :min-percent="30"
          :max-percent="70"
          persistent-key="dingdong_split:hammer:left"
          legacy-key="dingdong_hammer_layout"
          legacy-field="leftWidth"
          legacy-shared
        >
          <template #first>
            <section class="editor-block">
              <h4 class="block-title">{{ t('hammer.panel.requestTitle') }}</h4>
              <GCodeEditor
                :model-value="hammerStore.requestText.value"
                :language="syntaxHighlightEnabled ? 'http' : 'text'"
                :font-family="codeFontSettings.family"
                :font-size="codeFontSettings.size"
                :line-height="editorLineHeight"
                :show-minimap="false"
                fill
                min-height="0"
                :auto-resize="false"
                class="block-body"
                @update:model-value="hammerStore.requestText.value = $event"
              />
            </section>
          </template>

          <template #second>
            <section class="editor-block">
              <div class="block-header">
                <h4 class="block-title">{{ t('hammer.panel.scriptTitle') }}</h4>
                <p class="block-hint">{{ t('hammer.panel.scriptHint') }}</p>
              </div>
              <div class="block-body">
                <GCodeEditor
                  :model-value="hammerStore.scriptText.value"
                  language="go"
                  :tab-size="4"
                  :font-family="codeFontSettings.family"
                  :font-size="codeFontSettings.size"
                  :line-height="editorLineHeight"
                  :show-minimap="false"
                  fill
                  min-height="0"
                  :auto-resize="false"
                  @update:model-value="hammerStore.scriptText.value = $event"
                />
              </div>
            </section>
          </template>
        </AppSplitter>
      </template>

      <template #second>
        <div class="results-pane">
          <HammerStatsBar />
          <HammerResultsTable class="results-table" />
        </div>
      </template>
    </AppSplitter>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import AppSplitter from '@/components/layout/AppSplitter.vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import { useToast } from '@/composables/useToast'
import { codeFontSettings } from '@/stores/codeFont'
import { hammerStore } from '@/stores/hammer'
import { syntaxHighlightEnabled } from '@/stores/syntaxHighlight'

import HammerResultsTable from './HammerResultsTable.vue'
import HammerStatsBar from './HammerStatsBar.vue'
import { parsePastedRequest } from './smartParse'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const selectedTemplate = hammerStore.selectedTemplateId
const portText = ref(hammerStore.port.value != null ? String(hammerStore.port.value) : '')
const starting = ref(false)
const stopping = ref(false)
const validating = ref(false)
const pasting = ref(false)

const templateOptions = computed(() =>
  hammerStore.templates.value.map((template) => ({ value: template.id, label: template.name }))
)
const protocolOptions = computed(() => [
  { value: 'http', label: 'HTTP' },
  { value: 'https', label: 'HTTPS' }
])

// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)

onMounted(() => {
  void hammerStore.loadTemplates().catch(() => undefined)
  void hammerStore.refreshStatus().catch(() => undefined)
})

function onPortInput(value: string): void {
  portText.value = value
  const parsed = Number(value)
  hammerStore.port.value = value.trim() && Number.isInteger(parsed) && parsed > 0 && parsed <= 65535
    ? parsed
    : null
}

watch(selectedTemplate, (id) => {
  if (!id) return
  const template = hammerStore.templates.value.find((item) => item.id === id)
  if (template) hammerStore.scriptText.value = template.script
})

async function validate(): Promise<void> {
  if (!requireScript()) return
  validating.value = true
  try {
    await ipcApiService.validateHammerScript(hammerStore.scriptText.value)
    success(t('hammer.panel.validateOk'))
  } catch (cause) {
    toastError(t('hammer.panel.validateFailed', { msg: messageOf(cause) }))
  } finally {
    validating.value = false
  }
}

async function pasteParse(): Promise<void> {
  pasting.value = true
  try {
    const text = await ipcApiService.readClipboardText()
    const parsed = parsePastedRequest(text)
    if (!parsed) {
      toastError(t('hammer.panel.pasteParseFailed'))
      return
    }
    hammerStore.requestText.value = parsed
    success(t('hammer.panel.pasteParsed'))
  } catch (cause) {
    toastError(t('hammer.panel.pasteParseFailed'))
  } finally {
    pasting.value = false
  }
}

async function start(): Promise<void> {
  if (!hammerStore.requestText.value.trim()) {
    toastError(t('hammer.panel.requestEmpty'))
    return
  }
  if (!requireScript()) return
  starting.value = true
  try {
    await hammerStore.start()
    success(t('hammer.panel.started'))
  } catch (cause) {
    toastError(t('hammer.panel.startFailed', { msg: messageOf(cause) }))
  } finally {
    starting.value = false
  }
}

async function stop(): Promise<void> {
  stopping.value = true
  try {
    await hammerStore.stop()
    success(t('hammer.panel.stopped'))
  } catch (cause) {
    toastError(t('hammer.panel.stopFailed', { msg: messageOf(cause) }))
  } finally {
    stopping.value = false
  }
}

function requireScript(): boolean {
  if (hammerStore.scriptText.value.trim()) return true
  toastError(t('hammer.panel.scriptEmpty'))
  return false
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.hammer-panel {
  @apply flex h-full min-h-0 w-full flex-col;
  background: rgb(var(--c-page));
}

.hammer-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.field-row {
  @apply flex items-center gap-2;
}

.field-label {
  @apply shrink-0 text-sm font-medium text-gray-700;
}

.template-field {
  @apply w-52;
}

.protocol-field {
  @apply w-28;
}

.port-input {
  @apply w-28;
}

.toolbar-right {
  @apply ml-auto flex flex-wrap items-center gap-2;
}

.running-chip {
  @apply rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600;
}

.hammer-body {
  @apply min-h-0 flex-1;
}

.config-pane {
  @apply h-full min-h-0;
}

.editor-block {
  @apply flex h-full min-h-0 min-w-0 flex-col gap-1 p-2;
}

.block-title {
  @apply shrink-0 text-xs font-semibold text-gray-600;
}

.block-body {
  @apply min-h-0 flex-1;
}

.block-header {
  @apply flex shrink-0 items-center justify-between gap-2;
}

.block-hint {
  @apply min-w-0 truncate text-[10px] leading-4 text-gray-400;
}

.results-pane {
  @apply flex h-full min-h-0 flex-col;
}

.results-table {
  @apply min-h-0 flex-1;
}
</style>
