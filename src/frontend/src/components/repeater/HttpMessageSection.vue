<!--
  HTTP消息部分组件
  显示单个HTTP消息（请求或响应）的详细信息，无数据时保留完整功能界面
-->
<template>
  <div class="http-message-section">
    <!-- 消息头部：有宿主标题行挂载点时挂进去，否则原地渲染 -->
    <Teleport v-if="headerTarget" :to="headerTarget">
      <HttpMessageSectionHeader
        in-title
        :message="message"
        :type="type"
        :status-text="statusText"
        :request-line-target="requestLineTarget"
        v-model:show-eol="showEol"
        v-model:soft-wrap="softWrap"
        v-model:show-line-numbers="showLineNumbers"
        :show-send-to-repeater="showSendToRepeater"
        :show-send-to-intruder="showSendToIntruder"
        :show-session-apply="showSessionApply"
        :text-toggles-disabled="!message || isRender || displayMode === 'hex'"
        :line-numbers-disabled="!message || isRender"
        :shot-disabled="captureDisabled"
        @action="onToolsAction"
      />
    </Teleport>
    <HttpMessageSectionHeader
      v-else
      :message="message"
      :type="type"
      :status-text="statusText"
      :request-line-target="requestLineTarget"
      v-model:show-eol="showEol"
      v-model:soft-wrap="softWrap"
      v-model:show-line-numbers="showLineNumbers"
      :show-send-to-repeater="showSendToRepeater"
      :show-send-to-intruder="showSendToIntruder"
      :show-session-apply="showSessionApply"
      :text-toggles-disabled="!message || isRender || displayMode === 'hex'"
      :line-numbers-disabled="!message || isRender"
      :shot-disabled="captureDisabled"
      @action="onToolsAction"
    />

    <!-- 显示模式标签页 -->
    <div class="display-tabs">
      <button
        v-for="tab in displayTabs"
        :key="tab.value"
        class="display-tab"
        :class="{ active: displayMode === tab.value }"
        @click="emit('update:displayMode', tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="editNotice" class="edit-notice" :class="{ error: textEditError }">
      {{ editNotice }}
    </div>

    <!-- 报文体 -->
    <div ref="messageBodyRef" class="message-body" @contextmenu="onBodyContextMenu">
      <template v-if="message">
        <HttpRawView
          v-if="displayMode === 'raw'"
          ref="textViewRef"
          :content="generateContent()"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :soft-wrap="softWrap"
          :show-eol="showEol"
          :editable="canEditText"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
          @update-text="handleTextEdited"
        />
        <HttpPrettyView
          v-else-if="displayMode === 'pretty'"
          ref="textViewRef"
          :raw-content="generateContent()"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :soft-wrap="softWrap"
          :show-eol="showEol"
          :editable="canEditText"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
          @update-text="handleTextEdited"
        />
        <HttpHexView
          v-else-if="displayMode === 'hex'"
          ref="textViewRef"
          :content="generateContent()"
          :bytes="rawMessage.bytes"
          :editable="!readonly"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
          @update-bytes="emit('update-bytes', $event, { textEncoded: false })"
        />
        <HttpRenderView
          v-else
          :content="generateRenderContent()"
          :raw-body="bodyContent"
          :content-type="contentType"
          :headers="renderHeaders"
          :is-request="type === 'request'"
          :font-settings="fontSettings"
        />
      </template>
      <div v-else class="flex h-full items-center justify-center">
        <GEmpty>
          <template #description>
            <p class="empty-title">{{ type === 'request' ? t('repeater.msgSection.emptyRequest') : t('repeater.msgSection.emptyResponse') }}</p>
            <p class="empty-hint">
              {{ type === 'request' ? t('repeater.msgSection.emptyRequestHint') : t('repeater.msgSection.emptyResponseHint') }}
            </p>
          </template>
        </GEmpty>
      </div>
    </div>

    <!-- 底部搜索栏 -->
    <HttpMessageFindBar
      v-model="searchQuery"
      :options="searchOptions"
      :result-count="resultCount"
      :current-index="currentIndex"
      :disabled="isRender"
      @update:options="searchOptions = $event"
      @prev="onPrev"
      @next="onNext"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, inject, ref, watch } from 'vue'

const { t } = useI18n()
import GEmpty from '@/components/ui/display/GEmpty.vue'
import type { RequestItem } from '../../services/api'
import { isBinaryContentType } from '../../utils/encoding'
import { useMessageContent } from './composables/useMessageContent'
import { buildMessageBytes, parseMessageBytes, textToMessageBytes } from './composables/messageBytes'
import { useMessageTools } from './composables/useMessageTools'
import { messageHeaderTargetsKey } from './composables/messageHeaderTargets'
import HttpHexView from '../views/http/HttpHexView.vue'
import HttpPrettyView from '../views/http/HttpPrettyView.vue'
import HttpRawView from '../views/http/HttpRawView.vue'
import HttpRenderView from '../views/http/HttpRenderView.vue'
import HttpMessageFindBar from './HttpMessageFindBar.vue'
import HttpMessageSectionHeader from './HttpMessageSectionHeader.vue'

