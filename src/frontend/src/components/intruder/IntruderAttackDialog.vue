<template>
  <GModal
    :model-value="modelValue"
    size="fullscreen"
    compact
    :closable="false"
    body-class="g-modal__body--flush"
    :close-on-escape="!showFontSettings"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <div class="header-left">
        <button
          type="button"
          class="dialog-close"
          :title="t('intruder.attackDialog.closeTitle')"
          @click="emit('update:modelValue', false)"
        >
          <RiCloseLine size="15" />
          <span>{{ t('intruder.attackDialog.close') }}</span>
          <kbd>Esc</kbd>
        </button>
        <div class="dialog-title">
          <span class="title">{{ t('intruder.attackDialog.title') }}</span>
          <span v-if="run" class="run-no">#{{ run.runNo }}</span>
          <span v-if="run" class="target-title" :title="run.targetTitle">{{ run.targetTitle }}</span>
          <span v-if="run" class="status-badge" :class="runStatusClass(run.status)">
            {{ runStatusLabel(run.status) }}
          </span>
        </div>
      </div>
    </template>

    <template #header-actions>
      <div class="header-actions">
        <template v-if="isActiveRunning">
          <button v-if="!paused" type="button" class="mini-btn" @click="emit('pause')">
            <RiPauseLine size="13" />{{ t('intruder.attackDialog.pause') }}
          </button>
          <button v-else type="button" class="mini-btn" @click="emit('resume')">
            <RiPlayLine size="13" />{{ t('intruder.attackDialog.resume') }}
          </button>
          <button type="button" class="mini-btn danger" @click="emit('stop')">
            <RiStopLine size="13" />{{ t('intruder.attackDialog.stop') }}
          </button>
        </template>
        <span v-if="run" class="progress-text">{{ run.done }}/{{ run.total }}</span>
        <div v-if="run" class="track">
          <div class="fill" :style="{ width: percent + '%' }"></div>
        </div>
        <span v-if="run && run.errorCount" class="error-text">{{ t('intruder.attackDialog.errors', { count: run.errorCount }) }}</span>
        <span v-if="autoPaused" class="auto-pause">{{ t('intruder.attackDialog.autoPaused') }}</span>
        <ViewModeToggle v-model="viewMode" class="compact" />
      </div>
    </template>

    <div v-if="run" ref="containerRef" class="dialog-body">
      <div class="table-pane" :style="{ width: leftWidth + '%' }">
        <div v-if="run.trimmedCount" class="trimmed-note">
          {{ t('intruder.attackDialog.trimmedBanner', { count: run.trimmedCount }) }}
        </div>
        <IntruderResultsTable
          :rows="rows"
          :indices="indices"
          :base-index="baseIndex"
          :extract-names="run.extractNames"
          :match-names="run.matchNames"
          :show-payload-hits="run.showPayloadHits"
          :selected-abs="selectedAbs"
          :running="isActiveRunning"
          :empty-text="emptyText"
          @select="intruderStore.selectAbs($event)"
        />
      </div>

      <ResizableSplitter
        direction="horizontal"
        @resize-start="horizontalStart"
        @resize="horizontalResize"
        @resize-end="horizontalEnd"
      />

      <div class="detail-pane" :style="{ width: (100 - leftWidth) + '%' }">
        <IntruderResultViewer
          v-if="selectedRow"
          :row="selectedRow"
          :run="run"
          :view-mode="viewerMode"
          :font-settings="fontSettings"
          @open-font-settings="showFontSettings = true"
          @send-to-repeater="emit('send-to-repeater', $event)"
        />
        <div v-else class="detail-empty">{{ detailEmptyText }}</div>
      </div>
    </div>

    <div v-else class="dialog-empty">{{ t('intruder.attackDialog.runGone') }}</div>

    <FontSettingsDialog
      v-if="showFontSettings"
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="handleFontUpdate"
      @close="showFontSettings = false"
    />
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, ref, watch } from 'vue'
import { RiCloseLine, RiPauseLine, RiPlayLine, RiStopLine } from '@remixicon/vue'

import GModal from '@/components/ui/feedback/GModal.vue'
import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import FontSettingsDialog from '@/components/common/FontSettingsDialog.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import { useResizableLayout } from '@/components/layout/composables/useResizableLayout'
import { intruderStore } from '@/stores/intruder'

import IntruderResultsTable from './IntruderResultsTable.vue'
import IntruderResultViewer from './IntruderResultViewer.vue'
import { runStatusClass, runStatusLabel } from './intruderFormat'

const props = defineProps<{
  modelValue: boolean
  runId: string | null
  paused: boolean
  autoPaused: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  pause: []
  resume: []
  stop: []
  'send-to-repeater': [request: import('@/services/api').RequestItem]
}>()

