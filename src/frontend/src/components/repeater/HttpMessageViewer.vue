<!--
  HTTP消息查看器组件
  显示请求和响应的详细信息，支持多种视图模式；无数据时仍渲染完整功能界面
-->
<template>
  <div class="http-message-viewer" :class="viewMode">
    <!-- 标签页模式 -->
    <div v-if="viewMode === 'tabs'" class="tab-layout">
      <!-- 标签页导航 -->
      <div class="message-tabs">
        <button 
          class="tab-btn"
          :class="{ active: activeTab === 'request' }"
          @click="setActiveTab('request')"
        >
          <RiSendPlaneLine size="14" />
          {{ t('repeater.msgViewer.request') }}
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
        </button>
        <button 
          class="tab-btn"
          :class="{ active: activeTab === 'response' }"
          @click="setActiveTab('response')"
        >
          <RiDownloadLine size="14" />
          {{ t('repeater.msgViewer.response') }}
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </button>
        <!-- 当前标签页报文的信息与工具入口挂载点 -->
        <div ref="tabExtrasEl" class="tab-extras" />
      </div>
      
      <!-- 消息内容 -->
      <div class="message-content">
        <div v-if="activeTab === 'request'" class="message-section">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-request-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="requestReadonlyValue"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            :show-session-apply="showSessionApply"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="requestManualEntry"
            @copy="handleCopyRequest"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'request' })"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
            @apply-session="emit('apply-session')"
            @session-menu="emit('session-menu', $event)"
          />
        </div>
        
        <div v-if="activeTab === 'response'" class="message-section">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-response-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="responseManualEntry"
            @copy="handleCopyResponse"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'response' })"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>

    <!-- 左右分栏模式 -->
    <div v-else-if="viewMode === 'horizontal'" class="horizontal-layout">
      <div class="pane request-pane" :style="{ width: `${horizontalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>{{ t('repeater.msgViewer.request') }}</span>
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
          <div ref="reqPaneHeaderEl" class="pane-header-extras" />
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-request-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="requestReadonlyValue"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            :show-session-apply="showSessionApply"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="requestManualEntry"
            @copy="handleCopyRequest"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'request' })"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
            @apply-session="emit('apply-session')"
            @session-menu="emit('session-menu', $event)"
          />
        </div>
      </div>
      
      <div 
        class="pane-divider horizontal-divider"
        @mousedown="startHorizontalDrag"
      >
        <div class="divider-handle">
          <RiArrowLeftRightLine size="14" />
        </div>
      </div>

      <div class="pane response-pane" :style="{ width: `${100 - horizontalSplit}%` }">
        <div class="pane-header">
          <RiDownloadLine size="14" />
          <span>{{ t('repeater.msgViewer.response') }}</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
          <div ref="respPaneHeaderEl" class="pane-header-extras" />
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-response-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="responseManualEntry"
            @copy="handleCopyResponse"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'response' })"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>

    <!-- 上下分栏模式 -->
    <div v-else-if="viewMode === 'vertical'" class="vertical-layout">
      <div class="pane request-pane" :style="{ height: `${verticalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>{{ t('repeater.msgViewer.request') }}</span>
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
          <div ref="reqPaneHeaderEl" class="pane-header-extras" />
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-request-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="requestReadonlyValue"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            :show-session-apply="showSessionApply"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="requestManualEntry"
            @copy="handleCopyRequest"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'request' })"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
            @apply-session="emit('apply-session')"
            @session-menu="emit('session-menu', $event)"
          />
        </div>
      </div>
      
      <div 
        class="pane-divider vertical-divider"
        @mousedown="startVerticalDrag"
      >
        <div class="divider-handle">
          <RiArrowUpDownLine size="14" />
        </div>
      </div>

      <div class="pane response-pane" :style="{ height: `${100 - verticalSplit}%` }">
        <div class="pane-header">
          <RiDownloadLine size="14" />
          <span>{{ t('repeater.msgViewer.response') }}</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
          <div ref="respPaneHeaderEl" class="pane-header-extras" />
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="(bytes, meta) => emit('update-response-bytes', bytes, meta)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :allow-manual-pipeline="allowManualPipeline"
            :manual-result="responseManualEntry"
            @copy="handleCopyResponse"
            @context-menu="(pos) => emit('context-menu', { ...pos, side: 'response' })"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, provide, ref, watch } from 'vue'

const { t } = useI18n()
import { RiSendPlaneLine, RiDownloadLine, RiArrowLeftRightLine, RiArrowUpDownLine } from '@remixicon/vue'
import HttpMessageSection from './HttpMessageSection.vue'
import { buildMessageContent } from './composables/useMessageContent'
import { messageHeaderTargetsKey } from './composables/messageHeaderTargets'
import { usePaneSplit } from './composables/usePaneSplit'
import { canPretty } from '../views/http/composables/usePrettyContent'
import type { RequestItem } from '../../services/api'
import { getStatusClass } from '../../utils/request-utils'
import { useManualViewerIntegration } from './composables/useManualViewerIntegration'

