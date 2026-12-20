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
        :message="activeMessage"
        :type="type"
        :status-text="statusText"
        :request-line-target="requestLineTarget"
        v-model:show-eol="showEol"
        v-model:soft-wrap="softWrap"
        v-model:show-line-numbers="showLineNumbers"
        :show-send-to-repeater="effectiveShowSendToRepeater"
        :show-send-to-intruder="effectiveShowSendToIntruder"
        :show-session-apply="effectiveShowSessionApply"
        :text-toggles-disabled="!activeMessage || isRender || viewMode === 'hex'"
        :line-numbers-disabled="!activeMessage || isRender"
        :shot-disabled="captureDisabled"
        @action="onToolsAction"
      />
    </Teleport>
    <HttpMessageSectionHeader
      v-else
      :message="activeMessage"
      :type="type"
      :status-text="statusText"
      :request-line-target="requestLineTarget"
      v-model:show-eol="showEol"
      v-model:soft-wrap="softWrap"
      v-model:show-line-numbers="showLineNumbers"
      :show-send-to-repeater="effectiveShowSendToRepeater"
      :show-send-to-intruder="effectiveShowSendToIntruder"
      :show-session-apply="effectiveShowSessionApply"
      :text-toggles-disabled="!activeMessage || isRender || viewMode === 'hex'"
      :line-numbers-disabled="!activeMessage || isRender"
      :shot-disabled="captureDisabled"
      @action="onToolsAction"
    />

    <!-- 显示模式标签页（pipeline 页签仅在当前侧有成功手动结果时动态追加到最后） -->
    <div class="display-tabs">
      <button
        v-for="tab in displayTabs"
        :key="tab.value"
        class="display-tab"
        :class="{ active: viewMode === tab.value }"
        @click="emit('update:displayMode', tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- 手动流水线结果横幅（图名/耗时/状态/清除/发送到重放） -->
    <PipelineResultBanner
      v-if="viewMode === 'pipeline' && manualResult && message"
      :type="type"
      :entry="manualResult"
      :source="message"
    />

    <div v-if="editNotice" class="edit-notice" :class="{ error: textEditError }">
      {{ editNotice }}
    </div>

    <!-- 报文体 -->
    <div ref="messageBodyRef" class="message-body" @contextmenu="onBodyContextMenu">
      <template v-if="message">
        <HttpRawView
          v-if="viewMode === 'raw'"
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
          v-else-if="viewMode === 'pretty'"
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
          v-else-if="viewMode === 'hex'"
          ref="textViewRef"
          :content="generateContent()"
          :bytes="rawMessage.bytes"
          :editable="!effectiveReadonly"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
          @update-bytes="emit('update-bytes', $event, { textEncoded: false })"
        />
        <!-- 手动流水线页签：显式只读文本分支（复用原始文本视图，展示合成报文） -->
        <HttpRawView
          v-else-if="viewMode === 'pipeline'"
          ref="textViewRef"
          :content="generateContent()"
          :font-settings="fontSettings"
          :show-line-numbers="showLineNumbers"
          :soft-wrap="softWrap"
          :show-eol="showEol"
          :editable="false"
          :search-query="searchQuery"
          :search-options="searchOptions"
          @search-results="onSearchResults"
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

    <!-- 正文右键手动流水线菜单 -->
    <div
      v-if="manualMenu.open"
      class="manual-body-menu"
      :style="{ left: `${manualMenu.x}px`, top: `${manualMenu.y}px` }"
      role="menu"
      @click.stop
    >
      <button type="button" class="manual-body-menu__item" role="menuitem" @click="onManualMenuPick">
        <RiFlowChart size="14" />
        <span>
          {{
            type === 'request'
              ? t('pipeline.manual.contextMenu.request')
              : t('pipeline.manual.contextMenu.response')
          }}
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, inject, ref, watch } from 'vue'
import { RiFlowChart } from '@remixicon/vue'

