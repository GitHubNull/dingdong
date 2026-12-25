<!--
  内容面板 - HTTP 历史详情
  始终渲染完整功能界面，无数据时由内部占位图标填充
-->
<template>
  <div class="h-full flex flex-col bg-white rounded-lg overflow-hidden">
    <!-- 功能按钮工具栏：视图模式切换（与面板头部切换组同一组件，图标/顺序一致） -->
    <GToolbar
      v-if="!hideToolbar"
      variant="dense"
      height="32"
      padding="2px 12px"
      background="light"
      :buttonSpacing="12"
      :gap="20"
    >
      <template #right>
        <ViewModeToggle v-model="toggleMode" />
      </template>
    </GToolbar>

    <!-- HTTP消息查看器 -->
    <div class="flex-1 min-h-0">
      <HttpMessageViewer
        :request="selectedRequest ?? null"
        :response="responseData"
        :view-mode="viewMode"
        :highlight-key="selectedRequest ? `history:${selectedRequest.id}` : null"
        :font-settings="fontSettings"
        show-send-to-repeater
        show-send-to-intruder
        :readonly="readonly"
        :allow-manual-pipeline="allowManualPipeline"
        @copy="handleCopy"
        @download="handleDownload"
        @open-font-settings="showFontSettings = true"
        @send-to-repeater="handleSendToRepeater"
        @context-menu="openBodyMenu"
        @update-request-bytes="handleRequestBytes"
        @update-response-bytes="handleResponseBytes"
      />
    </div>

    <!-- 正文右键菜单：并入通用请求右键菜单体系（精简模式，按所在侧直跑手动流水线） -->
    <RequestContextMenu
      v-if="allowManualPipeline"
      :show="bodyMenu.show"
      :x="bodyMenu.x"
      :y="bodyMenu.y"
      :request="selectedRequest ?? null"
      variant="viewer"
      :manual-side="bodyMenu.side"
      @send-to-repeater="handleSendToRepeater"
      @send-to-intruder="handleSendToIntruder"
      @manual-pipeline="handleManualPipeline"
      @copy-request="copyRequest"
      @copy-url="copyUrl"
      @copy-curl="copyCurl"
      @copy-json="copyJson"
      @copy-python="copyPython"
      @copy-raw-http="copyRawHttp"
      @download-raw-http="downloadRawHttp"
      @codec="handleCodecMenu"
      @path-filter="handlePathFilterMenu"
      @close="closeBodyMenu"
    />

    <!-- 编解码结果与 JSON/XML 路径筛选弹窗（库组件，自定义菜单模式下的查看器扩展） -->
    <HttpViewerExtras ref="viewerExtrasRef" />

    <!-- 字体设置弹窗 -->
    <FontSettingsDialog
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="handleFontUpdate"
      @close="showFontSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import HttpMessageViewer from '../repeater/HttpMessageViewer.vue'
import HttpViewerExtras from '@/components/repeater/HttpViewerExtras.vue'
import { buildMessageContent } from '@/components/repeater/composables/useMessageContent'
import { contentTypeOf } from '@/components/repeater/composables/viewerAdapters'
import { resolveRequestDetail } from '@/components/request-list/composables/useRequestListCopyActions'
import { sniffContentType } from 'dingdong-ui/components/display/httpUtils/httpSniff.ts'
import { splitHeadBody } from 'dingdong-ui/components/display/httpUtils/httpTokenizer.ts'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import ViewModeToggle from '../common/ViewModeToggle.vue'
import GToolbar from 'dingdong-ui/components/display/GToolbar.vue'
import RequestContextMenu from '../request-list/RequestContextMenu.vue'
import type { PipelineManualSide, RequestItem } from '../../services/api'
import { parseMessageBytes } from '../repeater/composables/messageBytes'
import { useMessageTransfer } from '../../composables/useMessageTransfer'
import { useRequestListContextMenu } from '../request-list/composables/useRequestListContextMenu'
import { useRequestListCopyActions } from '../request-list/composables/useRequestListCopyActions'
import { snapshotCodeFont } from '@/stores/codeFont'
import { viewLayoutStore } from '@/stores/viewLayout'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { pipelineManual } from '@/stores/pipelineManual'
import { toast } from '@/composables/useToast'

const { t } = useI18n()
const { copyText, downloadText } = useMessageTransfer()

