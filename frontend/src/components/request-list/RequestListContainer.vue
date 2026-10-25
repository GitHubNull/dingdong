<!--
  请求列表容器组件
  整合工具栏、过滤器、表格等子组件，替代原来的 EnhancedRequestListPanel
-->
<template>
  <div ref="containerRef" class="request-list-container">
    <!-- 工具栏 -->
    <RequestListToolbar
      :selected-count="selectedIds.size"
      :intercept-enabled="interceptEnabled"
      :intercept-queue-count="interceptQueue.length"
      @intercept-toggle="handleInterceptToggle"
      @bulk-delete="showDeleteConfirm = true"
      @send-to-repeater="sendToRepeater"
      @reset-sequence="handleResetSequence"
      @debug-metadata="debugMetadata"
      @clear-history="handleClearHistory"
    />
    
    <!-- 过滤器 -->
    <RequestListFilters
      :filters="filters"
      :filtered-count="sortedAndFilteredRequests.length"
      :total-count="requestsData.length"
      @update:filters="updateFilters"
      @reset-filters="resetFilters"
    />
    
    <!-- 表格 -->
    <RequestListTable
      :key="tableRefreshKey"
      :requests="orderedAndPaginatedRequests"
      :selected-ids="selectedIds"
      :current-selected-id="currentSelectedId"
      :sort-column="sortConfig.column"
      :sort-direction="sortConfig.direction"
      :column-widths="localColumnWidths"
      :visible-columns="localVisibleColumns"
      :show-columns="showColumns"
      :select-all-state="selectAllState"
      :is-indeterminate="isIndeterminate"
      :page-size="pageSize"
      :current-page="currentPage"
      :column-order="columnOrder"
      :display-mode="effectiveDisplayMode"
      @select-all="handleSelectAll"
      @row-select="handleRowSelect"
      @row-click="handleRowClick"
      @row-right-click="handleRowRightClick"
      @sort="handleSort"
      @column-resize="handleColumnResize"
      @column-reorder="handleColumnReorder"
      @open-column-config="handleOpenColumnConfig"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
    />
    
    <!-- 右键菜单 -->
    <RequestContextMenu
      :show="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :request="contextMenu.request"
      :selected-count="selectedIds.size"
      :is-multi-selection="selectedIds.size > 1"
      @send-to-repeater="handleSendToRepeater"
      @copy-request="handleCopyRequest"
      @copy-url="handleCopyUrl"
      @copy-curl="handleCopyCurl"
      @copy-json="handleCopyJson"
      @copy-python="handleCopyPython"
      @copy-raw-http="handleCopyRawHttp"
      @download-raw-http="handleDownloadRawHttp"
      @add-note="handleAddNote"
      @set-color="handleSetColor"
      @export="handleExportRequest"
      @delete="handleDeleteFromMenu"
      @batch-send-to-repeater="handleBatchSendToRepeater"
      @batch-export="handleBatchExport"
      @batch-delete="showDeleteConfirm = true"
      @batch-copy-urls="handleBatchCopyUrls"
      @batch-copy-paths="handleBatchCopyPaths"
      @mark-all="handleMarkAll"
      @close="contextMenu.show = false"
    />
    
    <!-- 删除确认对话框 -->
    <GConfirm
      v-model="showDeleteConfirm"
      title="确认删除"
      type="error"
      confirm-button-type="danger"
      @confirm="handleDeleteConfirmed"
      @cancel="showDeleteConfirm = false"
    >
      <div class="delete-confirm-content">
        <p>确定要删除选中的 <strong>{{ selectedIds.size }}</strong> 个请求吗？</p>
        <p class="text-sm text-gray-600 mt-2">删除后将有30秒的撤销时间。</p>
        
        <!-- 显示将要删除的请求预览 -->
        <div v-if="selectedItems.length <= 5" class="mt-3 p-3 bg-gray-50 rounded border">
          <div class="text-sm font-medium text-gray-700 mb-2">将要删除的请求：</div>
          <div class="space-y-1">
            <div 
              v-for="request in selectedItems" 
              :key="request.id"
              class="text-xs text-gray-600 truncate"
            >
              {{ request.method }} {{ request.host }}{{ request.url }}
            </div>
          </div>
        </div>
        <div v-else-if="selectedItems.length > 5" class="mt-3 p-3 bg-gray-50 rounded border">
          <div class="text-sm font-medium text-gray-700 mb-2">将要删除的请求：</div>
          <div class="space-y-1">
            <div 
              v-for="request in selectedItems.slice(0, 3)" 
              :key="request.id"
              class="text-xs text-gray-600 truncate"
            >
              {{ request.method }} {{ request.host }}{{ request.url }}
            </div>
            <div class="text-xs text-gray-500">... 还有 {{ selectedItems.length - 3 }} 个请求</div>
          </div>
        </div>
      </div>
    </GConfirm>
    
    <!-- 删除进度提示 -->
    <div 
      v-if="deleteProgress.show" 
      class="fixed top-4 right-4 bg-white border border-gray-200 rounded-lg shadow-lg p-4 z-50"
    >
      <div class="flex items-center space-x-3">
        <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
        <span class="text-sm text-gray-700">
          正在删除请求... ({{ deleteProgress.current }}/{{ deleteProgress.total }})
        </span>
      </div>
    </div>
    
    <!-- 撤销删除提示 -->
    <div 
      v-if="recentlyDeleted" 
      class="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white rounded-lg shadow-lg p-4 z-50 flex items-center space-x-3"
    >
      <span class="text-sm">已删除 {{ recentlyDeleted.requests.length }} 个请求</span>
      <button 
        @click="handleUndoDelete"
        class="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm transition-colors"
      >
        撤销
      </button>
      <button
        @click="clearUndoState"
        title="关闭"
        aria-label="关闭"
        class="text-gray-300 hover:text-white ml-2"
      >
        <RiCloseLine size="14" />
      </button>
    </div>
    
    <!-- 备注编辑对话框 -->
    <GConfirm
      v-model="noteDialog.show"
      title="编辑备注"
      type="info"
      :confirm-text="'保存'"
      :cancel-text="'取消'"
      @confirm="handleNoteConfirm"
      @cancel="noteDialog.show = false"
    >
      <div class="note-editing-content">
        <!-- 请求信息展示区域 -->
        <div class="request-info-section mb-4 p-3 bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg border border-amber-200">
          <div class="flex items-center gap-2 mb-2">
            <RiInformationLine size="16" />
            <span class="text-sm font-medium text-gray-700">目标请求</span>
          </div>
          <div class="flex items-center gap-2 text-sm">
            <span class="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800">
              {{ noteDialog.request?.method }}
            </span>
            <span class="text-gray-600">{{ noteDialog.request?.host }}{{ noteDialog.request?.url }}</span>
          </div>
        </div>
        
        <!-- 备注输入区域 -->
        <div class="note-input-section mb-4">
          <div class="flex items-center gap-2 mb-3">
            <RiEditLine size="16" />
            <span class="text-sm font-medium text-gray-700">添加备注</span>
          </div>
          <div class="note-input-wrapper">
            <GInput
              v-model="noteText"
              type="text"
              placeholder="请输入备注内容..."
              :clearable="true"
              @keyup.enter="handleNoteConfirm"
            />
          </div>
        </div>
        
        <!-- 备注预览 -->
        <div class="current-note p-3 bg-gray-50 rounded-lg border" v-if="noteText">
          <div class="flex items-start gap-2">
            <RiEditLine size="16" />
            <div class="flex-1">
              <span class="text-sm font-medium text-gray-700">预览效果:</span>
              <div class="note-preview-box mt-2 p-2 bg-white rounded border">
                <div class="flex items-start gap-2">
                  <RiEditLine size="14" />
                  <p class="text-sm text-gray-600 flex-1">{{ noteText }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <!-- 提示信息 -->
        <div class="help-text mt-3 p-2 bg-green-50 rounded border border-green-200">
          <div class="flex items-start gap-2">
            <RiInformationLine size="16" />
            <div class="text-xs text-green-600">
              <p>备注将显示在请求列表的备注列中</p>
              <p>快捷键：按 Enter 键快速保存</p>
            </div>
          </div>
        </div>
      </div>
    </GConfirm>
    
    
    <!-- 列配置模态框 -->
    <ColumnConfigModal
      :show="showColumnConfig"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      :current-display-mode="effectiveDisplayMode"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
      @update:display-mode="updateDisplayMode"
    />
    
    <!-- 拦截面板 -->
    <InterceptPanel
      v-if="interceptEnabled || interceptQueue.length > 0"
      :intercepted-requests="interceptQueue"
      :intercept-enabled="interceptEnabled"
      @toggle-intercept="handleInterceptToggle"
      @forward-request="handleForwardRequest"
      @drop-request="handleDropRequest"
      @forward-all="handleForwardAll"
      @edit-and-forward="handleEditAndForward"
    />
    
    <!-- Toast通知组件 -->
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { RiCloseLine, RiInformationLine, RiEditLine } from '@remixicon/vue'
import { requestsStore } from '../../stores/requests'
import type { RequestItem } from '../../services/api'
import { useRequestSelection } from '../../composables/useRequestSelection'
import { useRequestFiltering } from '../../composables/useRequestFiltering'
import { copyHttpRawToClipboard, downloadHttpRaw } from '../../utils/httpRawFormatter'

// 子组件
import RequestListToolbar from './RequestListToolbar.vue'
import RequestListFilters from './RequestListFilters.vue'
import RequestListTable from './RequestListTable.vue'
import RequestContextMenu from './RequestContextMenu.vue'
import GConfirm from '../ui/feedback/GConfirm.vue'
import GInput from '../ui/basic/GInput.vue'
import GToast from '../ui/feedback/GToast.vue'
import ColumnConfigModal from './config/ColumnConfigModal.vue'
import InterceptPanel from './InterceptPanelSimple.vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS, type WidthMode } from './config/columnDefinitions'
import { toast } from '../../composables/useToast'

// Props
interface Props {
  /** 是否显示列配置 */
  showColumns?: boolean
  /** 初始页面大小 */
  initialPageSize?: number
}

const props = withDefaults(defineProps<Props>(), {
  showColumns: true,
  initialPageSize: 100
})

// Emits
interface Emits {
  (e: 'request-select', request: RequestItem): void
  (e: 'requests-delete', requestIds: string[]): void
  (e: 'send-to-repeater', requests: RequestItem[]): void
}

const emit = defineEmits<Emits>()

// 响应式数据
const requestsData = computed(() => requestsStore.requests.value)
const interceptEnabled = ref(false)
const interceptQueue = ref<RequestItem[]>([])
const showDeleteConfirm = ref(false)
const deleteProgress = ref({ show: false, current: 0, total: 0 })
const undoDeleteTimer = ref<NodeJS.Timeout | null>(null)
const recentlyDeleted = ref<{ requests: RequestItem[], timestamp: number } | null>(null)
const showColumnConfig = ref(false)
const tableRefreshKey = ref(0) // 用于强制刷新表格
const contextMenu = ref({ show: false, x: 0, y: 0, request: null as RequestItem | null })
const pageSize = ref(props.initialPageSize)
const currentPage = ref(1)

// 自适应宽度监听
const containerRef = ref<HTMLElement>()
const containerWidth = ref(1200) // 默认宽度
let resizeObserver: ResizeObserver | null = null

// 对话框状态
const noteDialog = ref({ 
  show: false, 
  request: null as RequestItem | null, 
  initialNote: '' 
})



// 备注编辑状态
const noteText = ref<string>('')

// 使用统一的必选字段定义

// 列配置 - 使用新的20字段定义，默认显示所有字段
const currentWidthMode = ref<WidthMode>('full')
const localColumnWidths = ref<Record<string, number>>({})
const localVisibleColumns = ref<Record<string, boolean>>({})
const columnOrder = ref<string[]>(REQUEST_COLUMNS.map(col => col.key))

// 实际使用的显示模式（用户可以手动覆盖自适应）
const effectiveDisplayMode = computed(() => {
  // 如果用户手动设置了模式，优先使用用户设置
  return currentWidthMode.value
})

// 初始化列配置 - 优先从 localStorage 加载用户设置
const loadColumnConfiguration = () => {
  try {
    // 从 localStorage 加载列配置
    const savedVisibleColumns = localStorage.getItem('requestList.visibleColumns')
    const savedDisplayMode = localStorage.getItem('requestList.displayMode')
    const savedColumnOrder = localStorage.getItem('requestList.columnOrder')
    
    if (savedVisibleColumns) {
      const parsed = JSON.parse(savedVisibleColumns)
      Object.assign(localVisibleColumns.value, parsed)
    }
    
    if (savedDisplayMode) {
      currentWidthMode.value = savedDisplayMode as WidthMode
    }
    
    if (savedColumnOrder) {
      columnOrder.value = JSON.parse(savedColumnOrder)
    }
  } catch (error) {
    // localStorage 加载失败，使用默认配置
  }
  
  // 初始化列宽度和默认可见性
  REQUEST_COLUMNS.forEach(col => {
    localColumnWidths.value[col.key] = col.width
    
    // 如果 localStorage 中没有配置，使用列的默认可见性设置
    if (localVisibleColumns.value[col.key] === undefined) {
      localVisibleColumns.value[col.key] = col.defaultVisible ?? true
    }
  })
  
  // 确保必选字段始终显示
  REQUIRED_COLUMNS.forEach(key => {
    localVisibleColumns.value[key] = true
  })
  
  // 如果用户抱怨字段缺失，强制重置为所有字段都显示
  const expectedFieldCount = 20
  const currentVisibleCount = Object.values(localVisibleColumns.value).filter(v => v).length
  if (currentVisibleCount < expectedFieldCount) {
    console.log(`检测到字段缺失 (${currentVisibleCount}/${expectedFieldCount})，重置为默认配置`)
    REQUEST_COLUMNS.forEach(col => {
      localVisibleColumns.value[col.key] = col.defaultVisible ?? true
    })
    // 保存新配置
    localStorage.setItem('requestList.visibleColumns', JSON.stringify(localVisibleColumns.value))
  }
}

// 强制重置字段配置函数 - 解决字段缺失问题
const forceResetFieldConfiguration = () => {
  console.log('🔧 开始强制重置字段配置...')
  
  // 1. 清除所有localStorage配置
  try {
    localStorage.removeItem('requestList.visibleColumns')
    localStorage.removeItem('requestList.columnWidths')
    localStorage.removeItem('requestList.displayMode')
    console.log('✅ localStorage配置已清除')
  } catch (error) {
    console.warn('⚠️ 清除localStorage失败:', error)
  }
  
  // 2. 重置为默认配置 - 所有20个字段都显示
  const defaultColumns: Record<string, boolean> = {}
  REQUEST_COLUMNS.forEach(col => {
    defaultColumns[col.key] = true // 强制显示所有字段
  })
  
  localVisibleColumns.value = defaultColumns
  
  // 3. 重置列宽
  const defaultWidths: Record<string, number> = {}
  REQUEST_COLUMNS.forEach(col => {
    defaultWidths[col.key] = col.width
  })
  
  localColumnWidths.value = defaultWidths
  
  // 4. 立即保存新配置到localStorage
  try {
    localStorage.setItem('requestList.visibleColumns', JSON.stringify(defaultColumns))
    localStorage.setItem('requestList.columnWidths', JSON.stringify(defaultWidths))
    console.log('✅ 新的默认配置已保存')
  } catch (error) {
    console.warn('⚠️ 保存新配置失败:', error)
  }
  
  // 5. 验证字段数量
  const visibleCount = Object.values(localVisibleColumns.value).filter(v => v).length
  console.log(`📊 当前可见字段数量: ${visibleCount}/20`)
  
  // 6. 强制刷新表格
  tableRefreshKey.value++
  
  console.log('🎉 字段配置重置完成!')
}

// 立即执行强制重置 - 不再依赖localStorage
const FORCE_RESET_NOW = true
if (FORCE_RESET_NOW) {
  console.log('🚀 强制模式开启 - 直接设置所有20个字段可见')
  
  // 直接强制设置所有字段可见，不再依赖localStorage
  const forceVisibleColumns: Record<string, boolean> = {}
  REQUEST_COLUMNS.forEach(col => {
    forceVisibleColumns[col.key] = true
  })
  localVisibleColumns.value = forceVisibleColumns
  
  console.log('📊 强制设置可见字段数量:', Object.keys(forceVisibleColumns).length)
  console.log('🔍 强制设置的字段:', Object.keys(forceVisibleColumns))
  
  // 清理localStorage避免干扰
  try {
    localStorage.removeItem('requestList.visibleColumns')
    localStorage.removeItem('requestList.columnWidths')
    localStorage.removeItem('requestList.displayMode')
  } catch (e) {
    console.warn('清理localStorage失败:', e)
  }
}

// 先执行强制重置，确保所有字段都显示
if (!FORCE_RESET_NOW) {
  forceResetFieldConfiguration()
}

// 加载配置
loadColumnConfiguration()

// 根据列顺序和过滤排序的请求
const orderedAndPaginatedRequests = computed(() => {
  return sortedAndFilteredRequests.value
})

const {
  filters,
  sortConfig,
  sortedAndFilteredRequests,
  handleSort,
  resetFilters
} = useRequestFiltering(requestsData)

// 使用组合式函数 - 基于过滤后的请求
const {
  selectedIds,
  currentSelectedId,
  selectedItems,
  isIndeterminate,
  selectAllState,
  toggleSelection,
  handleSelectAll,
  clearSelection
} = useRequestSelection(sortedAndFilteredRequests, {
  onSelectionChange: (_ids, items) => {
    // 选择变化时的回调处理
    if (items.length === 1) {
      emit('request-select', items[0])
    }
  }
})

// 右键菜单处理
const handleSendToRepeater = (request: RequestItem) => {
  sendToRepeater([request])
}

const handleCopyRequest = async (request: RequestItem) => {
  const content = JSON.stringify(request, null, 2)
  try {
    await navigator.clipboard.writeText(content)
  } catch (error) {
    console.warn('复制请求失败:', error)
  }
}

const handleCopyUrl = async (request: RequestItem) => {
  copyUrl(request)
}

const handleCopyCurl = async (request: RequestItem) => {
  copyCurl(request)
}

const handleAddNote = (request: RequestItem) => {
  // 设置当前备注文本（如果有的话）
  noteText.value = request.note || ''
  
  // 设置对话框状态
  noteDialog.value = {
    show: true,
    request: request,
    initialNote: request.note || ''
  }
}

const handleSetColor = async (request: RequestItem, color: string | null) => {
  try {
    console.log('🎨 直接设置颜色标记:', { requestId: request.id, color })
    
    // 将前端颜色转换为后端格式
    const backendColor = convertColorToBackendFormat(color)
    console.log('🎨 颜色转换:', { frontend: color, backend: backendColor })
    
    // 调用API更新颜色标记
    await requestsStore.updateRequestColor(request.id, backendColor)
    
    // 立即更新本地数据
    const requestIndex = requestsData.value.findIndex(r => r.id === request.id)
    if (requestIndex !== -1) {
      const updatedRequest = { ...requestsData.value[requestIndex], color: color ?? undefined }
      requestsData.value.splice(requestIndex, 1, updatedRequest)
      
      console.log('📊 本地数据已更新:', { 
        requestId: request.id, 
        frontendColor: color,
        backendColor: backendColor,
        updatedRecord: requestsData.value[requestIndex]
      })
    }
    
    // 强制刷新表格显示
    tableRefreshKey.value++
    
    console.log('✅ 颜色标记设置完成:', request.id, color)
    toast.success('颜色标记设置成功')
  } catch (error) {
    console.error('⚠️ 颜色标记更新失败:', error)
    toast.error('颜色标记更新失败，请重试')
  }
}

const handleExportRequest = (request: RequestItem) => {
  saveRequest(request)
}

const handleDeleteFromMenu = (request: RequestItem) => {
  deleteRequests([String(request.id)])
}

// 新增的复制方法
const handleCopyJson = async (request: RequestItem) => {
  const jsonData = {
    url: `${request.host}${request.url}`,
    method: request.method,
    headers: request.headers || {},
    body: request.requestBody || null,
    timestamp: request.timestamp,
    statusCode: request.statusCode,
    responseHeaders: request.responseHeaders || {},
    responseBody: request.responseBody || null
  }
  
  try {
    await navigator.clipboard.writeText(JSON.stringify(jsonData, null, 2))
    // JSON格式已复制到剪贴板
  } catch (error) {
    console.warn('复制JSON失败:', error)
  }
}

const handleCopyPython = async (request: RequestItem) => {
  const url = `${request.host}${request.url}`
  const headers = request.headers || {}
  
  let pythonCode = `import requests\n\n`
  
  // 生成headers代码
  if (Object.keys(headers).length > 0) {
    pythonCode += `headers = ${JSON.stringify(headers, null, 4)}\n\n`
  }
  
  // 生成请求代码
  pythonCode += `response = requests.${request.method.toLowerCase()}(\n`
  pythonCode += `    url="${url}"`
  
  if (Object.keys(headers).length > 0) {
    pythonCode += `,\n    headers=headers`
  }
  
  if (request.requestBody) {
    if (request.method === 'POST' || request.method === 'PUT') {
      pythonCode += `,\n    data="""${request.requestBody}"""`
    }
  }
  
  pythonCode += `\n)\n\n`
  pythonCode += `print(f"Status: {response.status_code}")\n`
  pythonCode += `print(f"Response: {response.text}")`
  
  try {
    await navigator.clipboard.writeText(pythonCode)
    // Python代码已复制到剪贴板
  } catch (error) {
    console.warn('复制Python代码失败:', error)
  }
}

const handleCopyRawHttp = async (request: RequestItem) => {
  console.log('handleCopyRawHttp called with request:', request?.id)
  try {
    await copyHttpRawToClipboard(request, true) // 包含请求和响应
    console.log('HTTP原始报文已复制到剪贴板')
    toast.success('HTTP原始报文已复制到剪贴板')
  } catch (error) {
    console.error('复制HTTP原始报文失败:', error)
    toast.error(`复制失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }
}

const handleDownloadRawHttp = async (request: RequestItem) => {
  console.log('handleDownloadRawHttp called with request:', request?.id)
  try {
    downloadHttpRaw(request, true) // 包含请求和响应
    console.log('HTTP原始报文文件已下载')
    toast.success('HTTP原始报文文件已下载')
  } catch (error) {
    console.error('下载HTTP原始报文失败:', error)
    toast.error(`下载失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }
}

// 批量操作方法
const handleBatchSendToRepeater = () => {
  sendToRepeater(selectedItems.value)
}

const handleBatchExport = async () => {
  // TODO: 实现批量导出功能
  // 批量导出功能待实现
}

const handleMarkAll = async (color: string) => {
  const idsToMark = Array.from(selectedIds.value)
  const colorValue = color === 'none' ? '' : color
  
  try {
    // 批量更新颜色标记
    for (const id of idsToMark) {
      await requestsStore.updateRequestMetadata(id, { colorMark: colorValue })
    }
    
    console.log(`批量标记颜色完成: ${idsToMark.length} 个请求标记为 ${color}`)
  } catch (error) {
    console.error('批量标记颜色失败:', error)
  }
}

// 批量复制URL功能
const handleBatchCopyUrls = async () => {
  try {
    const urls = selectedItems.value.map(request => {
      // 构造完整URL
      const protocol = request.isTLS ? 'https://' : 'http://'
      const host = request.host
      const path = request.url || request.path || '/'
      
      // 如果host已经包含协议，直接使用
      if (host.startsWith('http://') || host.startsWith('https://')) {
        return `${host}${path}`
      }
      
      return `${protocol}${host}${path}`
    })
    
    const urlText = urls.join('\n')
    await navigator.clipboard.writeText(urlText)
    
    // 批量URL已复制到剪贴板
  } catch (error) {
    console.warn('批量复制URL失败:', error)
  }
}

// 批量复制PATH功能
const handleBatchCopyPaths = async () => {
  try {
    const paths = selectedItems.value.map(request => {
      return request.url || request.path || '/'
    })
    
    const pathText = paths.join('\n')
    await navigator.clipboard.writeText(pathText)
    
    // 批量路径已复制到剪贴板
  } catch (error) {
    console.warn('批量复制路径失败:', error)
  }
}

// 方法
const updateFilters = (newFilters: any) => {
  Object.assign(filters, newFilters)
}

const handleRowSelect = (request: RequestItem, event: MouseEvent) => {
  toggleSelection(String(request.id), event)
}

const handleRowClick = (request: RequestItem, event: MouseEvent) => {
  if (!event.ctrlKey && !event.shiftKey) {
    emit('request-select', request)
  }
}

const handleRowRightClick = (request: RequestItem, event: MouseEvent) => {
  console.log('右键菜单触发, request:', request?.id)
  event.preventDefault()
  event.stopPropagation()
  
  // 计算菜单位置，确保在视口内
  const menuWidth = 180 // 菜单宽度
  const menuHeight = 300 // 菜单高度
  const x = event.clientX + menuWidth > window.innerWidth 
    ? event.clientX - menuWidth 
    : event.clientX
  const y = event.clientY + menuHeight > window.innerHeight 
    ? event.clientY - menuHeight 
    : event.clientY
  
  contextMenu.value = {
    show: true,
    x,
    y,
    request
  }
  
  console.log('右键菜单状态更新:', contextMenu.value.show)
}


const handleInterceptToggle = async (enabled: boolean) => {
  try {
    // 调用API启用/禁用拦截
    await requestsStore.toggleIntercept(enabled)
    interceptEnabled.value = enabled
    
    // 拦截状态已更新
    
    if (enabled) {
      // 开启拦截时，开始监听拦截队列
      startInterceptQueueMonitoring()
    } else {
      // 关闭拦截时，清空拦截队列
      interceptQueue.value = []
    }
  } catch (error) {
    console.error('切换拦截状态失败:', error)
    // 恢复开关状态
    interceptEnabled.value = !enabled
  }
}

// 监听拦截队列的方法
const startInterceptQueueMonitoring = () => {
  // 使用WebSocket或定时器监听拦截队列
  const checkQueue = async () => {
    if (!interceptEnabled.value) return
    
    try {
      const queue = await requestsStore.getInterceptQueue()
      interceptQueue.value = queue
      
      // 如果有拦截的请求，显示拦截面板
      if (queue.length > 0) {
        // 拦截队列监控
      }
    } catch (error) {
      console.warn('获取拦截队列失败:', error)
    }
  }
  
  // 立即检查一次
  checkQueue()
  
  // 每秒检查一次拦截队列（生产环境应该使用WebSocket）
  const intervalId = setInterval(checkQueue, 1000)
  
  // 存储定时器ID以便清理
  if (!interceptMonitoringInterval.value) {
    interceptMonitoringInterval.value = intervalId
  }
}

// 存储拦截监听定时器
const interceptMonitoringInterval = ref<NodeJS.Timeout | null>(null)

// 拦截操作处理方法
const handleForwardRequest = async (request: RequestItem) => {
  try {
    await requestsStore.handleInterceptedRequest(request.id, 'forward')
    
    // 从拦截队列中移除
    interceptQueue.value = interceptQueue.value.filter(r => r.id !== request.id)
    
    // 请求已转发
  } catch (error) {
    console.error('转发请求失败:', error)
  }
}

const handleDropRequest = async (request: RequestItem) => {
  try {
    await requestsStore.handleInterceptedRequest(request.id, 'drop')
    
    // 从拦截队列中移除
    interceptQueue.value = interceptQueue.value.filter(r => r.id !== request.id)
    
    // 请求已丢弃
  } catch (error) {
    console.error('丢弃请求失败:', error)
  }
}

const handleForwardAll = async () => {
  try {
    // 批量转发所有拦截的请求
    const forwardPromises = interceptQueue.value.map(request => 
      requestsStore.handleInterceptedRequest(request.id, 'forward')
    )
    
    await Promise.all(forwardPromises)
    
    // 批量转发完成
    
    // 清空拦截队列
    interceptQueue.value = []
  } catch (error) {
    console.error('批量转发失败:', error)
  }
}

const handleEditAndForward = (request: RequestItem) => {
  // TODO: 打开请求编辑器
  // 编辑并转发请求
  
  // 暂时先直接转发
  handleForwardRequest(request)
}

const handleResetSequence = async () => {
  try {
    await requestsStore.resetSequenceNumbers()
  } catch (error) {
    console.error('重置序号失败:', error)
  }
}

const debugMetadata = () => {
  // 请求列表调试信息
}

const handleClearHistory = async () => {
  try {
    // 清空所有请求历史
    await requestsStore.clearRequests()
    
    // 清除选中状态
    clearSelection()
    
    // 清空历史完成
  } catch (error) {
    console.error('清空历史失败:', error)
    // 可以显示错误提示
  }
}

const sendToRepeater = (requests?: RequestItem[]) => {
  const requestsToSend = requests || selectedItems.value
  emit('send-to-repeater', requestsToSend)
}

const handleDeleteConfirmed = async () => {
  const idsToDelete = Array.from(selectedIds.value)
  const requestsToDelete = selectedItems.value.slice() // 复制一份用于撤销
  
  showDeleteConfirm.value = false
  
  // 显示删除进度
  deleteProgress.value = { show: true, current: 0, total: idsToDelete.length }
  
  try {
    // 模拟批量删除进度（如果删除的请求很多）
    if (idsToDelete.length > 10) {
      for (let i = 0; i < idsToDelete.length; i += 10) {
        const batch = idsToDelete.slice(i, i + 10)
        await requestsStore.deleteRequests(batch)
        deleteProgress.value.current = Math.min(i + 10, idsToDelete.length)
        
        // 给用户看到进度的时间
        if (i + 10 < idsToDelete.length) {
          await new Promise(resolve => setTimeout(resolve, 100))
        }
      }
    } else {
      await requestsStore.deleteRequests(idsToDelete)
      deleteProgress.value.current = idsToDelete.length
    }
    
    // 隐藏删除进度
    deleteProgress.value.show = false
    
    // 设置撤销状态
    recentlyDeleted.value = {
      requests: requestsToDelete,
      timestamp: Date.now()
    }
    
    // 30秒后自动清除撤销状态
    undoDeleteTimer.value = setTimeout(() => {
      clearUndoState()
    }, 30000)
    
    emit('requests-delete', idsToDelete)
    clearSelection()
    
    // 删除完成，可撤销
    toast.success(`已删除 ${idsToDelete.length} 个请求`, {
      title: '删除成功',
      duration: 3000
    })
    
  } catch (error) {
    console.error('删除请求失败:', error)
    deleteProgress.value.show = false
    
    // 显示错误提示
    toast.error(`删除失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }
}

const deleteRequests = async (requestIds: string[]) => {
  try {
    await requestsStore.deleteRequests(requestIds)
    emit('requests-delete', requestIds)
    clearSelection()
  } catch (error) {
    console.error('删除请求失败:', error)
  }
}

// 撤销删除
const handleUndoDelete = async () => {
  if (!recentlyDeleted.value) return
  
  try {
    // TODO: 实现撤销删除的API调用
    // await requestsStore.restoreRequests(recentlyDeleted.value.requests)
    
    // 撤销删除功能需要后端支持
    
    // 清除撤销状态
    clearUndoState()
    
    // TODO: 刷新请求列表
    
  } catch (error) {
    console.error('撤销删除失败:', error)
  }
}

// 清除撤销状态
const clearUndoState = () => {
  if (undoDeleteTimer.value) {
    clearTimeout(undoDeleteTimer.value)
    undoDeleteTimer.value = null
  }
  recentlyDeleted.value = null
}

const handleColumnResize = (column: string, width: number) => {
  localColumnWidths.value[column] = width
}

// 列配置更新方法
const updateVisibleColumns = (visibleColumns: Record<string, boolean>) => {
  // 更新列可见性
  
  // 确保必选字段始终显示
  const safeVisibleColumns = { ...visibleColumns }
  REQUIRED_COLUMNS.forEach(key => {
    safeVisibleColumns[key] = true
  })
  
  // 完全替换对象以触发响应式更新
  localVisibleColumns.value = safeVisibleColumns
  // 强制刷新表格
  tableRefreshKey.value++
  // 保存到 localStorage
  try {
    localStorage.setItem('requestList.visibleColumns', JSON.stringify(safeVisibleColumns))
    // 列可见性已保存并更新
  } catch (error) {
    console.warn('保存列可见性失败:', error)
  }
}


const handleColumnReorder = (newOrder: string[]) => {
  // 处理列拖拽排序
  
  // 更新列顺序
  columnOrder.value = [...newOrder]
  
  // 强制刷新表格以应用新的列顺序
  tableRefreshKey.value++
  
  // 持久化保存列顺序到 localStorage
  try {
    localStorage.setItem('requestList.columnOrder', JSON.stringify(newOrder))
    // 列顺序已保存
  } catch (error) {
    console.warn('保存列顺序失败:', error)
  }
}

// 打开列配置模态框
const handleOpenColumnConfig = () => {
  // 打开列配置模态框
  showColumnConfig.value = true
  // 列配置对话框状态更新
}

const updateDisplayMode = (mode: WidthMode) => {
  // 更新显示模式
  currentWidthMode.value = mode
  
  // 只保存显示模式，不自动修改用户的列配置
  try {
    localStorage.setItem('requestList.displayMode', mode)
    // 显示模式已保存
  } catch (error) {
    console.warn('保存显示模式失败:', error)
  }
}

const handlePageChange = (page: number) => {
  currentPage.value = page
}

const handlePageSizeChange = (size: number) => {
  pageSize.value = size
  currentPage.value = 1 // 重置到第一页
}

// 工具函数
const copyUrl = async (request: RequestItem) => {
  const url = `${request.host}${request.path}`
  try {
    await navigator.clipboard.writeText(url)
  } catch (error) {
    console.warn('复制URL失败:', error)
  }
}

const copyCurl = async (request: RequestItem) => {
  // TODO: 实现cURL命令生成
  const curl = `curl -X ${request.method} "${request.host}${request.path}"`
  try {
    await navigator.clipboard.writeText(curl)
  } catch (error) {
    console.warn('复制cURL失败:', error)
  }
}

const saveRequest = async (_request: RequestItem) => {
  // TODO: 实现保存请求功能
  // 保存请求
}

// 颜色值转换函数 - 将十六进制颜色转换为后端接受的颜色名称
const convertColorToBackendFormat = (hexColor: string | null): string | null => {
  if (!hexColor) return null
  
  // 十六进制颜色到后端颜色名称的映射
  const colorMap: Record<string, string> = {
    '#ff4444': 'red',
    '#ff8844': 'orange', 
    '#ffff44': 'yellow',
    '#44ff44': 'green',
    '#4444ff': 'blue',
    '#8844ff': 'purple'
  }
  
  return colorMap[hexColor] || null
}

// 关闭外部点击事件处理
const handleClickOutside = (event: MouseEvent) => {
  if (contextMenu.value.show) {
    // 检查点击是否在菜单内部
    const target = event.target as Element
    const menuElement = document.querySelector('.context-menu')
    if (menuElement && menuElement.contains(target)) {
      return
    }
    
    contextMenu.value.show = false
  }
}

// 获取当前颜色名称的辅助函数
// 新的备注确认处理函数
const handleNoteConfirm = async () => {
  const request = noteDialog.value.request
  if (!request) return
  
  try {
    // 调用API更新备注
    await requestsStore.updateRequestNote(request.id, noteText.value)
    
    // 立即更新本地数据
    const requestIndex = requestsData.value.findIndex(r => r.id === request.id)
    if (requestIndex !== -1) {
      requestsData.value[requestIndex].note = noteText.value
    }
    
    // 强制刷新表格显示
    tableRefreshKey.value++
    
    // 关闭对话框
    noteDialog.value.show = false
    
    console.log('✅ 备注更新成功:', request.id, noteText.value)
    
    // 显示成功通知
    toast.success('备注保存成功')
  } catch (error) {
    console.error('⚠️ 备注更新失败:', error)
    toast.error('备注更新失败，请重试')
  }
}

// 键盘快捷键处理
const handleKeyDown = (event: KeyboardEvent) => {
  // Delete键快速删除
  if (event.key === 'Delete' && selectedIds.value.size > 0) {
    if (!showDeleteConfirm.value) {
      showDeleteConfirm.value = true
    }
    return
  }
  
  // Ctrl+A全选
  if (event.ctrlKey && event.key === 'a') {
    event.preventDefault()
    handleSelectAll(true)
    return
  }
  
  // Escape键取消选择或关闭对话框
  if (event.key === 'Escape') {
    if (showDeleteConfirm.value) {
      showDeleteConfirm.value = false
    } else if (selectedIds.value.size > 0) {
      clearSelection()
    }
    return
  }
}

// 生命周期
onMounted(() => {
  // 初始化时加载请求数据
  requestsStore.loadRequests()
  
  // 监听点击事件关闭右键菜单
  document.addEventListener('click', handleClickOutside)
  
  // 监听键盘事件
  document.addEventListener('keydown', handleKeyDown)
  
  // 设置容器宽度监听
  nextTick(() => {
    setupWidthObserver()
  })
})

// 设置宽度监听器
const setupWidthObserver = () => {
  if (!containerRef.value) return
  
  // 初始化容器宽度
  containerWidth.value = containerRef.value.offsetWidth
  // 初始化容器宽度监听
  
  // 创建ResizeObserver
  resizeObserver = new ResizeObserver(entries => {
    for (const entry of entries) {
      const newWidth = entry.contentRect.width
      containerWidth.value = newWidth
      
      // 容器宽度变化响应
      
      // 自动切换显示模式的逻辑可以在这里添加
      // 如果用户启用了自适应模式，可以自动更新currentWidthMode
    }
  })
  
  // 开始观察容器大小变化
  resizeObserver.observe(containerRef.value)
}

onUnmounted(() => {
  // 清理工作
  document.removeEventListener('click', handleClickOutside)
  document.removeEventListener('keydown', handleKeyDown)
  
  // 清理ResizeObserver
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  
  // 清理拦截监听定时器
  if (interceptMonitoringInterval.value) {
    clearInterval(interceptMonitoringInterval.value)
    interceptMonitoringInterval.value = null
  }
})
</script>

<style scoped>
.request-list-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: white;
  border-radius: 0.5rem;
  overflow: visible;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  border: 2px solid #e5e7eb;
}


/* 备注编辑对话框样式 */
.note-editing-content {
  @apply p-1;
}

.note-input-wrapper {
  @apply py-2;
}

.current-note {
  @apply transition-all duration-200;
}

.note-preview-box {
  @apply transition-all duration-200;
}

.note-preview-box:hover {
  @apply shadow-sm;
}

.note-input-section {
  @apply transition-all duration-200;
}

.note-tips {
  @apply opacity-70;
}
</style>