type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render' | 'pipeline'

interface Props {
  request: RequestItem | null
  response?: RequestItem | null
  viewMode?: 'tabs' | 'horizontal' | 'vertical'
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  readonly?: boolean
  /** 请求区单独只读控制：未传时跟随 readonly（权限测试请求可编辑/响应只读场景） */
  requestReadonly?: boolean
  /** 只读捕获报文查看入口启用：动态流水线页签与正文右键手动处理（重放/攻击等编辑型查看器不传） */
  allowManualPipeline?: boolean
}

interface Emits {
  (e: 'copy', data: { type: 'request' | 'response', content: string }): void
  (e: 'download', data: { type: 'request' | 'response', content: string, filename: string }): void
  (e: 'open-font-settings'): void
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'apply-session'): void
  (e: 'session-menu', pos: { x: number; y: number }): void
  (e: 'context-menu', pos: { x: number; y: number; side: 'request' | 'response' }): void
  (e: 'update-request-bytes', bytes: Uint8Array, meta?: { textEncoded?: boolean }): void
  (e: 'update-response-bytes', bytes: Uint8Array, meta?: { textEncoded?: boolean }): void
}

const props = withDefaults(defineProps<Props>(), {
  viewMode: 'tabs',
  showSendToRepeater: false,
  showSendToIntruder: false,
  showSessionApply: false,
  readonly: false,
  allowManualPipeline: false
})
const emit = defineEmits<Emits>()

const requestReadonlyValue = computed(() => props.requestReadonly ?? props.readonly)

const activeTab = ref<'request' | 'response'>('request')

// 默认显示模式：内容可美化则默认美化，否则原始；永不默认渲染
const defaultDisplayMode = (
  message: RequestItem | null | undefined,
  type: 'request' | 'response'
): 'raw' | 'pretty' => {
  return canPretty(buildMessageContent(message ?? null, type)) ? 'pretty' : 'raw'
}

const requestDisplayMode = ref<DisplayMode>('raw')
const responseDisplayMode = ref<DisplayMode>('raw')

// 请求切换（ID 变化）时重置页签为默认显示模式；同 ID 详情刷新/本地编辑新对象不重置当前模式
// （包括手动流水线页签），避免异步拉详情或本地编辑把 pipeline 页签冲回原始。
watch(
  () => props.request?.id,
  () => {
    requestDisplayMode.value = defaultDisplayMode(props.request, 'request')
    responseDisplayMode.value = defaultDisplayMode(props.response, 'response')
  },
  { immediate: true }
)

// 同 ID 下响应存在性变化：无响应时 pipeline 回退 raw；响应出现时设默认模式
watch(
  () => [props.request?.id, Boolean(props.response)] as const,
  ([id, hasResponse], previous) => {
    if (!previous || id !== previous[0]) return
    if (!hasResponse) {
      if (responseDisplayMode.value === 'pipeline') responseDisplayMode.value = 'raw'
    } else if (!previous[1]) {
      responseDisplayMode.value = defaultDisplayMode(props.response, 'response')
    }
  },
  { immediate: true }
)

// 手动流水线结果/可见性登记/一次性激活令牌（拆至 composable 控制文件行数）
const { requestManualEntry, responseManualEntry } = useManualViewerIntegration({
  allowManualPipeline: () => props.allowManualPipeline,
  request: () => props.request,
  response: () => props.response,
  activeTab,
  requestDisplayMode,
  responseDisplayMode
})

// 分栏分割比例与拖拽
const { horizontalSplit, verticalSplit, startHorizontalDrag, startVerticalDrag } = usePaneSplit()

// 报文区标题行挂载点：标签页模式共用标签栏尾部，分栏模式各用 pane 标题行
const tabExtrasEl = ref<HTMLElement | null>(null)
const reqPaneHeaderEl = ref<HTMLElement | null>(null)
const respPaneHeaderEl = ref<HTMLElement | null>(null)

provide(messageHeaderTargetsKey, {
  request: computed(() => (props.viewMode === 'tabs' ? tabExtrasEl.value : reqPaneHeaderEl.value)),
  response: computed(() => (props.viewMode === 'tabs' ? tabExtrasEl.value : respPaneHeaderEl.value))
})

const setActiveTab = (tab: 'request' | 'response') => {
  activeTab.value = tab
}

const handleCopyRequest = (content: string) => {
  emit('copy', { type: 'request', content })
}

const handleCopyResponse = (content: string) => {
  emit('copy', { type: 'response', content })
}

const handleDownloadRequest = (content: string, filename: string) => {
  emit('download', { type: 'request', content, filename })
}

const handleDownloadResponse = (content: string, filename: string) => {
  emit('download', { type: 'response', content, filename })
}
</script>

<style scoped src="./HttpMessageViewer.styles.css">.decode-badge {
  @apply ml-2 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600 border border-blue-200;
}
</style>
