import { computed, ref } from 'vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS, type WidthMode } from '../config/columnDefinitions'

const VISIBLE_COLUMNS_KEY = 'requestList.visibleColumns'
const DISPLAY_MODE_KEY = 'requestList.displayMode'
const COLUMN_ORDER_KEY = 'requestList.columnOrder'
const COLUMN_WIDTHS_KEY = 'requestList.columnWidths'

export function useRequestListColumns() {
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
      const savedVisibleColumns = localStorage.getItem(VISIBLE_COLUMNS_KEY)
      const savedDisplayMode = localStorage.getItem(DISPLAY_MODE_KEY)
      const savedColumnOrder = localStorage.getItem(COLUMN_ORDER_KEY)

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
    } catch {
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
      REQUEST_COLUMNS.forEach(col => {
        localVisibleColumns.value[col.key] = col.defaultVisible ?? true
      })
      // 保存新配置
      localStorage.setItem(VISIBLE_COLUMNS_KEY, JSON.stringify(localVisibleColumns.value))
    }
  }

  // 启动时强制显示所有字段并清理历史缓存（保持原有初始化行为）
  const forceResetAtStartup = () => {
    const forceVisibleColumns: Record<string, boolean> = {}
    REQUEST_COLUMNS.forEach(col => {
      forceVisibleColumns[col.key] = true
    })
    localVisibleColumns.value = forceVisibleColumns

    try {
      localStorage.removeItem(VISIBLE_COLUMNS_KEY)
      localStorage.removeItem(COLUMN_WIDTHS_KEY)
      localStorage.removeItem(DISPLAY_MODE_KEY)
    } catch (e) {
      console.warn('清理localStorage失败:', e)
    }
  }

  // 先执行强制重置，再加载配置
  forceResetAtStartup()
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
      localStorage.setItem(VISIBLE_COLUMNS_KEY, JSON.stringify(safeVisibleColumns))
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
      localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(newOrder))
    } catch (error) {
      console.warn('保存列顺序失败:', error)
    }
  }

  const updateDisplayMode = (mode: WidthMode) => {
    // 更新显示模式
    currentWidthMode.value = mode

    // 只保存显示模式，不自动修改用户的列配置
    try {
      localStorage.setItem(DISPLAY_MODE_KEY, mode)
    } catch (error) {
      console.warn('保存显示模式失败:', error)
    }
  }

  return {
    localColumnWidths,
    localVisibleColumns,
    columnOrder,
    effectiveDisplayMode,
    tableRefreshKey,
    refreshTable,
    handleColumnResize,
    updateVisibleColumns,
    handleColumnReorder,
    updateDisplayMode
  }
}
