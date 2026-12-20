<template>
  <div class="run-snapshot-panel">
    <div class="panel-header">
      <span class="panel-title">{{ t('intruder.runSnapshot.title', { no: run.runNo }) }}</span>
      <span class="status-badge" :class="runStatusClass(run.status)">
        {{ runStatusLabel(run.status) }}
      </span>
      <div class="panel-actions">
        <button type="button" class="mini-btn" @click="emit('open-run', run.attackId)">
          <DdFileList size="13" />
          {{ t('intruder.runSnapshot.openMsg') }}
        </button>
        <button type="button" class="mini-btn" @click="emit('edit-template')">
          <DdEdit size="13" />
          {{ t('intruder.runSnapshot.editTemplate') }}
        </button>
      </div>
    </div>

    <div class="meta-bar">
      <span>{{ attackTypeLabel(run.attackType) }}</span>
      <span>{{ t('intruder.runSnapshot.positions', { count: run.positionCount }) }}</span>
      <span class="meta-payload" :title="payloadSummaryLabel(run)">
        Payload: {{ payloadSummaryLabel(run) }}
      </span>
      <span>{{ formatDateTime(run.startedAt) }}</span>
      <span v-if="run.finishedAt">{{ t('intruder.runSnapshot.elapsed', { t: formatElapsed(run.startedAt, run.finishedAt) }) }}</span>
      <span>{{ t('intruder.runSnapshot.progress', { done: run.done, total: run.total }) }}</span>
      <span v-if="run.errorCount" class="meta-error">{{ t('intruder.runSnapshot.errors', { count: run.errorCount }) }}</span>
      <span>
        Store req {{ t(run.storeRequests ? 'intruder.runSnapshot.on' : 'intruder.runSnapshot.off') }} · resp
        {{ t(run.storeResponses ? 'intruder.runSnapshot.on' : 'intruder.runSnapshot.off') }} · {{ t('intruder.runSnapshot.storeLine2', { v: t(run.baseline ? 'intruder.runSnapshot.on' : 'intruder.runSnapshot.off') }) }}
      </span>
      <span v-if="run.trimmedCount" class="meta-warn">
        {{ t('intruder.runSnapshot.trimmed', { count: run.trimmedCount }) }}
      </span>
    </div>

    <div class="editor-wrap">
      <IntruderTemplateEditor
        ref="editorRef"
        :text="run.templateText"
        :markers="runMarkers"
        readonly
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, nextTick, ref, watch } from 'vue'
import { DdEdit, DdFileList } from '@/components/ui/icon/ddCompatIcons'
import type { IntruderRun } from '@/stores/intruderRunModel'
import {
  attackTypeLabel,
  formatDateTime,
  formatElapsed,
  payloadSummaryLabel,
  runStatusClass,
  runStatusLabel
} from './intruderFormat'
import { markersFromText } from './templateMarkers'
import IntruderTemplateEditor from './IntruderTemplateEditor.vue'

const props = defineProps<{ run: IntruderRun }>()
const emit = defineEmits<{
  'open-run': [runId: string]
  'edit-template': []
}>()

const runMarkers = computed(() => markersFromText(props.run.templateText))
const editorRef = ref<InstanceType<typeof IntruderTemplateEditor>>()

watch(
  () => props.run.attackId,
  () => {
    nextTick(() => editorRef.value?.resetScroll())
  }
)
</script>

<style scoped>
.run-snapshot-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center gap-1.5 px-2 py-1 border-b border-gray-200 bg-gray-50 shrink-0 overflow-hidden;
}

.panel-title {
  @apply text-xs font-semibold text-gray-700 shrink-0;
}

.status-badge {
  @apply inline-block px-1 py-0.5 rounded text-[10px] leading-none shrink-0;
}

.panel-actions {
  @apply flex items-center gap-1 ml-auto shrink-0;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 whitespace-nowrap;
}

.meta-bar {
  @apply flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1 text-[11px] text-gray-500
         border-b border-gray-200 bg-white shrink-0;
}

.meta-payload {
  @apply max-w-[240px] truncate;
}

.meta-error {
  @apply text-red-500;
}

.meta-warn {
  @apply text-amber-600;
}

.editor-wrap {
  @apply flex-1 min-h-0 flex flex-col;
}
</style>
