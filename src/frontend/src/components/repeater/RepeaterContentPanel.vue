<!--
  重放器内容面板 - 重构后的组件
  使用模块化的小组件替代原来的983行大文件
-->
<template>
  <div class="repeater-content-panel">
    <div class="request-details">
      <RepeaterToolbar
        :has-request="Boolean(selectedRequest)"
        :is-replaying="isReplaying"
        :view-mode="viewMode"
        @send-request="handleSendRequest"
        @cancel-request="handleCancelRequest"
        @font-settings="handleFontSettings"
        @view-mode-change="handleViewModeChange"
      />

      <HttpMessageViewer
        :request="selectedRequest ?? null"
        :response="visibleResponse"
        :view-mode="viewMode"
        :font-settings="fontSettings"
        show-send-to-intruder
        show-session-apply
        @copy="handleCopy"
        @download="handleDownload"
        @open-font-settings="showFontSettings = true"
        @apply-session="openSessionPicker"
        @session-menu="openSessionMenu"
        @update-request-bytes="handleRequestBytes"
        @update-response-bytes="handleResponseBytes"
      />
    </div>

    <!-- 替换请求：会话选择弹窗（工具栏按钮） -->
    <SessionPickerDialog
      v-model="sessionPickerOpen"
      :sessions="sessionPickerSessions"
      @pick="applySession"
    />

    <!-- 会话管理：请求报文右键菜单 + 导入/更新弹窗 -->
    <SessionContextMenu
      :show="sessionMenuOpen"
      :x="sessionMenuX"
      :y="sessionMenuY"
      :sessions="sessionPickerSessions"
      @pick="applySession"
      @switch="switchSession"
      @deactivate="deactivateSession"
      @import="openSessionImport"
      @update="openSessionUpdate"
      @collect="collectSessionFields"
      @close="closeSessionMenu"
    />
    <SessionParseDialog v-model="sessionParseOpen" :initial-raw="sessionMenuRaw" />
    <SessionUpdateDialog
      v-model="sessionUpdateOpen"
      :session-id="sessionUpdateId"
      :initial-raw="sessionMenuRaw"
    />
    
    <!-- 字体设置弹窗 -->
    <FontSettingsDialog
      v-if="showFontSettings"
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="handleFontUpdate"
      @close="showFontSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { i18n } from '@/i18n'
import { computed, ref, watch } from 'vue'
import RepeaterToolbar from './RepeaterToolbar.vue'
import HttpMessageViewer from './HttpMessageViewer.vue'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import SessionPickerDialog from '../session/SessionPickerDialog.vue'
import SessionContextMenu from '../session/SessionContextMenu.vue'
import SessionParseDialog from '../session/SessionParseDialog.vue'
import SessionUpdateDialog from '../session/SessionUpdateDialog.vue'
import { useSessionReplace } from './composables/useSessionReplace'
import type { RequestItem } from '../../services/api'
import { ipcApiService } from '../../services/api/ipcApiService'
import { decodeResponseBody } from '../../utils/encoding'
import { parseMessageBytes } from './composables/messageBytes'
import { useReplayStream } from './composables/useReplayStream'
import { useMessageTransfer } from '../../composables/useMessageTransfer'
import { snapshotCodeFont } from '@/stores/codeFont'

const { copyText, downloadText } = useMessageTransfer()

// Props
interface Props {
  selectedRequest?: RequestItem | null
  selectedResponse?: any | null
  selectionVersion?: number
}

const props = defineProps<Props>()

// Emits
interface Emits {
  (e: 'replay-completed', result: any): void
  (e: 'update-request', request: RequestItem): void
}

const emit = defineEmits<Emits>()

// 状态
const isReplaying = ref(false)
const viewMode = ref<'tabs' | 'vertical' | 'horizontal'>('tabs')
const showFontSettings = ref(false)
const currentResponse = ref<RequestItem | null>(null)
// 重放结果优先于历史原始响应
const visibleResponse = computed(() => currentResponse.value || props.selectedResponse || null)

const { start: startReplayStream, cancel: cancelReplayStream } = useReplayStream(
  currentResponse,
  (value) => { isReplaying.value = value }
)

watch(() => props.selectionVersion, () => {
  currentResponse.value = null
  cancelReplayStream()
})

const fontSettings = ref(snapshotCodeFont())

