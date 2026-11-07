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
        <span class="url" :title="message ? message.host + message.path : ''">
          {{ message ? message.host + message.path : '未选择请求' }}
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
          title="发送到重放"
          aria-label="发送到重放"
        >
          <RiSendPlaneLine size="14" />
        </button>
        <button
          v-if="showSendToIntruder && type === 'request'"
          class="action-btn"
          :disabled="!message"
          @click="sendToIntruder"
          title="发送到入侵器"
          aria-label="发送到入侵器"
        >
          <RiCrosshairLine size="14" />
        </button>
        <button
          class="action-btn"
          :disabled="!message"
          @click="sendToDecoder"
          title="发送到编解码器"
          aria-label="发送到编解码器"
        >
          <RiBracesLine size="14" />
        </button>
        <GDropdown placement="bottom-end" :disabled="captureDisabled">
          <template #trigger>
            <button
              class="action-btn"
              :disabled="captureDisabled"
              :title="isRender ? '渲染视图不支持截图' : '截图报文可视区'"
              aria-label="截图报文可视区"
            >
              <RiScreenshotLine size="14" />
            </button>
          </template>
          <GDropdownItem :disabled="captureDisabled" @click="saveScreenshot">
            另存为 PNG
          </GDropdownItem>
          <GDropdownItem :disabled="captureDisabled" @click="copyScreenshot">
            复制到剪贴板
          </GDropdownItem>
        </GDropdown>
        <button
          class="action-btn"
          :class="{ active: showLineNumbers }"
          :disabled="!message || isRender"
          @click="showLineNumbers = !showLineNumbers"
          title="显示/隐藏行号"
          aria-label="显示/隐藏行号"
        >
          <RiListOrdered size="14" />
        </button>
        <button
          class="action-btn"
          @click="emit('open-font-settings')"
          title="字体设置"
          aria-label="字体设置"
        >
          <RiQuillPenLine size="14" />
        </button>
        <button
          class="action-btn"
          :disabled="!message"
          @click="copyContent"
          title="复制"
          aria-label="复制"
        >
          <RiFileCopyLine size="14" />
        </button>
        <button
          class="action-btn"
          :disabled="!message"
          @click="downloadContent"
          title="下载"
          aria-label="下载"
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

    <!-- 报文体 -->
    <div ref="messageBodyRef" class="message-body">
      <template v-if="message">
        <HttpRawView
          v-if="displayMode === 'raw'"
          ref="textViewRef"
          :content="generateContent()"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
        />
        <HttpPrettyView
          v-else-if="displayMode === 'pretty'"
          ref="textViewRef"
          :raw-content="generateContent()"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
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
        <p class="empty-title">{{ type === 'request' ? '暂无请求数据' : '暂无响应数据' }}</p>
        <p class="empty-hint">
          {{ type === 'request' ? '在左侧请求列表中选择一条请求查看完整报文' : '该请求暂时没有响应数据' }}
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
      @open-font-settings="emit('open-font-settings')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  RiFileCopyLine, RiDownloadLine, RiListOrdered, RiQuillPenLine, RiFileTextLine, RiInboxLine,
  RiScreenshotLine, RiSendPlaneLine, RiBracesLine, RiCrosshairLine
} from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import { getMethodClass, getStatusClass } from '../../utils/request-utils'
import { decoderStore } from '@/stores/decoder'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { useMessageContent } from './composables/useMessageContent'
import { buildMessageBytes } from './composables/messageBytes'
import { useMessageScreenshot } from './composables/useMessageScreenshot'
import GDropdown from '../ui/feedback/GDropdown.vue'
import GDropdownItem from '../ui/feedback/GDropdownItem.vue'
import HttpHexView from '../views/http/HttpHexView.vue'
import HttpPrettyView from '../views/http/HttpPrettyView.vue'
import HttpRawView from '../views/http/HttpRawView.vue'
import HttpRenderView from '../views/http/HttpRenderView.vue'
import HttpMessageFindBar from './HttpMessageFindBar.vue'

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
  generateContent,
  generateRenderContent
} = useMessageContent(() => props.message, () => props.type)

const rawMessage = computed(() => buildMessageBytes(props.message, props.type))
const showLineNumbers = ref(true)
const searchQuery = ref('')
const searchOptions = ref<SearchOptions>({ regex: false, caseSensitive: false, autoScroll: true })
const resultCount = ref(0)
const currentIndex = ref(0)
const textViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

const isRender = computed(() => props.displayMode === 'render')

const messageBodyRef = ref<HTMLElement | null>(null)
const { capturing, saveScreenshot, copyScreenshot } = useMessageScreenshot(
  () => messageBodyRef.value,
  props.type
)
const captureDisabled = computed(() => !props.message || isRender.value || capturing.value)

const displayTabs = computed<Array<{ value: DisplayMode; label: string }>>(() => {
  const tabs: Array<{ value: DisplayMode; label: string }> = [
    { value: 'raw', label: '原始' },
    { value: 'pretty', label: '美化' },
    { value: 'hex', label: '十六进制' }
  ]
  if (props.type === 'response') {
    tabs.push({ value: 'render', label: '渲染' })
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
</script>

<style scoped src="./HttpMessageSection.styles.css"></style>