const { t } = useI18n()
import GEmpty from '@/components/ui/display/GEmpty.vue'
import type { RequestItem } from '../../services/api'
import { isBinaryContentType } from '../../utils/encoding'
import { useMessageContent } from './composables/useMessageContent'
import { buildMessageBytes, parseMessageBytes, textToMessageBytes } from './composables/messageBytes'
import { useMessageTools } from './composables/useMessageTools'
import { messageHeaderTargetsKey } from './composables/messageHeaderTargets'
import {
  useManualSectionView,
  type SectionDisplayMode as DisplayMode
} from './composables/useManualSectionView'
import type { ManualResultEntry } from '@/stores/pipelineManual'
import PipelineResultBanner from '@/components/pipeline/manual/PipelineResultBanner.vue'
import HttpHexView from '../views/http/HttpHexView.vue'
import HttpPrettyView from '../views/http/HttpPrettyView.vue'
import HttpRawView from '../views/http/HttpRawView.vue'
import HttpRenderView from '../views/http/HttpRenderView.vue'
import HttpMessageFindBar from './HttpMessageFindBar.vue'
import HttpMessageSectionHeader from './HttpMessageSectionHeader.vue'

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
  /** 只读捕获报文查看入口启用：允许正文右键手动流水线与动态流水线页签 */
  allowManualPipeline?: boolean
  /** 当前请求当前侧的成功手动处理结果（仅 ok=true 时写入 store） */
  manualResult?: ManualResultEntry | null
}

const props = withDefaults(defineProps<Props>(), {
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
  'update:displayMode': [mode: DisplayMode]
  'send-to-repeater': [request: RequestItem]
  'apply-session': []
  'session-menu': [pos: { x: number; y: number }]
  'update-bytes': [bytes: Uint8Array, meta?: { textEncoded?: boolean }]
  'manual-run': []
}>()

const {
  viewMode,
  activeMessage,
  effectiveReadonly,
  effectiveShowSendToRepeater,
  effectiveShowSendToIntruder,
  effectiveShowSessionApply,
  suppressedTools,
  manualMenu,
  onBodyContextMenu: handleManualContextMenu,
  onManualMenuPick,
  setSessionMenuEmitter,
  displayTabs
} = useManualSectionView({
  props,
  emitDisplayMode: (mode) => emit('update:displayMode', mode),
  emitManualRun: () => emit('manual-run')
})
setSessionMenuEmitter((event) => emit('session-menu', { x: event.clientX, y: event.clientY }))
const onBodyContextMenu = (event: MouseEvent) => handleManualContextMenu(event)

const {
  renderHeaders,
  bodyContent,
  contentType,
  statusText,
  requestLineTarget,
  generateContent,
  generateRenderContent
} = useMessageContent(() => activeMessage.value, () => props.type)

const headerTargets = inject(messageHeaderTargetsKey, null)
const headerTarget = computed(() => headerTargets?.[props.type].value ?? null)

const rawMessage = computed(() => buildMessageBytes(activeMessage.value, props.type))
const showLineNumbers = ref(true)
const softWrap = ref(true)
const showEol = ref(false)
const textEditError = ref(false)
const searchQuery = ref('')
const searchOptions = ref<SearchOptions>({ regex: false, caseSensitive: false, autoScroll: true })
const resultCount = ref(0)
const currentIndex = ref(0)
const textViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

const isRender = computed(() => viewMode.value === 'render')

const editBlockReason = computed<'binary' | 'encoded' | null>(() => {
  if (effectiveReadonly.value || !activeMessage.value) return null
  const message = activeMessage.value
  const headers = props.type === 'request' ? message.headers : message.responseHeaders
  const encoding = Object.entries(headers || {})
    .find(([key]) => key.toLowerCase() === 'content-encoding')?.[1]
  const body = props.type === 'request' ? message.requestBody : message.responseBody
  const rawBase64 = props.type === 'request'
    ? message.requestBodyBase64
    : message.responseBodyBase64
  if (!body && !rawBase64) return null
  if (encoding && String(encoding).toLowerCase() !== 'identity') return 'encoded'
  if (isBinaryContentType(contentType.value)) return 'binary'
  return null
})

const canEditText = computed(() => !effectiveReadonly.value && !editBlockReason.value)

const editNotice = computed(() => {
  if (effectiveReadonly.value || !activeMessage.value) return ''
  if (viewMode.value === 'hex' || isRender.value) return ''
  if (textEditError.value) return t('repeater.msgSection.editorInvalid')
  if (editBlockReason.value === 'encoded') return t('repeater.msgSection.editBlockedEncoded')
  if (editBlockReason.value === 'binary') return t('repeater.msgSection.editBlockedBinary')
  return ''
})

const handleTextEdited = (text: string) => {
  const source = activeMessage.value
  if (!source || !canEditText.value) return
  const bytes = textToMessageBytes(text)
  const updated = parseMessageBytes(source, props.type, bytes, { textEncoded: true })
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
  message: () => activeMessage.value,
  type: props.type,
  displayMode: () => viewMode.value,
  suppressedTools: () => suppressedTools.value,
  fontSettings: () => props.fontSettings,
  isRender,
  showLineNumbers,
  softWrap,
  showEol,
  generateContent,
  emit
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
