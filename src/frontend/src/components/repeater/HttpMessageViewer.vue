<!--
  HTTP 报文查看器适配组件：保持旧 HttpMessageViewer 对外契约，
  内核改用 dingdong-ui GHttpMessageViewer（双侧标签/分栏 + 内置工具条/搜索/编解码）。
-->
<template>
  <div ref="rootRef" class="http-message-viewer">
    <GHttpMessageViewer
      ref="viewerRef"
      :request="requestPayload"
      :response="responsePayload"
      :request-meta="requestMeta"
      :response-meta="responseMeta"
      :layout="viewMode"
      :request-view="requestDisplayMode"
      :response-view="responseDisplayMode"
      :active-tab="activeTab"
      :editable-request="requestEditable"
      :editable-response="responseEditable"
      pretty-readonly
      :extra-views-by-kind="extraViewsByKind"
      :font-settings="fontSettings"
      :send-targets-by-kind="sendTargetsByKind"
      :context-menu="contextMenuMode"
      :empty-request="emptyRequest"
      :empty-response="emptyResponse"
      :header-view-options="headerViewOptions"
      :render-services="renderServices"
      :screenshot-services="screenshotServices"
      :keep-alive="true"
      :export-download="false"
      :max-undo-steps="100"
      :highlights="viewerHighlights"
      :bookmarks="viewerBookmarks"
      @update:highlights="onHighlightsUpdate"
      @update:bookmarks="onBookmarksUpdate"
      @update:requestView="onRequestViewUpdate"
      @update:responseView="onResponseViewUpdate"
      @update:activeTab="setActiveTab"
      @update:request="onPayloadUpdate('request', $event)"
      @update:response="onPayloadUpdate('response', $event)"
      @send-to="onSendTo"
      @export="onExport"
      @context-menu="onViewerContextMenu"
      @open-font-settings="emit('open-font-settings')"
    >
      <template #banner-request>
        <div v-if="requestNotice" class="viewer-notice">{{ requestNotice }}</div>
      </template>
      <template #banner-response>
        <div v-if="responseNotice" class="viewer-notice">{{ responseNotice }}</div>
      </template>
    </GHttpMessageViewer>
  </div>
</template>

<script setup lang="ts">
import GHttpMessageViewer from 'dingdong-ui/components/display/GHttpMessageViewer.vue'
import type { RequestItem } from '@/services/api'
import {
  useViewerAdapter,
  type ViewerAdapterProps
} from './composables/useViewerAdapter'

const props = withDefaults(defineProps<ViewerAdapterProps>(), {
  response: null,
  viewMode: 'tabs',
  showSendToRepeater: false,
  showSendToIntruder: false,
  showSessionApply: false,
  readonly: false,
  requestReadonly: undefined,
  allowManualPipeline: false
})

const emit = defineEmits<{
  copy: [data: { type: 'request' | 'response'; content: string }]
  download: [data: { type: 'request' | 'response'; content: string; filename: string }]
  'open-font-settings': []
  'send-to-repeater': [request: RequestItem]
  'apply-session': []
  'session-menu': [pos: { x: number; y: number }]
  'context-menu': [pos: { x: number; y: number; side: 'request' | 'response' }]
  'update-request-bytes': [bytes: Uint8Array, meta?: { textEncoded?: boolean }]
  'update-response-bytes': [bytes: Uint8Array, meta?: { textEncoded?: boolean }]
}>()

const {
  rootRef, viewerRef, activeTab, setActiveTab,
  requestPayload, responsePayload, requestMeta, responseMeta,
  requestDisplayMode, responseDisplayMode,
  requestEditable, responseEditable, requestNotice, responseNotice,
  extraViewsByKind, sendTargetsByKind, contextMenuMode,
  emptyRequest, emptyResponse, renderServices, screenshotServices, headerViewOptions,
  viewerHighlights, viewerBookmarks, onHighlightsUpdate, onBookmarksUpdate,
  onRequestViewUpdate, onResponseViewUpdate, onPayloadUpdate, onViewerContextMenu,
  onSendTo, onExport
} = useViewerAdapter(props, emit)
</script>

<style scoped>
.http-message-viewer {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.http-message-viewer :deep(.g-http-message-viewer) {
  flex: 1;
  min-height: 0;
  height: auto;
}

.viewer-notice {
  padding: 0.25rem 1rem;
  font-size: 0.75rem;
  color: rgb(var(--c-amber-700));
  background: rgb(var(--c-amber-50));
  border-bottom: 1px solid rgb(var(--c-amber-200));
}
</style>
