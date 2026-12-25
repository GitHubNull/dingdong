<!--
  请求右键菜单组件
  恢复发送到重放器、复制、备注等功能
-->
<template>
  <div 
    v-if="show" 
    ref="menuRef"
    class="fixed bg-white border border-gray-200 rounded-lg shadow-lg z-[9999] min-w-[200px] py-2 select-none pointer-events-auto context-menu request-context-menu" 
    :style="{ left: menuPos.left + 'px', top: menuPos.top + 'px' }"
    @click.stop
    @contextmenu.prevent
  >
    <!-- 多选模式下的批量操作（仅完整模式；正文查看器精简模式恒为单请求） -->
    <template v-if="variant !== 'viewer' && isMultiSelection && (selectedCount ?? 0) > 1">
      <div class="px-4 py-2 text-xs text-gray-500 font-medium border-b border-gray-100">
        {{ t('request.contextMenu.batchTitle', { count: selectedCount }) }}
      </div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToRepeater">
        <DdSend size="14" />
        {{ t('request.contextMenu.batchSendToRepeater') }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToIntruder">
        <DdIcon name="dd-intruder" size="14" />
        {{ t('request.contextMenu.batchSendToIntruder') }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToMock">
        <DdIcon name="dd-mock" size="14" />
        {{ t('request.contextMenu.batchSendToMock') }}
      </div>

      <SendToComparerSubmenu
        :label="t('comparer.send.batchSendToComparer', { count: selectedCount })"
        :response-disabled="batchResponseDisabled"
        @pick="(type, side) => handleBatchSendToComparer({ type, side })"
      />

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-export')">
        <DdDownload size="14" />
        {{ t('request.contextMenu.batchExport') }}
      </div>

      <!-- 批量复制选项子菜单 -->
      <div class="relative group">
        <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
          <div class="flex items-center gap-3">
            <DdCopy size="14" />
            {{ t('request.contextMenu.batchCopy') }}
          </div>
          <DdChevronRight size="14" />
        </div>

        <!-- 批量复制子菜单 -->
        <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[150px]">
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-copy-urls')">
            <DdCopy size="14" />
            {{ t('request.contextMenu.batchCopyUrls') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-copy-paths')">
            <DdCopy size="14" />
            {{ t('request.contextMenu.batchCopyPaths') }}
          </div>
        </div>
      </div>

      <!-- 批量颜色标记子菜单 -->
      <ContextColorSubmenu
        :label="t('request.contextMenu.batchMarkColor')"
        :colors="batchColorOptions(t)"
        :clear-label="t('common.clearMark')"
        @select="handleMarkAll"
        @clear="handleMarkAll('none')"
      />
      
      <div class="h-px bg-gray-200 my-1"></div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="closeEmit('batch-delete')">
        <DdDelete size="14" />
        {{ t('request.contextMenu.batchDelete') }}
      </div>
      
      <div class="h-px bg-gray-200 my-1"></div>
    </template>
    
    <!-- 单选模式或通用操作 -->
    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToRepeater">
      <DdSend size="14" />
      {{ t('request.batch.sendToRepeater') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToIntruder">
      <DdIcon name="dd-intruder" size="14" />
      {{ t('request.contextMenu.sendToIntruder') }}
    </div>

    <template v-if="variant !== 'viewer'">
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToMock">
        <DdIcon name="dd-mock" size="14" />
        {{ t('request.contextMenu.sendToMock') }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToHammer">
        <DdIcon name="dd-hammer" size="14" />
        {{ t('request.contextMenu.sendToHammer') }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToAuthz">
        <DdIcon name="dd-authz" size="14" />
        {{ t('request.contextMenu.sendToAuthz') }}
      </div>
    </template>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleManualPipeline">
      <DdPipeline size="14" />
      {{ manualMenu.label }}
    </div>

    <template v-if="variant !== 'viewer'">
      <SendToComparerSubmenu
        :label="t('comparer.send.sendToComparer')"
        :response-disabled="!props.request || !hasResponseData(props.request)"
        @pick="(type, side) => handleSendToComparer({ type, side })"
      />

      <!-- 发送到插件二级菜单（按插件 / 分组嵌套） -->
      <PluginSendMenu :model="pluginMenu" @send="handleSendToPlugin" />

      <!-- 会话管理二级菜单：切换角色/替换请求/导入/更新/采集字段 -->
      <SessionSendMenu
        :sessions="sessions"
        @replace="handleSessionReplace"
        @switch="handleSessionSwitch"
        @deactivate="handleSessionDeactivate"
        @parse-import="handleSessionImport"
        @parse-update="handleSessionUpdate"
        @collect="handleSessionCollect"
      />
    </template>

    <!-- 复制选项子菜单（行菜单与正文查看器精简模式共用） -->
    <ContextCopySubmenu @pick="handleCopyPick" />

    <!-- 正文查看器精简模式：编解码子菜单 + JSON/XML 路径筛选 -->
    <template v-if="variant === 'viewer'">
      <ContextCodecSubmenu @pick="emit('codec', $event); emit('close')" />
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('path-filter'); emit('close')">
        <DdSearch size="14" />
        {{ t('ui.httpViewer.pathFilter.title') }}
      </div>
    </template>

    <template v-if="variant !== 'viewer'">
      <div class="h-px bg-gray-200 my-1"></div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleAddNote">
        <DdEdit size="14" />
        {{ t('request.contextMenu.addNote') }}
      </div>
      <!-- 颜色标记子菜单 -->
      <ContextColorSubmenu
        :label="t('request.contextMenu.setColor')"
        :colors="singleColorOptions(t)"
        :clear-label="t('request.contextMenu.clearMark')"
        @select="handleSetColor"
        @clear="handleSetColor(null)"
      />

      <div class="h-px bg-gray-200 my-1"></div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleExport">
        <DdDownload size="14" />
        {{ t('request.batch.exportRequest') }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="handleDelete">
        <DdDelete size="14" />
        {{ t('request.batch.deleteAction') }}
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight, DdCopy, DdDelete, DdDownload, DdEdit, DdPipeline, DdSearch, DdSend } from '@/components/ui/icon/ddCompatIcons'
import { DdIcon } from '@/components/ui/icon'
import { sessionStore } from '@/stores/session'
import { useRequestSendActions } from './composables/useRequestSendActions'
import { useManualPipelineMenu } from './composables/useManualPipelineMenu'
import { hasResponseData } from '@/components/comparer/sendToComparer'
import PluginSendMenu from './PluginSendMenu.vue'
import SessionSendMenu from './SessionSendMenu.vue'
import ContextColorSubmenu from './ContextColorSubmenu.vue'
import ContextCodecSubmenu from './ContextCodecSubmenu.vue'
import ContextCopySubmenu from './ContextCopySubmenu.vue'
import SendToComparerSubmenu from './SendToComparerSubmenu.vue'
import { clampMenuPosition } from './utils/contextMenuPosition'
import type { PluginSendMenuModel } from './pluginSendMenuModel'
import {
  batchColorOptions as makeBatchColorOptions,
  singleColorOptions as makeSingleColorOptions
} from './contextColorOptions'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import type { PipelineManualSide, RequestItem } from '../../services/api'

const { t } = useI18n()

interface Props {
  show: boolean
  x: number
  y: number
  request: RequestItem | null
  selectedCount?: number // 当前选中的请求数量
  isMultiSelection?: boolean // 是否多选模式
  batchResponseDisabled?: boolean // 多选全部无响应时禁用批量响应发送
  pluginMenu?: PluginSendMenuModel // 发送到插件二级菜单模型
  /** full：列表行右键完整菜单；viewer：报文正文右键精简菜单（只含查看器能力项） */
  variant?: 'full' | 'viewer'
  /** 手动流水线直跑/选择框的目标侧（正文右键按所在侧传入；行右键恒为请求侧） */
  manualSide?: PipelineManualSide
}
interface Emits {
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'send-to-intruder', request: RequestItem): void
  (e: 'send-to-mock', request: RequestItem): void
  (e: 'send-to-hammer', request: RequestItem): void
  (e: 'send-to-authz', request: RequestItem): void
  (e: 'manual-pipeline', request: RequestItem): void
  (e: 'manual-pipeline-run', request: RequestItem): void
  (e: 'send-to-comparer', request: RequestItem): void
  (e: 'copy-request', request: RequestItem): void
  (e: 'copy-url', request: RequestItem): void
  (e: 'copy-curl', request: RequestItem): void
  (e: 'copy-json', request: RequestItem): void
  (e: 'copy-python', request: RequestItem): void
  (e: 'copy-raw-http', request: RequestItem): void
  (e: 'download-raw-http', request: RequestItem): void
  (e: 'codec', payload: { kind: string; direction: 'encode' | 'decode' }): void; (e: 'path-filter'): void
  (e: 'add-note', request: RequestItem): void
  (e: 'set-color', request: RequestItem, color: string | null): void
  (e: 'export', request: RequestItem): void
  (e: 'delete', request: RequestItem): void
  (e: 'batch-send-to-repeater'): void
  (e: 'batch-send-to-intruder'): void
  (e: 'batch-send-to-mock'): void
  (e: 'batch-send-to-comparer'): void
  (e: 'send-to-plugin', target: PluginSendTarget): void
  (e: 'session-replace', sessionId: string): void
  (e: 'session-switch', sessionId: string): void
  (e: 'session-deactivate'): void
  (e: 'session-import'): void
  (e: 'session-update', sessionId: string): void
  (e: 'session-collect'): void
  (e: 'batch-export'): void
  (e: 'batch-delete'): void
  (e: 'batch-copy-urls'): void
  (e: 'batch-copy-paths'): void
  (e: 'mark-all', color: string): void
  (e: 'close'): void
}

const props = withDefaults(defineProps<Props>(), {
  selectedCount: 0,
  isMultiSelection: false,
  pluginMenu: () => ({ nodes: [] }),
  variant: 'full',
  manualSide: 'request'
})
const emit = defineEmits<Emits>()

// 手动流水线：恰好一张匹配侧启用手动图时条目直跑（不弹图选择框），逻辑见 composable
const manualMenu = useManualPipelineMenu({
  show: () => props.show,
  side: () => props.manualSide,
  emitPicker: (request) => emit('manual-pipeline', request),
  beforeDirectRun: (request) => emit('manual-pipeline-run', request)
})

const menuRef = ref<HTMLElement | null>(null)
const menuPos = ref({ left: props.x, top: props.y })

// 会话管理二级菜单数据由 store 直供（仅启用会话，对齐参照插件 findEnabled）；菜单打开时懒加载一次
const sessions = computed(() =>
  sessionStore.config.value.sessions
    .filter((item) => item.enabled)
    .map(({ id, name, group, active, enabled }) => ({ id, name, group, active, enabled }))
)
watch(() => props.show, (show) => { if (show) void sessionStore.ensureLoaded() })

// 根菜单不设 overflow：既有 CSS 子菜单依赖溢出可见；插件二级菜单用 fixed 定位不受影响。
watch(
  () => [props.show, props.x, props.y, props.selectedCount, props.isMultiSelection] as const,
  async ([show]) => {
    if (!show) return
    menuPos.value = { left: props.x, top: props.y }
    await nextTick()
    const element = menuRef.value
    if (!element) return
    const rect = element.getBoundingClientRect()
    menuPos.value = clampMenuPosition(
      props.x,
      props.y,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight }
    )
  },
  { immediate: true }
)

const {
  handleSendToRepeater,
  handleSendToIntruder,
  handleSendToMock,
  handleSendToHammer,
  handleSendToAuthz,
  handleSendToComparer,
  handleBatchSendToRepeater,
  handleBatchSendToIntruder,
  handleBatchSendToMock,
  handleBatchSendToComparer
} = useRequestSendActions(props, emit)

const withRequest = (fn: (request: RequestItem) => void, close = true) => () => {
  if (!props.request) return
  fn(props.request)
  if (close) emit('close')
}

const handleManualPipeline = withRequest((request) => manualMenu.run(request))
const handleCopyRequest = withRequest((request) => emit('copy-request', request))
const handleCopyUrl = withRequest((request) => emit('copy-url', request))
const handleCopyCurl = withRequest((request) => emit('copy-curl', request))
const handleAddNote = withRequest((request) => emit('add-note', request))
const handleExport = withRequest((request) => emit('export', request))
const handleDelete = withRequest((request) => emit('delete', request))
const handleCopyJson = withRequest((request) => emit('copy-json', request))
const handleCopyPython = withRequest((request) => emit('copy-python', request))
const handleCopyRawHttp = withRequest((request) => emit('copy-raw-http', request))
const handleDownloadRawHttp = withRequest((request) => emit('download-raw-http', request))

const handleCopyPick = (action: 'url' | 'curl' | 'json' | 'python' | 'rawHttp' | 'downloadRaw' | 'fullRequest') => {
  const handlers = {
    url: handleCopyUrl, curl: handleCopyCurl, json: handleCopyJson, python: handleCopyPython,
    rawHttp: handleCopyRawHttp, downloadRaw: handleDownloadRawHttp, fullRequest: handleCopyRequest
  }
  handlers[action]()
}

const handleSetColor = (color: string | null) => {
  if (props.request) {
    emit('set-color', props.request, color)
    emit('close')
  }
}

const batchColorOptions = makeBatchColorOptions
const singleColorOptions = makeSingleColorOptions

// 批量操作处理方法
const closeEmit = (event: 'batch-export' | 'batch-delete' | 'batch-copy-urls' | 'batch-copy-paths') => {
  emit(event as 'batch-export')
  emit('close')
}

const handleMarkAll = (color: string) => {
  emit('mark-all', color)
  emit('close')
}

// 发送到插件：多选时批量发送全部选中请求，否则发送右键请求
const handleSendToPlugin = (target: PluginSendTarget) => {
  emit('send-to-plugin', target)
  emit('close')
}

// 会话管理：转发到容器处理并关闭菜单
const handleSessionReplace = (id: string) => { emit('session-replace', id); emit('close') }
const handleSessionSwitch = (id: string) => { emit('session-switch', id); emit('close') }
const handleSessionDeactivate = () => { emit('session-deactivate'); emit('close') }
const handleSessionImport = () => { emit('session-import'); emit('close') }
const handleSessionUpdate = (id: string) => { emit('session-update', id); emit('close') }
const handleSessionCollect = () => { emit('session-collect'); emit('close') }
</script>

