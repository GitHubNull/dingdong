<template>
  <div class="hammer-panel">
    <header class="hammer-toolbar">
      <div class="title-area">
        <DdIcon name="dd-hammer" size="18" class="title-icon" />
        <h3 class="title">{{ t('hammer.panel.title') }}</h3>
        <GTooltip :content="t('hammer.panel.subtitle')" placement="bottom">
          <button type="button" class="info-btn" :aria-label="t('hammer.panel.subtitle')">
            <RiInformationLine size="14" />
          </button>
        </GTooltip>
      </div>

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

    <div class="hammer-body" ref="containerRef">
      <div class="config-pane" :style="{ height: topHeight + '%' }">
        <section class="editor-block">
          <h4 class="block-title">{{ t('hammer.panel.requestTitle') }}</h4>
          <HammerRequestEditor v-model="hammerStore.requestText.value" class="block-body" />
        </section>

        <ResizableSplitter
          direction="horizontal"
          @resize-start="horizontalStart"
          @resize="horizontalResize"
          @resize-end="horizontalEnd"
        />

        <section class="editor-block">
          <div class="block-header">
            <h4 class="block-title">{{ t('hammer.panel.scriptTitle') }}</h4>
            <p class="block-hint">{{ t('hammer.panel.scriptHint') }}</p>
          </div>
          <div class="block-body">
            <GoCodeEditor v-model="hammerStore.scriptText.value" />
          </div>
        </section>
      </div>

      <ResizableSplitter
        direction="vertical"
        @resize-start="verticalStart"
        @resize="verticalResize"
        @resize-end="verticalEnd"
      />

      <div class="results-pane">
        <HammerStatsBar />
        <HammerResultsTable class="results-table" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiInformationLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { DdIcon } from '@/components/ui/icon'
import GoCodeEditor from '@/components/request-list/filters/GoCodeEditor.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import { useResizableLayout } from '@/components/layout/composables/useResizableLayout'
import { ipcApiService } from '@/services/api/ipcApiService'
import { useToast } from '@/composables/useToast'
import { hammerStore } from '@/stores/hammer'

import HammerRequestEditor from './HammerRequestEditor.vue'
import HammerResultsTable from './HammerResultsTable.vue'
import HammerStatsBar from './HammerStatsBar.vue'
import { parsePastedRequest } from './smartParse'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const containerRef = ref<HTMLElement>()
const {
  leftWidth,
  topHeight,
  horizontalStart,
  horizontalResize,
  horizontalEnd,
  verticalStart,
  verticalResize,
  verticalEnd
} = useResizableLayout(containerRef, {
  storageKey: 'dingdong_hammer_layout',
  defaultLeftWidth: 50,
  minLeftWidth: 30,
  maxLeftWidth: 70,
  defaultTopHeight: 45,
  minTopHeight: 25,
  maxTopHeight: 70
})

const selectedTemplate = ref('')
const portText = ref('')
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
  background: #f8f9fa;
}

.hammer-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.title-area {
  @apply flex min-w-0 items-center gap-2;
}

.title-icon {
  @apply shrink-0 text-blue-600;
}

.title {
  @apply whitespace-nowrap text-sm font-semibold leading-5 text-gray-800;
}

.info-btn {
  @apply flex shrink-0 items-center text-gray-400 transition-colors hover:text-gray-600;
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
  @apply flex min-h-0 flex-1 flex-col;
}

.config-pane {
  @apply flex min-h-0 shrink-0 flex-row;
  min-height: 140px;
}

.editor-block {
  @apply flex min-h-0 min-w-0 flex-col gap-1 p-2;
  width: v-bind('leftWidth + "%"');
}

.editor-block:last-child {
  width: auto;
  flex: 1;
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
  @apply flex min-h-0 flex-1 flex-col;
  min-height: 160px;
}

.results-table {
  @apply min-h-0 flex-1;
}
</style>
