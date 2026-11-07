<!--
  请求右键菜单组件
  恢复发送到重放器、复制、备注等功能
-->
<template>
  <div 
    v-if="show" 
    class="fixed bg-white border border-gray-200 rounded-lg shadow-lg z-[9999] min-w-[200px] py-2 select-none pointer-events-auto context-menu" 
    :style="{ left: x + 'px', top: y + 'px' }"
    @click.stop
    @contextmenu.prevent
  >
    <!-- 多选模式下的批量操作 -->
    <template v-if="isMultiSelection && (selectedCount ?? 0) > 1">
      <div class="px-4 py-2 text-xs text-gray-500 font-medium border-b border-gray-100">
        批量操作 ({{ selectedCount }} 项)
      </div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToRepeater">
        <RiSendPlaneLine size="14" />
        批量发送到重放器
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchSendToIntruder">
        <RiCrosshairLine size="14" />
        批量发送到入侵器
      </div>

      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchExport">
        <RiDownloadLine size="14" />
        批量导出
      </div>

      <!-- 批量复制选项子菜单 -->
      <div class="relative group">
        <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
          <div class="flex items-center gap-3">
            <RiFileCopyLine size="14" />
            批量复制
          </div>
          <RiArrowRightSLine size="14" />
        </div>

        <!-- 批量复制子菜单 -->
        <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[150px]">
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchCopyUrls">
            <RiFileCopyLine size="14" />
            批量复制URL
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleBatchCopyPaths">
            <RiFileCopyLine size="14" />
            批量复制路径
          </div>
        </div>
      </div>

      <!-- 批量颜色标记子菜单 -->
      <div class="relative group">
        <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
          <div class="flex items-center gap-3">
            <RiPaletteLine size="14" />
            批量标记颜色
          </div>
          <RiArrowRightSLine size="14" />
        </div>
        
        <!-- 颜色选择子菜单 -->
        <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[120px]">
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#ff4444')">
            <div class="w-3 h-3 rounded-full bg-red-500"></div>
            红色
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#44ff44')">
            <div class="w-3 h-3 rounded-full bg-green-500"></div>
            绿色
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#4444ff')">
            <div class="w-3 h-3 rounded-full bg-blue-500"></div>
            蓝色
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('#ffff44')">
            <div class="w-3 h-3 rounded-full bg-yellow-500"></div>
            黄色
          </div>
          <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleMarkAll('none')">
            <div class="w-3 h-3 rounded-full border border-gray-300"></div>
            清除标记
          </div>
        </div>
      </div>
      
      <div class="h-px bg-gray-200 my-1"></div>
      
      <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="handleBatchDelete">
        <RiDeleteBinLine size="14" />
        批量删除
      </div>
      
      <div class="h-px bg-gray-200 my-1"></div>
    </template>
    
    <!-- 单选模式或通用操作 -->
    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToRepeater">
      <RiSendPlaneLine size="14" />
      发送到重放器
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSendToIntruder">
      <RiCrosshairLine size="14" />
      发送到入侵器
    </div>

    <!-- 复制选项子菜单 -->
    <div class="relative group">
      <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
        <div class="flex items-center gap-3">
          <RiFileCopyLine size="14" />
          复制为...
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
          cURL命令
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyJson">
          <RiFileCopyLine size="14" />
          JSON格式
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyPython">
          <RiFileCopyLine size="14" />
          Python代码
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyRawHttp">
          <RiFileCopyLine size="14" />
          HTTP原始报文
        </div>
        <div class="h-px bg-gray-200 my-1"></div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleDownloadRawHttp">
          <RiDownloadLine size="14" />
          下载原始报文
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleCopyRequest">
          <RiFileCopyLine size="14" />
          完整请求
        </div>
      </div>
    </div>

    <div class="h-px bg-gray-200 my-1"></div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleAddNote">
      <RiEditLine size="14" />
      添加备注
    </div>
    <!-- 颜色标记子菜单 -->
    <div class="relative group">
      <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
        <div class="flex items-center gap-3">
          <RiPaletteLine size="14" />
          设置颜色标记
        </div>
        <RiArrowRightSLine size="14" />
      </div>
      
      <!-- 颜色选择子菜单 -->
      <div class="absolute left-full top-0 ml-1 bg-white border border-gray-200 rounded-lg shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all min-w-[140px]">
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff4444')">
          <div class="w-3 h-3 rounded-full bg-red-500"></div>
          红色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff8844')">
          <div class="w-3 h-3 rounded-full bg-orange-500"></div>
          橙色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ffff44')">
          <div class="w-3 h-3 rounded-full bg-yellow-500"></div>
          黄色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#44ff44')">
          <div class="w-3 h-3 rounded-full bg-green-500"></div>
          绿色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#4444ff')">
          <div class="w-3 h-3 rounded-full bg-blue-500"></div>
          蓝色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#8844ff')">
          <div class="w-3 h-3 rounded-full bg-purple-500"></div>
          紫色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#44ffff')">
          <div class="w-3 h-3 rounded-full bg-cyan-500"></div>
          青色
        </div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor('#ff44ff')">
          <div class="w-3 h-3 rounded-full bg-pink-500"></div>
          粉色
        </div>
        <div class="h-px bg-gray-200 my-1"></div>
        <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleSetColor(null)">
          <div class="w-3 h-3 rounded-full border border-gray-300 bg-white"></div>
          清除标记
        </div>
      </div>
    </div>
    
    <div class="h-px bg-gray-200 my-1"></div>
    
    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="handleExport">
      <RiDownloadLine size="14" />
      导出请求
    </div>

    <div class="flex items-center gap-3 px-4 py-2 cursor-pointer text-sm text-red-600 transition-colors hover:bg-red-50" @click="handleDelete">
      <RiDeleteBinLine size="14" />
      删除
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiSendPlaneLine, RiDownloadLine, RiFileCopyLine, RiArrowRightSLine, RiPaletteLine, RiDeleteBinLine, RiEditLine, RiCrosshairLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'