// Props
interface Props {
  selectedRequest?: RequestItem | null
  readonly?: boolean
  /** 隐藏自带工具栏（切换组在代理页签栏时使用） */
  hideToolbar?: boolean
  /** 只读捕获报文查看入口：允许动态流水线页签与正文右键手动处理（历史/流量/详情弹窗传 true） */
  allowManualPipeline?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false,
  hideToolbar: false,
  allowManualPipeline: false
})
const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
  'update-request': [request: RequestItem]
}>()

type ContentViewMode = 'tabs' | 'vertical' | 'horizontal'
type ToggleValue = 'left-right' | 'top-bottom' | 'tabs'

// 状态（报文区布局经共享 store，顶栏切换组与其他面板联动）
const viewMode = computed<ContentViewMode>(() => {
  if (viewLayoutStore.messageViewMode.value === 'left-right') return 'horizontal'
  if (viewLayoutStore.messageViewMode.value === 'top-bottom') return 'vertical'
  return 'tabs'
})
const showFontSettings = ref(false)

const fontSettings = ref(snapshotCodeFont())

// 面板布局值 <-> 报文区布局值映射
const toggleMode = computed<ToggleValue>({
  get: () => viewLayoutStore.messageViewMode.value,
  set: (value: ToggleValue) => {
    viewLayoutStore.messageViewMode.value = value
  }
})

// 计算属性
const responseData = computed(() => {
  // 有真实响应（状态码 > 0）才展示响应面板，否则为空态
  if ((props.selectedRequest?.statusCode ?? 0) > 0) {
    return props.selectedRequest
  }
  return null
})

// 事件处理
const handleSendToRepeater = (request: RequestItem) => {
  emit('send-to-repeater', [request])
}

// 正文右键菜单（与列表行右键同一套 RequestContextMenu，精简为查看器能力项）
const { contextMenu: rawBodyMenu, closeContextMenu: closeBodyMenu } = useRequestListContextMenu()
const bodyMenuSide = ref<PipelineManualSide>('request')
const bodyMenu = computed(() => ({ ...rawBodyMenu.value, side: bodyMenuSide.value }))

const copySourceItems = computed(() => (props.selectedRequest ? [props.selectedRequest] : []))
const {
  copyRequest,
  copyUrl,
  copyCurl,
  copyJson,
  copyPython,
  copyRawHttp,
  downloadRawHttp
} = useRequestListCopyActions(copySourceItems)

function openBodyMenu(pos: { x: number; y: number; side: PipelineManualSide }): void {
  if (!props.allowManualPipeline || !props.selectedRequest) return
  bodyMenuSide.value = pos.side
  rawBodyMenu.value = { show: true, x: pos.x, y: pos.y, request: props.selectedRequest }
}

// 编解码/路径筛选：自定义菜单模式下库径向菜单禁用，改由应用菜单驱动同一套库弹窗
const viewerExtrasRef = ref<InstanceType<typeof HttpViewerExtras>>()

function handleCodecMenu(payload: { kind: string; direction: 'encode' | 'decode' }): void {
  viewerExtrasRef.value?.openCodec(
    payload.kind as Parameters<NonNullable<typeof viewerExtrasRef.value>['openCodec']>[0],
    payload.direction
  )
}

async function handlePathFilterMenu(): Promise<void> {
  if (!props.selectedRequest) return
  const detail = await resolveRequestDetail(props.selectedRequest)
  const full = buildMessageContent(detail, bodyMenuSide.value)
  const sniffed = sniffContentType(full, contentTypeOf(detail, bodyMenuSide.value))
  if (sniffed.type !== 'json' && sniffed.type !== 'xml') {
    toast.warning(t('request.contextMenu.pathFilterUnsupported'))
    return
  }
  viewerExtrasRef.value?.openPathFilter(sniffed.type, splitHeadBody(full).body)
}

function handleSendToIntruder(request: RequestItem): void {
  void intruderTargetsStore.addTargets([request])
}

function handleManualPipeline(request: RequestItem): void {
  pipelineManual.openRunDialog(request, bodyMenuSide.value)
}

const handleRequestBytes = (bytes: Uint8Array, meta?: { textEncoded?: boolean }) => {
  if (props.readonly || !props.selectedRequest) return
  const updated = parseMessageBytes(props.selectedRequest, 'request', bytes, meta)
  if (updated) emit('update-request', updated)
}

const handleResponseBytes = (bytes: Uint8Array, meta?: { textEncoded?: boolean }) => {
  if (props.readonly || !props.selectedRequest) return
  const updated = parseMessageBytes(props.selectedRequest, 'response', bytes, meta)
  if (updated) emit('update-request', updated)
}

const handleFontUpdate = (settings: typeof fontSettings.value) => {
  fontSettings.value = { ...settings }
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
