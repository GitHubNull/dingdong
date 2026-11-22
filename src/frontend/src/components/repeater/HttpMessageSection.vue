<!--
  HTTP消息部分组件
  显示单个HTTP消息（请求或响应）的详细信息，无数据时保留完整功能界面
-->
<template>
  <div class="http-message-section">
    <!-- 消息头部信息 -->
    <div class="message-header">
      <div class="request-line" v-if="type === 'request'">
        <span class="method" :class="message ? getMethodClass(message.method) : 'method-empty'">
          {{ message ? message.method : '---' }}
        </span>
        <span class="url" :title="requestLineTarget">
          {{ message ? requestLineTarget : t('repeater.msgSection.noSelection') }}
        </span>
        <span class="protocol">HTTP/1.1</span>
      </div>
      <div class="response-line" v-else>
        <span class="protocol">HTTP/1.1</span>
        <span class="status" :class="message ? getStatusClass(message.statusCode) : 'status-empty'">
          {{ message ? `${message.statusCode} ${statusText}` : '---' }}
        </span>
      </div>

      <!-- 操作按钮 -->
      <div class="header-actions">
        <button
          v-if="showSendToRepeater && type === 'request'"
          class="action-btn"
          :disabled="!message"
          @click="message && emit('send-to-repeater', message)"
          :title="t('repeater.msgSection.sendToRepeater')"
          :aria-label="t('repeater.msgSection.sendToRepeater')"
        >
          <RiSendPlaneLine size="14" />
        </button>
        <button v-if="showSendToIntruder && type === 'request'" class="action-btn" :disabled="!message" @click="sendToIntruder" :title="t('repeater.msgSection.sendToIntruder')" :aria-label="t('repeater.msgSection.sendToIntruder')">
          <DdIcon name="dd-intruder" size="14" />
        </button>
        <button class="action-btn" :disabled="!message" @click="sendToDecoder" :title="t('repeater.msgSection.sendToDecoder')" :aria-label="t('repeater.msgSection.sendToDecoder')">
          <RiBracesLine size="14" />
        </button>
        <button class="action-btn" :disabled="!message" @click="sendToComparer" :title="t('repeater.msgSection.sendToComparer')" :aria-label="t('repeater.msgSection.sendToComparer')">
          <RiScalesLine size="14" />
        </button>
        <GDropdown placement="bottom-end" :disabled="captureDisabled">
          <template #trigger>
            <button
              class="action-btn"
              :disabled="captureDisabled"
              :title="isRender ? t('repeater.msgSection.screenshotRender') : t('repeater.msgSection.screenshot')"
              :aria-label="t('repeater.msgSection.screenshot')"
            >
              <RiScreenshotLine size="14" />
            </button>
          </template>
          <GDropdownItem :disabled="captureDisabled" @click="saveScreenshot">
            {{ t('repeater.msgSection.savePng') }}
          </GDropdownItem>
          <GDropdownItem :disabled="captureDisabled" @click="copyScreenshot">
            {{ t('repeater.msgSection.copyClipboard') }}
          </GDropdownItem>
        </GDropdown>
        <HttpMessageViewToggles
          v-model:show-eol="showEol"
          v-model:soft-wrap="softWrap"
          v-model:show-line-numbers="showLineNumbers"
          :text-disabled="!message || isRender || displayMode === 'hex'"
          :line-numbers-disabled="!message || isRender"
        />
        <button
          class="action-btn"
          @click="emit('open-font-settings')"
          :title="t('repeater.msgSection.fontSettings')"
          :aria-label="t('repeater.msgSection.fontSettings')"
        >
          <RiQuillPenLine size="14" />
        </button>
        <button
          class="action-btn"
          :disabled="!message"
          @click="copyContent"
          :title="t('repeater.msgSection.copy')"
          :aria-label="t('repeater.msgSection.copy')"
        >
          <RiFileCopyLine size="14" />
        </button>
        <button
          class="action-btn"
          :disabled="!message"
          @click="downloadContent"
          :title="t('repeater.msgSection.download')"
          :aria-label="t('repeater.msgSection.download')"
        >
          <RiDownloadLine size="14" />
        </button>
      </div>
    </div>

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
    <div ref="messageBodyRef" class="message-body">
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
          @update-bytes="emit('update-bytes', $event)"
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
      <div v-else class="message-empty">
        <RiFileTextLine v-if="type === 'request'" size="40" class="empty-icon" />
        <RiInboxLine v-else size="40" class="empty-icon" />
        <p class="empty-title">{{ type === 'request' ? t('repeater.msgSection.emptyRequest') : t('repeater.msgSection.emptyResponse') }}</p>
        <p class="empty-hint">
          {{ type === 'request' ? t('repeater.msgSection.emptyRequestHint') : t('repeater.msgSection.emptyResponseHint') }}
        </p>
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
import { computed, ref, watch } from 'vue'

