import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ORIGINAL_REQUEST_COLUMNS,
  REQUIRED_ORIGINAL_COLUMNS,
  type OriginalWidthMode
} from '../config/originalRequestColumns'

const STORAGE_KEYS = {
  columnOrder: 'repeater.original.columnOrder',
  visibleColumns: 'repeater.original.visibleColumns',
  displayMode: 'repeater.original.displayMode',
  columnWidths: 'repeater.original.columnWidths'
} as const

/**
 * 原始请求列表的列配置：可见性、顺序、宽度、显示模式与拖拽状态。
 * 持久化键与行为与原组件保持一致。
 */
export function useOriginalRequestColumns() {
  const { t } = useI18n()
  const showColumnConfig = ref(false)
  const currentWidthMode = ref<OriginalWidthMode>('standard')
  const localColumnWidths = ref<Record<string, number>>({})
  const localVisibleColumns = ref<Record<string, boolean>>({})
  const columnOrder = ref<string[]>(ORIGINAL_REQUEST_COLUMNS.map(col => col.key))

  const draggingColumnIndex = ref<number | null>(null)
  const dropTargetIndex = ref<number | null>(null)

  // 初始化列配置
  ORIGINAL_REQUEST_COLUMNS.forEach(col => {
    localColumnWidths.value[col.key] = col.width
    localVisibleColumns.value[col.key] = true
  })

  // 确保必选字段始终显示
  REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
    localVisibleColumns.value[key] = true
  })

  const visibleColumnList = computed(() => {
    const columnMap = new Map(ORIGINAL_REQUEST_COLUMNS.map(col => [col.key, col]))

    return columnOrder.value
      .map(key => columnMap.get(key))
      .filter(col => {
        if (!col) return false
        return localVisibleColumns.value[col.key] !== false
      })
      .map(col => ({
        ...col!,
        width: localColumnWidths.value[col!.key] || col!.width,
        label: t(`repeater.origCols.${col!.key}`)
      }))
  })

  // 列宽调整
  const startColumnResize = (column: string, event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()

    const startX = event.clientX
    const startWidth = localColumnWidths.value[column] || ORIGINAL_REQUEST_COLUMNS.find(c => c.key === column)?.width || 100

    const handleMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - startX
      const newWidth = Math.max(50, startWidth + deltaX)
      localColumnWidths.value[column] = newWidth
    }

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      // 保存列宽变化
      saveColumnWidths()
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  // 列拖拽处理
  const startColumnDrag = (index: number, event: DragEvent) => {
    draggingColumnIndex.value = index
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', index.toString())
    }
    event.stopPropagation()
  }

  const endColumnDrag = () => {
    draggingColumnIndex.value = null
    dropTargetIndex.value = null
  }

  const handleColumnDragOver = (event: DragEvent) => {
    event.preventDefault()
    event.dataTransfer!.dropEffect = 'move'
  }

  const handleColumnDragEnter = (index: number) => {
    if (draggingColumnIndex.value !== null && draggingColumnIndex.value !== index) {
      dropTargetIndex.value = index
    }
  }

  const handleColumnDrop = (targetIndex: number, event: DragEvent) => {
    event.preventDefault()

    if (draggingColumnIndex.value !== null && draggingColumnIndex.value !== targetIndex) {
      const newOrder = [...columnOrder.value]
      const draggedColumnKey = visibleColumnList.value[draggingColumnIndex.value].key
      const targetColumnKey = visibleColumnList.value[targetIndex].key

      const draggedIndex = newOrder.indexOf(draggedColumnKey)
      const targetIndexInOrder = newOrder.indexOf(targetColumnKey)

      newOrder.splice(draggedIndex, 1)
      const insertIndex = draggedIndex < targetIndexInOrder ? targetIndexInOrder - 1 : targetIndexInOrder
      newOrder.splice(insertIndex, 0, draggedColumnKey)

      columnOrder.value = newOrder
      saveColumnOrder()
    }

    endColumnDrag()
  }

  // 列配置更新
  const updateVisibleColumns = (visibleColumns: Record<string, boolean>) => {
    const safeVisibleColumns = { ...visibleColumns }
    REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
      safeVisibleColumns[key] = true
    })

    localVisibleColumns.value = safeVisibleColumns
    saveVisibleColumns()
  }

  const updateDisplayMode = (mode: string) => {
    currentWidthMode.value = mode as OriginalWidthMode
    saveDisplayMode()
  }

  const resetColumnConfiguration = () => {
    try {
      Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key))
    } catch (error) {
      console.warn('清空原始请求列配置失败:', error)
    }
    ORIGINAL_REQUEST_COLUMNS.forEach(col => {
      localColumnWidths.value[col.key] = col.width
      localVisibleColumns.value[col.key] = true
    })
    REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
      localVisibleColumns.value[key] = true
    })
    columnOrder.value = ORIGINAL_REQUEST_COLUMNS.map(col => col.key)
    currentWidthMode.value = 'standard'
    draggingColumnIndex.value = null
    dropTargetIndex.value = null
  }

  // 本地存储
  const saveColumnOrder = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.columnOrder, JSON.stringify(columnOrder.value))
    } catch (error) {
      console.warn('保存列顺序失败:', error)
    }
  }

  const saveVisibleColumns = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.visibleColumns, JSON.stringify(localVisibleColumns.value))
    } catch (error) {
      console.warn('保存列可见性失败:', error)
    }
  }

  const saveDisplayMode = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.displayMode, currentWidthMode.value)
    } catch (error) {
      console.warn('保存显示模式失败:', error)
    }
  }

  const saveColumnWidths = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.columnWidths, JSON.stringify(localColumnWidths.value))
    } catch (error) {
      console.warn('保存列宽度失败:', error)
    }
  }

  // 加载配置
  const loadConfiguration = () => {
    try {
      const savedOrder = localStorage.getItem(STORAGE_KEYS.columnOrder)
      if (savedOrder) {
        const parsedOrder = JSON.parse(savedOrder)
        if (Array.isArray(parsedOrder) && parsedOrder.length > 0) {
          columnOrder.value = parsedOrder
        }
      }

      const savedVisible = localStorage.getItem(STORAGE_KEYS.visibleColumns)
      if (savedVisible) {
        const parsedVisible = JSON.parse(savedVisible)
        if (typeof parsedVisible === 'object' && parsedVisible !== null) {
          localVisibleColumns.value = { ...localVisibleColumns.value, ...parsedVisible }
          REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
            localVisibleColumns.value[key] = true
          })
        }
      }

      const savedMode = localStorage.getItem(STORAGE_KEYS.displayMode)
      if (savedMode && ['minimal', 'compact', 'standard', 'extended', 'full'].includes(savedMode)) {
        currentWidthMode.value = savedMode as OriginalWidthMode
      }

      const savedWidths = localStorage.getItem(STORAGE_KEYS.columnWidths)
      if (savedWidths) {
        const parsedWidths = JSON.parse(savedWidths)
        if (typeof parsedWidths === 'object' && parsedWidths !== null) {
          localColumnWidths.value = { ...localColumnWidths.value, ...parsedWidths }
        }
      }
    } catch (error) {
      console.warn('加载配置失败:', error)
    }
  }

  onMounted(() => {
    loadConfiguration()
  })

  return {
    showColumnConfig,
    currentWidthMode,
    localVisibleColumns,
    columnOrder,
    visibleColumnList,
    draggingColumnIndex,
    dropTargetIndex,
    startColumnResize,
    startColumnDrag,
    endColumnDrag,
    handleColumnDragOver,
    handleColumnDragEnter,
    handleColumnDrop,
    updateVisibleColumns,
    updateDisplayMode,
    resetColumnConfiguration
  }
}
