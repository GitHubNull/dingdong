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
    <!-- 多选模式下的批量操作 -->
    <template v-if="isMultiSelection && (selectedCount ?? 0) > 1">
      <div class="px-4 py-2 text-xs text-gray-500 font-medium border-b border-gray-100">
        {{ t('request.contextMenu.batchTitle', { count: selectedCount }) }}
      </div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToRepeater">
        <RiSendPlaneLine size="14" />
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

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToComparer">
        <RiScalesLine size="14" />
        {{ t('comparer.send.batchSendToComparer', { count: selectedCount }) }}
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-export')">
        <RiDownloadLine size="14" />
        {{ t('request.contextMenu.batchExport') }}
      </div>

      <!-- 批量复制选项子菜单 -->
      <div class="relative group">
        <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
          <div class="flex items-center gap-3">
            <RiFileCopyLine size="14" />
            {{ t('request.contextMenu.batchCopy') }}
          </div>
          <RiArrowRightSLine size="14" />
        </div>

        <!-- 批量复制子菜单 -->
        <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[150px]">
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-copy-urls')">
            <RiFileCopyLine size="14" />
            {{ t('request.contextMenu.batchCopyUrls') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="closeEmit('batch-copy-paths')">
            <RiFileCopyLine size="14" />
            {{ t('request.contextMenu.batchCopyPaths') }}
          </div>
        </div>
      </div>

      <!-- 批量颜色标记子菜单 -->
      <div class="relative group">
        <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
          <div class="flex items-center gap-3">
            <RiPaletteLine size="14" />
            {{ t('request.contextMenu.batchMarkColor') }}
          </div>
          <RiArrowRightSLine size="14" />
        </div>
        
        <!-- 颜色选择子菜单 -->
        <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[120px]">
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#ff4444')">
            <div class="w-3 h-3 rounded-full bg-red-500"></div>
            {{ t('ui.colorPicker.red') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#44ff44')">
            <div class="w-3 h-3 rounded-full bg-green-500"></div>
            {{ t('ui.colorPicker.green') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#4444ff')">
            <div class="w-3 h-3 rounded-full bg-blue-500"></div>
            {{ t('ui.colorPicker.blue') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#ffff44')">
            <div class="w-3 h-3 rounded-full bg-yellow-500"></div>
            {{ t('ui.colorPicker.yellow') }}
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('none')">
            <div class="w-3 h-3 rounded-full border border-gray-300"></div>
            {{ t('common.clearMark') }}
          </div>
        </div>
      </div>
      
      <div class="h-px bg-gray-200 my-1"></div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="closeEmit('batch-delete')">
        <RiDeleteBinLine size="14" />
        {{ t('request.contextMenu.batchDelete') }}
      </div>
      
      <div class="h-px bg-gray-200 my-1"></div>
    </template>
    
    <!-- 单选模式或通用操作 -->
    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToRepeater">
      <RiSendPlaneLine size="14" />
      {{ t('request.batch.sendToRepeater') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToIntruder">
      <DdIcon name="dd-intruder" size="14" />
      {{ t('request.contextMenu.sendToIntruder') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToMock">
      <DdIcon name="dd-mock" size="14" />
      {{ t('request.contextMenu.sendToMock') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToHammer">
      <DdIcon name="dd-hammer" size="14" />
      {{ t('request.contextMenu.sendToHammer') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToComparer">
      <RiScalesLine size="14" />
      {{ t('comparer.send.sendToComparer') }}
    </div>

    <!-- 发送到插件二级菜单（按插件 / 分组嵌套） -->
    <PluginSendMenu :model="pluginMenu" @send="handleSendToPlugin" />

    <!-- 复制选项子菜单 -->
    <div class="relative group">
      <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
        <div class="flex items-center gap-3">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.copyAs') }}
        </div>
        <RiArrowRightSLine size="14" />
      </div>

      <!-- 复制子菜单 -->
      <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[150px]">
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyUrl">
          <RiFileCopyLine size="14" />
          URL
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyCurl">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.curl') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyJson">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.json') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyPython">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.python') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyRawHttp">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.rawHttp') }}
        </div>
        <div class="h-px bg-gray-200 my-1"></div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleDownloadRawHttp">
          <RiDownloadLine size="14" />
          {{ t('request.contextMenu.downloadRaw') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyRequest">
          <RiFileCopyLine size="14" />
          {{ t('request.contextMenu.fullRequest') }}
        </div>
      </div>
    </div>

    <div class="h-px bg-gray-200 my-1"></div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleAddNote">
      <RiEditLine size="14" />
      {{ t('request.contextMenu.addNote') }}
    </div>
    <!-- 颜色标记子菜单 -->
    <div class="relative group">
      <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
        <div class="flex items-center gap-3">
          <RiPaletteLine size="14" />
          {{ t('request.contextMenu.setColor') }}
        </div>
        <RiArrowRightSLine size="14" />
      </div>
      
      <!-- 颜色选择子菜单 -->
      <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[140px]">
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff4444')">
          <div class="w-3 h-3 rounded-full bg-red-500"></div>
          {{ t('request.contextMenu.colors.red') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff8844')">
          <div class="w-3 h-3 rounded-full bg-orange-500"></div>
          {{ t('request.contextMenu.colors.orange') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ffff44')">
          <div class="w-3 h-3 rounded-full bg-yellow-500"></div>
          {{ t('request.contextMenu.colors.yellow') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#44ff44')">
          <div class="w-3 h-3 rounded-full bg-green-500"></div>
          {{ t('request.contextMenu.colors.green') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#4444ff')">
          <div class="w-3 h-3 rounded-full bg-blue-500"></div>
          {{ t('request.contextMenu.colors.blue') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#8844ff')">
          <div class="w-3 h-3 rounded-full bg-purple-500"></div>
          {{ t('request.contextMenu.colors.purple') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#44ffff')">
          <div class="w-3 h-3 rounded-full bg-cyan-500"></div>
          {{ t('request.contextMenu.colors.cyan') }}
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff44ff')">
          <div class="w-3 h-3 rounded-full bg-pink-500"></div>
          {{ t('request.contextMenu.colors.pink') }}
        </div>
        <div class="h-px bg-gray-200 my-1"></div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor(null)">
          <div class="w-3 h-3 rounded-full border border-gray-300 bg-white"></div>
          {{ t('request.contextMenu.clearMark') }}
        </div>
      </div>
    </div>
    
    <div class="h-px bg-gray-200 my-1"></div>
    
    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleExport">
      <RiDownloadLine size="14" />
      {{ t('request.batch.exportRequest') }}
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="handleDelete">
      <RiDeleteBinLine size="14" />
      {{ t('request.batch.deleteAction') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiSendPlaneLine, RiDownloadLine, RiFileCopyLine, RiArrowRightSLine, RiPaletteLine, RiDeleteBinLine, RiEditLine, RiScalesLine } from '@remixicon/vue'
import { DdIcon } from '@/components/ui/icon'
import { useRequestSendActions } from './composables/useRequestSendActions'
import PluginSendMenu from './PluginSendMenu.vue'
import { clampMenuPosition } from './utils/contextMenuPosition'
import type { PluginSendMenuModel } from './pluginSendMenuModel'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import type { RequestItem } from '../../services/api'

const { t } = useI18n()

interface Props {
  show: boolean
  x: number
  y: number
  request: RequestItem | null
  selectedCount?: number // 当前选中的请求数量
  isMultiSelection?: boolean // 是否多选模式
  pluginMenu?: PluginSendMenuModel // 发送到插件二级菜单模型
}
interface Emits {
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'send-to-intruder', request: RequestItem): void
  (e: 'send-to-mock', request: RequestItem): void
  (e: 'send-to-hammer', request: RequestItem): void
  (e: 'send-to-comparer', request: RequestItem): void
  (e: 'copy-request', request: RequestItem): void
  (e: 'copy-url', request: RequestItem): void
  (e: 'copy-curl', request: RequestItem): void
  (e: 'copy-json', request: RequestItem): void
  (e: 'copy-python', request: RequestItem): void
  (e: 'copy-raw-http', request: RequestItem): void
  (e: 'download-raw-http', request: RequestItem): void
  (e: 'add-note', request: RequestItem): void
  (e: 'set-color', request: RequestItem, color: string | null): void
  (e: 'export', request: RequestItem): void
  (e: 'delete', request: RequestItem): void
  (e: 'batch-send-to-repeater'): void
  (e: 'batch-send-to-intruder'): void
  (e: 'batch-send-to-mock'): void
  (e: 'batch-send-to-comparer'): void
  (e: 'send-to-plugin', target: PluginSendTarget): void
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
  pluginMenu: () => ({ nodes: [] })
})
const emit = defineEmits<Emits>()

const menuRef = ref<HTMLElement | null>(null)
const menuPos = ref({ left: props.x, top: props.y })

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

const handleSetColor = (color: string | null) => {
  if (props.request) {
    emit('set-color', props.request, color)
    emit('close')
  }
}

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
</script>