const { t } = useI18n()
import {
  RiFileCopyLine, RiDownloadLine, RiQuillPenLine, RiFileTextLine, RiInboxLine,
  RiScreenshotLine, RiSendPlaneLine, RiBracesLine, RiScalesLine
} from '@remixicon/vue'
import { DdIcon } from '@/components/ui/icon'
import type { RequestItem } from '../../services/api'
import { getMethodClass, getStatusClass } from '../../utils/request-utils'
import { isBinaryContentType } from '../../utils/encoding'
import { decoderStore } from '@/stores/decoder'
import { comparerStore } from '@/stores/comparer'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { useMessageContent } from './composables/useMessageContent'
import { buildMessageBytes, parseMessageBytes, textToMessageBytes } from './composables/messageBytes'
import { useMessageScreenshot } from './composables/useMessageScreenshot'
import GDropdown from '../ui/feedback/GDropdown.vue'
import GDropdownItem from '../ui/feedback/GDropdownItem.vue'
import HttpHexView from '../views/http/HttpHexView.vue'
import HttpPrettyView from '../views/http/HttpPrettyView.vue'
import HttpRawView from '../views/http/HttpRawView.vue'
import HttpRenderView from '../views/http/HttpRenderView.vue'
import HttpMessageFindBar from './HttpMessageFindBar.vue'
import HttpMessageViewToggles from './HttpMessageViewToggles.vue'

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
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showSendToRepeater: false,
  showSendToIntruder: false,
  readonly: false
})

const emit = defineEmits<{
  copy: [content: string]
  download: [content: string, filename: string]
  'open-font-settings': []
  'update:displayMode': [mode: DisplayMode]
  'send-to-repeater': [request: RequestItem]
  'update-bytes': [bytes: Uint8Array]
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
  const updated = parseMessageBytes(props.message, props.type, bytes)
  if (!updated) {
    textEditError.value = true
    return
  }
  textEditError.value = false
  emit('update-bytes', bytes)
}

const messageBodyRef = ref<HTMLElement | null>(null)
const { capturing, saveScreenshot, copyScreenshot } = useMessageScreenshot(
  () => messageBodyRef.value,
  props.type
)
const captureDisabled = computed(() => !props.message || isRender.value || capturing.value)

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

const copyContent = () => {
  if (!props.message) return
  emit('copy', generateContent())
}

const sendToDecoder = () => {
  if (!props.message) return
  decoderStore.sendToDecoder(generateContent())
}

const sendToComparer = () => {
  if (!props.message) return
  comparerStore.sendToComparer(generateContent(), { label: props.message.url || props.message.host })
}

const sendToIntruder = () => {
  if (!props.message) return
  void intruderTargetsStore.addTargets([props.message])
}

const downloadContent = () => {
  if (!props.message) return
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  emit('download', generateContent(), `${props.type}-${timestamp}.txt`)
}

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
