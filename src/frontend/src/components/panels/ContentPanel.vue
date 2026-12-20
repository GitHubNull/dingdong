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
        :font-settings="fontSettings"
        show-send-to-repeater
        show-send-to-intruder
        :readonly="readonly"
        :allow-manual-pipeline="allowManualPipeline"
        @copy="handleCopy"
        @download="handleDownload"
        @open-font-settings="showFontSettings = true"
        @send-to-repeater="handleSendToRepeater"
        @update-request-bytes="handleRequestBytes"
        @update-response-bytes="handleResponseBytes"
      />
    </div>
    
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
import HttpMessageViewer from '../repeater/HttpMessageViewer.vue'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import ViewModeToggle from '../common/ViewModeToggle.vue'
import GToolbar from '../ui/display/GToolbar.vue'
import type { RequestItem } from '../../services/api'
import { parseMessageBytes } from '../repeater/composables/messageBytes'
import { useMessageTransfer } from '../../composables/useMessageTransfer'
import { snapshotCodeFont } from '@/stores/codeFont'
import { viewLayoutStore } from '@/stores/viewLayout'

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
