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
        <HttpRawView
          v-else-if="effectiveView !== 'hex'"
          ref="textViewRef"
          :content="effectiveView === 'pretty' ? prettyContent : rawContent"
          :font-settings="codeFontSettings"
          :soft-wrap="rawSoftWrap"
          :search-query="findQuery"
          :search-options="findOptions"
          @search-results="onSearchResults"
        />
        <div v-else class="hex-wrapper">
          <p v-if="hexBytes === null" class="binary-error">{{ t('request.wsDetail.decodeFailed') }}</p>
          <HttpHexView
            v-else
            ref="hexViewRef"
            :content="''"
            :bytes="hexBytes"
            :editable="false"
            :font-settings="codeFontSettings"
            :search-query="findQuery"
            :search-options="findOptions"
            @search-results="onSearchResults"
          />
        </div>
      </div>

      <HttpMessageFindBar
        v-model="findQuery"
        :options="findOptions"
        :result-count="resultCount"
        :current-index="currentIndex"
        :disabled="findDisabled"
        :placeholder="t('request.wsDetail.searchPlaceholder')"
        @update:options="findOptions = $event"
        @prev="handleFindPrev"
        @next="handleFindNext"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { DdArrowDown, DdArrowUp, DdDownload } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import HttpHexView from '@/components/views/http/HttpHexView.vue'
import HttpRawView from '@/components/views/http/HttpRawView.vue'
import HttpMessageFindBar from '@/components/repeater/HttpMessageFindBar.vue'
import { codeFontSettings } from '@/stores/codeFont'
import type { WebSocketMessage, WsFrameType } from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import {
  decodeUtf8Strict,
  isPrintableText
} from '@/utils/wsPrintable'

interface Props {
  selectedMessage?: WebSocketMessage | null
}

const { t } = useI18n()
const { downloadBytes } = useMessageTransfer()

const props = defineProps<Props>()

const typeLabel = (type: WsFrameType): string => {
  const labels: Record<WsFrameType, string> = {
    text: 'TEXT',
    binary: 'BINARY',
    ping: 'PING',
    pong: 'PONG',
    close: 'CLOSE'
  }
  return labels[type]
}

const formatTime = (timestamp: string): string => {
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString()
}

type ViewName = 'raw' | 'pretty' | 'hex'

const activeView = ref<ViewName>('raw')
const userPicked = ref(false)
const findQuery = ref('')
const findOptions = ref({ regex: false, caseSensitive: false, autoScroll: true })
const resultCount = ref(0)
const currentIndex = ref(0)
const textViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)
const hexViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

const payloadBytes = computed<Uint8Array | null>(() => {
  const message = props.selectedMessage
  if (!message) return null
  if (message.type === 'text') {
    return message.text === undefined ? null : new TextEncoder().encode(message.text)
  }
  if (message.dataBase64 === undefined) return null
  return base64ToBytes(message.dataBase64)
})
const frameLoaded = computed(() => {
  const message = props.selectedMessage
  if (!message) return false
  return message.type === 'text' ? message.text !== undefined : message.dataBase64 !== undefined
})
const isPrintable = computed(() => {
  const message = props.selectedMessage
  if (!message) return false
  if (message.type === 'text') return isPrintableText(message.text ?? '')
  const bytes = payloadBytes.value
  if (!bytes) return false
  const text = decodeUtf8Strict(bytes)
  return text !== null && isPrintableText(text)
})
const availableViews = computed<{ name: ViewName; label: string }[]>(() => {
  if (!props.selectedMessage) return []
  return isPrintable.value
    ? [
        { name: 'raw', label: t('request.wsDetail.raw') },
        { name: 'pretty', label: t('request.wsDetail.pretty') },
        { name: 'hex', label: t('request.wsDetail.hex') }
      ]
    : [{ name: 'hex', label: t('request.wsDetail.hex') }]
})
const effectiveView = computed<ViewName>(() =>
  availableViews.value.some((view) => view.name === activeView.value)
    ? activeView.value
    : isPrintable.value
      ? 'raw'
      : 'hex'
)
const findDisabled = computed(() => !frameLoaded.value)
// 超大单行文本关闭软换行，避免 CodeMirror 对百万字符单行折行造成长时间卡顿
const rawSoftWrap = computed(() => {
  const text = props.selectedMessage?.text
  if (!text) return true
  return text.length <= 200_000 || text.includes('\n')
})

watch(
  () => props.selectedMessage?.id,
  () => {
    userPicked.value = false
  }
)

watch(
  () => [props.selectedMessage?.id, props.selectedMessage?.text, props.selectedMessage?.dataBase64],
  () => {
    if (!props.selectedMessage || !frameLoaded.value || userPicked.value) return
    activeView.value = isPrintable.value ? 'raw' : 'hex'
  },
  { immediate: true }
)

const pickView = (view: ViewName) => {
  userPicked.value = true
  activeView.value = view
}

const payloadText = computed(() => {
  const message = props.selectedMessage
  if (!message) return null
  if (message.type === 'text') return message.text ?? null
  const bytes = payloadBytes.value
  return bytes ? decodeUtf8Strict(bytes) : null
})

const rawContent = computed(() => {
  const message = props.selectedMessage
  if (!message) return ''
  if (message.type === 'text') return message.text ?? ''
  if (message.type === 'close') {
    const reason = payloadText.value
    return t('request.wsDetail.closeFrame', { reason: reason ? t('request.wsDetail.closeReason', { reason }) : '', size: message.size })
  }
  const line = t('request.wsDetail.controlFrame', { type: message.type.toUpperCase(), size: message.size })
  const text = payloadText.value
  return text && isPrintableText(text) ? `${line}\n${text}` : line
})

const prettyContent = computed(() => {
  const message = props.selectedMessage
  if (!message || message.type === 'close') return rawContent.value
  const text = payloadText.value
  if (text === null || text.length === 0) return rawContent.value
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return rawContent.value
  }
})

const hexBytes = computed(() => {
  const message = props.selectedMessage
  if (!message) return null
  return payloadBytes.value
})

const onSearchResults = (payload: { count: number; currentIndex: number }) => {
  resultCount.value = payload.count
  currentIndex.value = payload.currentIndex
}

const activeViewRef = () => (effectiveView.value === 'hex' ? hexViewRef.value : textViewRef.value)

const handleFindNext = () => {
  activeViewRef()?.findNext()
}

const handleFindPrev = () => {
  activeViewRef()?.findPrevious()
}

const downloadBinary = async () => {
  const message = props.selectedMessage
  if (!message) return
  const bytes = payloadBytes.value
  if (!bytes) return
  await downloadBytes({ data: bytes, filename: `ws-frame-${message.id}.bin` })
}
</script>

<style scoped>
.websocket-message-detail {
  @apply h-full flex flex-col bg-white;
}

.no-selection {
  @apply h-full flex flex-col items-center justify-center text-center;
}

.message-detail-content {
  @apply h-full flex flex-col;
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
