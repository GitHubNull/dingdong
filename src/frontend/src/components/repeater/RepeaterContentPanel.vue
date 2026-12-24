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
        @view-mode-change="handleViewModeChange"
      />

      <RepeaterBindingBar
        v-if="manualBinding"
        :binding="manualBinding"
        @change="changeManualBinding"
        @unbind="unbindManualRequest"
      />
      <div v-if="blockedNotice" class="repeater-blocked-notice" role="alert">
        <div class="repeater-blocked-notice__body">
          <strong>{{ t('repeater.blocked.title') }}</strong>
          <span class="repeater-blocked-notice__reason">{{ blockedText }}</span>
        </div>
        <GButton variant="toolbar" size="xs" @click="clearBlockedNotice()">
          {{ t('repeater.blocked.dismiss') }}
        </GButton>
      </div>

      <HttpMessageViewer
        :request="selectedRequest ?? null"
        :response="visibleResponse"
        :view-mode="viewMode"
        :highlight-key="selectedRequest ? `repeater:${selectedRequest.id}` : null"
        :font-settings="fontSettings"
        :show-send-to-intruder="!hasManualBinding"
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
      @codec="handleCodecMenu"
      @path-filter="handlePathFilterMenu"
      @close="closeSessionMenu"
    />

    <!-- 编解码结果与 JSON/XML 路径筛选弹窗（库组件，自定义菜单模式下的查看器扩展） -->
    <HttpViewerExtras ref="viewerExtrasRef" />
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
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import RepeaterToolbar from './RepeaterToolbar.vue'
import HttpMessageViewer from './HttpMessageViewer.vue'
import RepeaterBindingBar from './RepeaterBindingBar.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import SessionPickerDialog from '../session/SessionPickerDialog.vue'
import SessionContextMenu from '../session/SessionContextMenu.vue'
import HttpViewerExtras from '@/components/repeater/HttpViewerExtras.vue'
import { buildMessageContent } from '@/components/repeater/composables/useMessageContent'
import { contentTypeOf } from '@/components/repeater/composables/viewerAdapters'
import { toast } from '@/composables/useToast'
import { sniffContentType } from 'dingdong-ui/components/display/httpUtils/httpSniff.ts'
import { splitHeadBody } from 'dingdong-ui/components/display/httpUtils/httpTokenizer.ts'
import SessionParseDialog from '../session/SessionParseDialog.vue'
import SessionUpdateDialog from '../session/SessionUpdateDialog.vue'
import { useSessionReplace } from './composables/useSessionReplace'
import type { RequestItem } from '../../services/api'
import { useRepeaterManualBinding } from './composables/useRepeaterManualBinding'
import { useRepeaterReplay } from './composables/useRepeaterReplay'
import { parseMessageBytes } from './composables/messageBytes'
import { useReplayStream } from './composables/useReplayStream'
import { useMessageTransfer } from '../../composables/useMessageTransfer'
import { snapshotCodeFont } from '@/stores/codeFont'

const { t } = useI18n()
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

const {
  manualBinding,
  hasManualBinding,
  blockedNotice,
  blockedText,
  clearBlockedNotice,
  handleReplayError,
  changeManualBinding,
  unbindManualRequest
} = useRepeaterManualBinding({
  request: () => props.selectedRequest,
  emitUpdateRequest: (request) => emit('update-request', request)
})

const { start: startReplayStream, cancel: cancelReplayStream } = useReplayStream(
  currentResponse,
  (value) => { isReplaying.value = value }
)

watch(() => props.selectionVersion, () => {
  currentResponse.value = null
  clearBlockedNotice()
  cancelReplayStream()
})

const fontSettings = ref(snapshotCodeFont())

const { handleSendRequest } = useRepeaterReplay({
  getRequest: () => props.selectedRequest,
  isReplaying,
  currentResponse,
  startStream: startReplayStream,
  clearBlockedNotice,
  handleReplayError,
  emitCompleted: (result) => emit('replay-completed', result)
})

const handleCancelRequest = () => {
  isReplaying.value = false
}

defineExpose({ replay: handleSendRequest })

const handleViewModeChange = (mode: 'tabs' | 'vertical' | 'horizontal') => {
  viewMode.value = mode
}

const handleFontUpdate = (settings: typeof fontSettings.value) => {
  fontSettings.value = { ...settings }
}

// 编解码/路径筛选：自定义菜单模式下库径向菜单禁用，改由应用菜单驱动同一套库弹窗
const viewerExtrasRef = ref<InstanceType<typeof HttpViewerExtras>>()

function handleCodecMenu(payload: { kind: string; direction: 'encode' | 'decode' }): void {
  viewerExtrasRef.value?.openCodec(
    payload.kind as Parameters<NonNullable<typeof viewerExtrasRef.value>['openCodec']>[0],
    payload.direction
  )
}

function handlePathFilterMenu(): void {
  if (!props.selectedRequest) return
  const full = buildMessageContent(props.selectedRequest, 'request')
  const sniffed = sniffContentType(full, contentTypeOf(props.selectedRequest, 'request'))
  if (sniffed.type !== 'json' && sniffed.type !== 'xml') {
    toast.warning(t('request.contextMenu.pathFilterUnsupported'))
    return
  }
  viewerExtrasRef.value?.openPathFilter(sniffed.type, splitHeadBody(full).body)
}

const handleRequestBytes = (bytes: Uint8Array, meta?: { textEncoded?: boolean }) => {
  if (!props.selectedRequest) return
  const updated = parseMessageBytes(props.selectedRequest, 'request', bytes, meta)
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

const handleResponseBytes = (bytes: Uint8Array, meta?: { textEncoded?: boolean }) => {
  const response = visibleResponse.value as RequestItem | null
  if (!response) return
  const updated = parseMessageBytes(response, 'response', bytes, meta)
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
  background: rgb(var(--c-white));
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

.repeater-blocked-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 10px;
  border-bottom: 1px solid rgb(var(--c-red-200, 254 202 202));
  background: rgb(var(--c-red-50, 254 242 242));
  color: rgb(var(--c-red-700, 185 28 28));
  font-size: 12px;
  flex-shrink: 0;
}

.repeater-blocked-notice__body {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.repeater-blocked-notice__reason {
  word-break: break-word;
}

.request-details :deep(.http-message-viewer) {
  flex: 1;
  min-height: 0;
  height: auto;
}
</style>