const containerRef = ref<HTMLElement>()
const { leftWidth, horizontalStart, horizontalResize, horizontalEnd } = useResizableLayout(
  containerRef,
  {
    storageKey: 'dingdong_intruder_attack_dialog_v1',
    defaultLeftWidth: 55,
    minLeftWidth: 30,
    maxLeftWidth: 72
  }
)

const run = computed(() =>
  props.runId ? intruderStore.findRun(props.runId) ?? null : null
)
const rows = intruderStore.rows
const baseIndex = intruderStore.absoluteBase
const selectedAbs = intruderStore.selectedAbs
const selectedRow = intruderStore.selectedRow
const indices = computed(() => (run.value ? intruderStore.runIndices(run.value.attackId) : []))

const isActiveRunning = computed(
  () =>
    Boolean(run.value)
    && run.value?.status === 'running'
    && run.value?.attackId === intruderStore.attackId.value
)

const percent = computed(() => {
  const r = run.value
  return r && r.total > 0 ? Math.min(100, Math.round((r.done / r.total) * 100)) : 0
})

const emptyText = computed(() => {
  const r = run.value
  if (!r || r.rowCount > 0) return ''
  if (r.trimmedCount > 0) return t('intruder.attackDialog.trimmed')
  if (r.status === 'running') return t('intruder.attackDialog.waiting')
  return t('intruder.attackDialog.empty')
})

const detailEmptyText = computed(() => {
  const r = run.value
  if (!r) return ''
  if (r.rowCount > 0) return t('intruder.attackDialog.selectHint')
  return emptyText.value
})

watch(
  () => [props.modelValue, props.runId] as const,
  ([open, runId]) => {
    if (open && runId) intruderStore.selectLatestInRun(runId)
  },
  { immediate: true }
)

type ToggleMode = 'tabs' | 'left-right' | 'top-bottom'
const VIEW_MODE_KEY = 'dingdong_intruder_attack_view_mode'

function loadViewMode(): ToggleMode {
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY)
    if (stored === 'tabs' || stored === 'left-right' || stored === 'top-bottom') return stored
  } catch {
    // 忽略读取失败
  }
  return 'tabs'
}

const viewMode = ref<ToggleMode>(loadViewMode())
watch(viewMode, (value) => {
  try {
    localStorage.setItem(VIEW_MODE_KEY, value)
  } catch {
    // 忽略持久化失败
  }
})

const viewerMode = computed<'tabs' | 'horizontal' | 'vertical'>(() =>
  viewMode.value === 'left-right'
    ? 'horizontal'
    : viewMode.value === 'top-bottom'
      ? 'vertical'
      : 'tabs'
)

const fontSettings = ref({
  family: 'JetBrains Mono, Monaco, Consolas, monospace',
  size: 13,
  lineHeight: 1.4
})
const showFontSettings = ref(false)

function handleFontUpdate(settings: typeof fontSettings.value): void {
  fontSettings.value = { ...settings }
}
</script>

<style scoped>
.header-left {
  @apply flex items-center gap-2 min-w-0;
}

.dialog-close {
  @apply inline-flex items-center gap-1 shrink-0 text-xs px-2 py-1 rounded border border-gray-300
         text-gray-700 bg-white hover:bg-gray-100;
}

.dialog-close kbd {
  @apply text-[10px] text-gray-400 font-sans;
}

.dialog-title {
  @apply flex items-center gap-2 min-w-0 text-sm font-semibold text-gray-900;
}

.title {
  @apply shrink-0;
}

.run-no {
  @apply text-xs text-gray-400 shrink-0;
}

.target-title {
  @apply text-xs font-normal text-gray-500 truncate max-w-[420px];
}

.status-badge {
  @apply inline-block px-1.5 py-0.5 rounded text-[10px] leading-none shrink-0;
}

.header-actions {
  @apply flex items-center gap-1.5;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 whitespace-nowrap;
}

.mini-btn.danger {
  @apply text-red-600 border-red-300 hover:bg-red-50;
}

.progress-text {
  @apply text-xs text-gray-500 font-mono whitespace-nowrap;
}

.track {
  @apply w-24 h-1.5 bg-gray-200 rounded overflow-hidden;
}

.fill {
  @apply h-full bg-blue-500 transition-all;
}

.error-text {
  @apply text-xs text-red-500 whitespace-nowrap;
}

.auto-pause {
  @apply text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 whitespace-nowrap;
}

.dialog-body {
  @apply flex h-full min-h-0 w-full overflow-hidden;
}

.table-pane {
  @apply flex flex-col min-h-0 min-w-0;
}

.trimmed-note {
  @apply px-2 py-1 text-xs text-amber-700 bg-amber-50 border-b border-amber-200 shrink-0;
}

.detail-pane {
  @apply flex-1 min-h-0 min-w-0;
}

.detail-empty {
  @apply h-full flex items-center justify-center text-xs text-gray-400;
}

.dialog-empty {
  @apply h-full flex items-center justify-center text-xs text-gray-400;
}
</style>
