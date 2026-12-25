<template>
  <div class="websocket-message-detail">
    <div v-if="!selectedMessage" class="no-selection">
      <GEmpty :description="t('request.wsDetail.empty')" />
    </div>

    <div v-else class="message-detail-content">
      <div class="detail-header">
        <h4 class="detail-title">
          <DdArrowDown v-if="selectedMessage.direction === 'incoming'" size="16" class="text-green-600 mr-1.5" />
          <DdArrowUp v-else size="16" class="text-blue-600 mr-1.5" />
          {{ selectedMessage.direction === 'incoming' ? t('request.wsDetail.incoming') : t('request.wsDetail.outgoing') }}
        </h4>
        <div class="detail-meta">
          <span class="meta-item">{{ t('request.wsDetail.session', { id: selectedMessage.sessionId }) }}</span>
          <span class="meta-item">{{ t('request.wsDetail.type', { value: typeLabel(selectedMessage.type) }) }}</span>
          <span class="meta-item">{{ t('request.wsDetail.size', { size: selectedMessage.size }) }}</span>
          <span class="meta-item">{{ t('request.wsDetail.time', { time: formatTime(selectedMessage.timestamp) }) }}</span>
          <span v-if="selectedMessage.isModified" class="meta-badge">{{ t('proxy.intercept.modified') }}</span>
          <span v-if="selectedMessage.isDropped" class="meta-badge dropped">{{ t('request.wsDetail.dropped') }}</span>
          <span v-if="selectedMessage.truncated" class="meta-badge truncated">{{ t('request.wsDetail.truncated') }}</span>
        </div>
      </div>

      <div class="detail-views">
        <button
          v-for="view in availableViews"
          :key="view.name"
          class="view-tab"
          :class="{ active: effectiveView === view.name }"
          @click="pickView(view.name)"
        >
          {{ view.label }}
        </button>
        <button v-if="selectedMessage.type === 'binary'" class="download-btn" @click="downloadBinary">
          <DdDownload size="14" class="mr-1" />
          {{ t('common.download') }}
        </button>
      </div>

      <div class="detail-body">
        <div v-if="!frameLoaded" class="loading-hint">{{ t('common.loading') }}</div>
        <GHttpRawView
          v-else-if="effectiveView !== 'hex'"
          ref="textViewRef"
          :content="effectiveView === 'pretty' ? prettyContent : rawContent"
          :word-wrap="rawSoftWrap"
          :show-whitespace="false"
          :show-line-numbers="true"
          :search-matches="textSearchState.matches"
          :active-match="textActiveMatch"
          :style="textStyle"
        />
        <div v-else class="hex-wrapper">
          <p v-if="hexBytes === null" class="binary-error">{{ t('request.wsDetail.decodeFailed') }}</p>
          <GHttpHexView
            v-else
            ref="hexViewRef"
            :content="''"
            :bytes="hexBytes"
            :editable="false"
            :font-settings="codeFontSettings"
            :search-query="findQuery"
            :search-options="findOptions"
            @search-results="onHexSearchResults"
          />
        </div>
      </div>

      <GHttpMessageSearchBar
        :match-count="matchCount"
        :active-index="activeIndex"
        @search="onSearch"
        @prev="handleFindPrev"
        @next="handleFindNext"
        @update:auto-scroll="autoScroll = $event"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdArrowDown, DdArrowUp, DdDownload } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GHttpHexView from 'dingdong-ui/components/display/GHttpHexView.vue'
import GHttpRawView from 'dingdong-ui/components/display/GHttpRawView.vue'
import GHttpMessageSearchBar from 'dingdong-ui/components/display/GHttpMessageSearchBar.vue'
import { codeFontSettings } from '@/stores/codeFont'
import type { WebSocketMessage } from '@/services/api'
import { useWsFrameDetail } from './composables/useWsFrameDetail'

interface Props {
  selectedMessage?: WebSocketMessage | null
}

const props = defineProps<Props>()
const { t } = useI18n()

const {
  textViewRef, hexViewRef,
  findQuery, findOptions, autoScroll, textSearchState,
  availableViews, effectiveView, frameLoaded, rawSoftWrap,
  rawContent, prettyContent, hexBytes, textActiveMatch, matchCount, activeIndex, textStyle,
  onSearch, onHexSearchResults, handleFindNext, handleFindPrev, pickView, downloadBinary,
  typeLabel, formatTime
} = useWsFrameDetail(() => props.selectedMessage)
</script>

<style scoped>
.websocket-message-detail {
  @apply h-full flex flex-col bg-white;
}

.no-selection {
  @apply h-full flex flex-col items-center justify-center text-center;
}

.message-detail-content {
  @apply h-full flex flex-col min-h-0;
}

.detail-header {
  @apply px-3 py-2 bg-gray-50 border-b border-gray-200 flex-shrink-0;
}

.detail-title {
  @apply text-sm font-semibold text-gray-800 flex items-center mb-1;
}

.detail-meta {
  @apply flex items-center gap-3 text-xs text-gray-600;
}

.meta-item {
  @apply whitespace-nowrap;
}

.meta-badge {
  @apply px-1 rounded bg-amber-100 text-amber-700;
}

.meta-badge.dropped {
  @apply bg-red-100 text-red-600;
}

.meta-badge.truncated {
  @apply bg-gray-200 text-gray-600;
}

.detail-views {
  @apply flex items-center gap-1 px-3 pt-1.5 pb-1 border-b border-gray-100 bg-white flex-shrink-0;
}

.view-tab {
  @apply px-2 py-0.5 text-xs text-gray-600 rounded hover:bg-gray-100;
}

.view-tab.active {
  @apply bg-blue-100 text-blue-700 font-medium;
}

.download-btn {
  @apply ml-auto inline-flex items-center px-2 py-0.5 text-xs text-blue-600 hover:bg-blue-50 rounded;
}

.detail-body {
  @apply flex-1 overflow-auto p-2 min-h-0 flex flex-col;
}

.loading-hint {
  @apply text-sm text-gray-400 p-1;
}

.binary-error {
  @apply text-sm text-red-500;
}

.hex-wrapper {
  @apply flex-1 min-h-0 border border-gray-200 rounded overflow-hidden;
}
</style>