// 事件处理
const handleSendRequest = async () => {
  if (!props.selectedRequest || isReplaying.value) return
  
  isReplaying.value = true
  try {
    console.log('发送请求:', props.selectedRequest)
    
    // 调用实际的API发送请求
    const replayConfig = {
      timeout: 30000,
      followRedirects: true,
      validateCertificates: false
    }
    
    const result = await ipcApiService.replayRequestWithConfig(props.selectedRequest, replayConfig)

    // 流式响应：命令仅返回响应头，正文经事件增量推送（见 handleStreamChunk）
    if (result && result.streaming) {
      startReplayStream(String(result.streamId))
      currentResponse.value = {
        ...props.selectedRequest,
        statusCode: result.statusCode || 0,
        responseHeaders: result.headers || {},
        responseBody: ''
      }
      emit('replay-completed', result)
      return
    }

    // 更新响应数据
    if (result && result.response) {
      const responseHeaders = result.response.headers || {}
      const contentType = responseHeaders['content-type'] || responseHeaders['Content-Type'] || ''
      const rawBody = result.response.body || result.response.data || ''
      
      console.log('重放器响应数据处理:', {
        contentType,
        rawBodyType: typeof rawBody,
        rawBodyLength: rawBody?.length,
        isBase64: /^[A-Za-z0-9+/]*={0,2}$/.test(String(rawBody).trim()),
        preview: String(rawBody).substring(0, 100)
      })
      
      currentResponse.value = {
        ...props.selectedRequest,
        statusCode: result.response.statusCode || result.response.status,
        responseHeaders: responseHeaders,
        responseBody: decodeResponseBody(rawBody, contentType)
      }
    }
    
    // 触发历史记录更新事件
    emit('replay-completed', result)
    
  } catch (error) {
    console.error('发送请求失败:', error)
    // 显示错误响应
    currentResponse.value = {
      ...props.selectedRequest,
      statusCode: 0,
      responseHeaders: {},
      responseBody: i18n.global.t('repeater.sendErr', { msg: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    isReplaying.value = false
  }
}

const handleCancelRequest = () => {
  isReplaying.value = false
}

defineExpose({ replay: handleSendRequest })

const handleFontSettings = () => {
  showFontSettings.value = true
}

const handleViewModeChange = (mode: 'tabs' | 'vertical' | 'horizontal') => {
  viewMode.value = mode
}

const handleFontUpdate = (settings: typeof fontSettings.value) => {
  fontSettings.value = { ...settings }
}

const handleRequestBytes = (bytes: Uint8Array) => {
  if (!props.selectedRequest) return
  const updated = parseMessageBytes(props.selectedRequest, 'request', bytes)
  if (updated) emit('update-request', updated)
}

// 工具栏「替换请求」按钮 + 请求报文右键「会话管理」菜单
const {
  pickerOpen: sessionPickerOpen,
  sessions: sessionPickerSessions,
  open: openSessionPicker,
  apply: applySession,
  menuOpen: sessionMenuOpen,
  menuX: sessionMenuX,
  menuY: sessionMenuY,
  openContextMenu: openSessionMenu,
  closeContextMenu: closeSessionMenu,
  parseOpen: sessionParseOpen,
  updateOpen: sessionUpdateOpen,
  menuRaw: sessionMenuRaw,
  updateSessionId: sessionUpdateId,
  openImport: openSessionImport,
  openUpdate: openSessionUpdate,
  switchTo: switchSession,
  deactivate: deactivateSession,
  collect: collectSessionFields
} = useSessionReplace({
  getRequest: () => props.selectedRequest ?? null,
  onApplied: (request) => emit('update-request', request)
})

const handleResponseBytes = (bytes: Uint8Array) => {
  const response = visibleResponse.value as RequestItem | null
  if (!response) return
  const updated = parseMessageBytes(response, 'response', bytes)
  if (updated) currentResponse.value = updated
}

const handleCopy = async (data: { type: string, content: string }) => {
  try {
    await copyText(data.content)
    // TODO: 显示成功提示
    console.log(`${data.type} 内容已复制到剪贴板`)
  } catch (error) {
    console.error('复制失败:', error)
  }
}

const handleDownload = async (data: { type: string, content: string, filename: string }) => {
  await downloadText({ content: data.content, filename: data.filename })
}
</script>

<style scoped>
.repeater-content-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
  border-radius: 0.5rem;
  overflow: hidden;
}

.request-details {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.request-details :deep(.repeater-toolbar) {
  flex-shrink: 0;
}

.request-details :deep(.http-message-viewer) {
  flex: 1;
  min-height: 0;
  height: auto;
}
</style>