interface Props {
  show: boolean
  x: number
  y: number
  request: RequestItem | null
  selectedCount?: number // 当前选中的请求数量
  isMultiSelection?: boolean // 是否多选模式
}

interface Emits {
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'send-to-intruder', request: RequestItem): void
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
  (e: 'batch-export'): void
  (e: 'batch-delete'): void
  (e: 'batch-copy-urls'): void
  (e: 'batch-copy-paths'): void
  (e: 'mark-all', color: string): void
  (e: 'close'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const handleSendToRepeater = () => {
  if (props.request) {
    emit('send-to-repeater', props.request)
    emit('close')
  }
}

const handleSendToIntruder = () => {
  if (props.request) {
    emit('send-to-intruder', props.request)
    emit('close')
  }
}

const handleCopyRequest = () => {
  if (props.request) {
    emit('copy-request', props.request)
    emit('close')
  }
}

const handleCopyUrl = () => {
  if (props.request) {
    emit('copy-url', props.request)
    emit('close')
  }
}

const handleCopyCurl = () => {
  if (props.request) {
    emit('copy-curl', props.request)
    emit('close')
  }
}

const handleAddNote = () => {
  if (props.request) {
    emit('add-note', props.request)
    emit('close')
  }
}

const handleSetColor = (color: string | null) => {
  if (props.request) {
    emit('set-color', props.request, color)
    emit('close')
  }
}

const handleExport = () => {
  if (props.request) {
    emit('export', props.request)
    emit('close')
  }
}

const handleDelete = () => {
  if (props.request) {
    emit('delete', props.request)
    emit('close')
  }
}

// 新增的处理方法
const handleCopyJson = () => {
  if (props.request) {
    emit('copy-json', props.request)
    emit('close')
  }
}

const handleCopyPython = () => {
  if (props.request) {
    emit('copy-python', props.request)
    emit('close')
  }
}

const handleCopyRawHttp = () => {
  if (props.request) {
    emit('copy-raw-http', props.request)
    emit('close')
  }
}

const handleDownloadRawHttp = () => {
  if (props.request) {
    emit('download-raw-http', props.request)
    emit('close')
  }
}

// 批量操作处理方法
const handleBatchSendToRepeater = () => {
  emit('batch-send-to-repeater')
  emit('close')
}

const handleBatchSendToIntruder = () => {
  emit('batch-send-to-intruder')
  emit('close')
}

const handleBatchExport = () => {
  emit('batch-export')
  emit('close')
}

const handleBatchDelete = () => {
  emit('batch-delete')
  emit('close')
}

const handleMarkAll = (color: string) => {
  emit('mark-all', color)
  emit('close')
}

const handleBatchCopyUrls = () => {
  emit('batch-copy-urls')
  emit('close')
}

const handleBatchCopyPaths = () => {
  emit('batch-copy-paths')
  emit('close')
}
</script>