type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render'

interface SearchOptions {
  regex: boolean
  caseSensitive: boolean
  autoScroll: boolean
}

interface SearchResults {
  count: number
  currentIndex: number
}

interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

interface Props {
  message: RequestItem | null
  type: 'request' | 'response'
  displayMode: DisplayMode
  fontSettings: FontSettings
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showSendToRepeater: false,
  showSendToIntruder: false,
  showSessionApply: false,
  readonly: false
})

const emit = defineEmits<{
  copy: [content: string]
  download: [content: string, filename: string]
  'open-font-settings': []
  'update:displayMode': [mode: DisplayMode]
  'send-to-repeater': [request: RequestItem]
  'apply-session': []
  'session-menu': [pos: { x: number; y: number }]
  'update-bytes': [bytes: Uint8Array, meta?: { textEncoded?: boolean }]
}>()

const {
  renderHeaders,
  bodyContent,
  contentType,
  statusText,
  requestLineTarget,
  generateContent,
  generateRenderContent
} = useMessageContent(() => props.message, () => props.type)

const headerTargets = inject(messageHeaderTargetsKey, null)
const headerTarget = computed(() => headerTargets?.[props.type].value ?? null)

const rawMessage = computed(() => buildMessageBytes(props.message, props.type))
const showLineNumbers = ref(true)
const softWrap = ref(true)
const showEol = ref(false)
const textEditError = ref(false)
const searchQuery = ref('')
const searchOptions = ref<SearchOptions>({ regex: false, caseSensitive: false, autoScroll: true })
const resultCount = ref(0)
const currentIndex = ref(0)
const textViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

const isRender = computed(() => props.displayMode === 'render')

// 报文体右键「会话管理」菜单：仅重放器请求区（showSessionApply）接管原生菜单
const onBodyContextMenu = (event: MouseEvent) => {
  if (!props.showSessionApply || !props.message) return
  event.preventDefault()
  emit('session-menu', { x: event.clientX, y: event.clientY })
}

const editBlockReason = computed<'binary' | 'encoded' | null>(() => {
  if (props.readonly || !props.message) return null
  const headers = props.type === 'request'
    ? props.message.headers
    : props.message.responseHeaders
  const encoding = Object.entries(headers || {})
    .find(([key]) => key.toLowerCase() === 'content-encoding')?.[1]
  const body = props.type === 'request' ? props.message.requestBody : props.message.responseBody
  const rawBase64 = props.type === 'request'
    ? props.message.requestBodyBase64
    : props.message.responseBodyBase64
  if (!body && !rawBase64) return null
  if (encoding && String(encoding).toLowerCase() !== 'identity') return 'encoded'
  if (isBinaryContentType(contentType.value)) return 'binary'
  return null
})

const canEditText = computed(() => !props.readonly && !editBlockReason.value)

const editNotice = computed(() => {
  if (props.readonly || !props.message) return ''
  if (props.displayMode === 'hex' || isRender.value) return ''
  if (textEditError.value) return t('repeater.msgSection.editorInvalid')
  if (editBlockReason.value === 'encoded') return t('repeater.msgSection.editBlockedEncoded')
  if (editBlockReason.value === 'binary') return t('repeater.msgSection.editBlockedBinary')
  return ''
})

const handleTextEdited = (text: string) => {
  if (!props.message || !canEditText.value) return
  const bytes = textToMessageBytes(text)
  const updated = parseMessageBytes(props.message, props.type, bytes, { textEncoded: true })
  if (!updated) {
    textEditError.value = true
    return
  }
  textEditError.value = false
  emit('update-bytes', bytes, { textEncoded: true })
}

const messageBodyRef = ref<HTMLElement | null>(null)
const { captureDisabled, onToolsAction } = useMessageTools({
  getTarget: () => messageBodyRef.value,
  message: () => props.message,
  type: props.type,
  displayMode: () => props.displayMode,
  fontSettings: () => props.fontSettings,
  isRender,
  showLineNumbers,
  softWrap,
  showEol,
  generateContent,
  emit
})

const displayTabs = computed<Array<{ value: DisplayMode; label: string }>>(() => {
  const tabs: Array<{ value: DisplayMode; label: string }> = [
    { value: 'raw', label: t('repeater.msgViewer.viewRaw') },
    { value: 'pretty', label: t('repeater.msgViewer.viewPretty') },
    { value: 'hex', label: t('repeater.msgViewer.viewHex') }
  ]
  if (props.type === 'response') {
    tabs.push({ value: 'render', label: t('repeater.msgViewer.viewRender') })
  }
  return tabs
})

const onSearchResults = (payload: SearchResults) => {
  resultCount.value = payload.count
  currentIndex.value = payload.currentIndex
}

const onPrev = () => textViewRef.value?.findPrevious()
const onNext = () => textViewRef.value?.findNext()

watch(isRender, (render) => {
  if (render) {
    resultCount.value = 0
    currentIndex.value = 0
  }
})

watch(() => [props.message?.id, props.type, props.displayMode], () => {
  textEditError.value = false
})
</script>

<style scoped src="./HttpMessageSection.styles.css"></style>
