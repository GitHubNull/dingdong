import { ref } from 'vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS } from '../config/columnDefinitions'

const DEFAULT_STORAGE_PREFIX = 'requestList.'

export interface RequestListColumnOptions {
  storagePrefix?: string
  defaultVisible?: Record<string, boolean>
}

export function useRequestListColumns(options: RequestListColumnOptions = {}) {
  const storagePrefix = options.storagePrefix ?? DEFAULT_STORAGE_PREFIX
  const visibleColumnsKey = `${storagePrefix}visibleColumns`
  const columnOrderKey = `${storagePrefix}columnOrder`
  const displayModeKey = `${storagePrefix}displayMode`
  // 列配置 - 使用新的20字段定义，默认显示所有字段
  const localColumnWidths = ref<Record<string, number>>({})
  const localVisibleColumns = ref<Record<string, boolean>>({})
  const columnOrder = ref<string[]>(REQUEST_COLUMNS.map(col => col.key))

  // 初始化列配置 - 优先从 localStorage 加载用户设置
  const loadColumnConfiguration = () => {
    try {
      // 从 localStorage 加载列配置
      const savedVisibleColumns = localStorage.getItem(visibleColumnsKey)
      const savedColumnOrder = localStorage.getItem(columnOrderKey)

      if (savedVisibleColumns) {
        const parsed = JSON.parse(savedVisibleColumns)
        Object.assign(localVisibleColumns.value, parsed)
      }

      if (savedColumnOrder) {
        columnOrder.value = JSON.parse(savedColumnOrder)
      }
    } catch {
      // localStorage 加载失败，使用默认配置
    }

    // 初始化列宽度和默认可见性
    REQUEST_COLUMNS.forEach(col => {
      localColumnWidths.value[col.key] = col.width

      // 如果 localStorage 中没有配置，使用列的默认可见性设置
      if (localVisibleColumns.value[col.key] === undefined) {
        localVisibleColumns.value[col.key] =
          options.defaultVisible?.[col.key] ?? col.defaultVisible ?? true
      }
    })

    // 确保必选字段始终显示
    REQUIRED_COLUMNS.forEach(key => {
      localVisibleColumns.value[key] = true
    })
  }

  loadColumnConfiguration()

  const tableRefreshKey = ref(0)
  const refreshTable = () => {
    tableRefreshKey.value++
  }

  const handleColumnResize = (column: string, width: number) => {
    localColumnWidths.value[column] = width
  }

  // 列配置更新方法
  const updateVisibleColumns = (visibleColumns: Record<string, boolean>) => {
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
      localStorage.setItem(visibleColumnsKey, JSON.stringify(safeVisibleColumns))
    } catch (error) {
      console.warn('保存列可见性失败:', error)
    }
  }

  const handleColumnReorder = (newOrder: string[]) => {
    // 更新列顺序
    columnOrder.value = [...newOrder]

    // 强制刷新表格以应用新的列顺序
    tableRefreshKey.value++

    // 持久化保存列顺序到 localStorage
    try {
      localStorage.setItem(columnOrderKey, JSON.stringify(newOrder))
    } catch (error) {
      console.warn('保存列顺序失败:', error)
    }
  }

  const resetColumnConfiguration = () => {
    try {
      localStorage.removeItem(visibleColumnsKey)
      localStorage.removeItem(columnOrderKey)
      localStorage.removeItem(displayModeKey)
    } catch (error) {
      console.warn('清空列配置失败:', error)
    }
    columnOrder.value = REQUEST_COLUMNS.map(col => col.key)
    localVisibleColumns.value = {}
    localColumnWidths.value = {}
    loadColumnConfiguration()
    tableRefreshKey.value++
  }

  return {
    localColumnWidths,
    localVisibleColumns,
    columnOrder,
    tableRefreshKey,
    refreshTable,
    handleColumnResize,
    updateVisibleColumns,
    handleColumnReorder,
    resetColumnConfiguration
  }
}
