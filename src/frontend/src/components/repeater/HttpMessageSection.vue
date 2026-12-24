<!--
  HTTP 报文单侧适配组件：保持旧 HttpMessageSection 对外契约，
  内核改用 dingdong-ui GHttpMessagePanel（原始/美化/十六进制/渲染/手动流水线）。
-->
<template>
  <div ref="rootRef" class="http-message-section">
    <GHttpMessagePanel
      ref="panelRef"
      :kind="type"
      :message="activePayload"
      :meta="meta"
      :view="viewMode"
      :editable="editable"
      pretty-readonly
      :word-wrap="true"
      :show-whitespace="false"
      :show-line-numbers="true"
      :max-undo-steps="100"
      :extra-views="extraViews"
      :context-menu="contextMenuMode"
      :font-settings="fontSettings"
      :empty-title="emptyTitle"
      :empty-hint="emptyHint"
      :header-view-options="headerViewOptions"
      :render-services="renderServices"
      @view-change="onViewChange"
      @update:message="onPayloadUpdate"
      @context-menu="onContextMenu"
    >
      <template #toolbar>
        <GHttpMessageToolbar
          :send-targets="sendTargets"
          :font-settings="fontSettings"
          @send-to="onSendTo"
          @export="onExport"
          @open-font-settings="emit('open-font-settings')"
        />
      </template>
      <template #banner>
        <PipelineResultBanner
          v-if="viewMode === 'pipeline' && manualResult && message"
          :type="type"
          :entry="manualResult"
          :source="message"
        />
        <div v-if="editNotice" class="edit-notice" :class="{ error: textEditError }">
          {{ editNotice }}
        </div>
      </template>
    </GHttpMessagePanel>
  </div>
</template>

<script setup lang="ts">
import GHttpMessagePanel from 'dingdong-ui/components/display/GHttpMessagePanel.vue'
import GHttpMessageToolbar from 'dingdong-ui/components/display/GHttpMessageToolbar.vue'
import PipelineResultBanner from '@/components/pipeline/manual/PipelineResultBanner.vue'
import type { RequestItem } from '@/services/api'
import {
  useSectionAdapter,
  type SectionAdapterProps
} from './composables/useSectionAdapter'

const props = withDefaults(defineProps<SectionAdapterProps>(), {
  showSendToRepeater: false,
  showSendToIntruder: false,
  showSessionApply: false,
  readonly: false,
  allowManualPipeline: false,
  manualResult: null
})

const emit = defineEmits<{
  copy: [content: string]
  download: [content: string, filename: string]
  'open-font-settings': []
  'update:displayMode': [mode: SectionAdapterProps['displayMode']]
  'send-to-repeater': [request: RequestItem]
  'apply-session': []
  'session-menu': [pos: { x: number; y: number }]
  'update-bytes': [bytes: Uint8Array, meta?: { textEncoded?: boolean }]
  'context-menu': [pos: { x: number; y: number }]
}>()

const {
  rootRef, panelRef, activePayload, meta, viewMode, editable, editNotice, textEditError,
  extraViews, contextMenuMode, sendTargets, renderServices, emptyTitle, emptyHint, headerViewOptions,
  onViewChange, onPayloadUpdate, onContextMenu, onSendTo, onExport
} = useSectionAdapter(props, emit)
</script>

<style scoped src="./HttpMessageSection.styles.css"></style>
