import { computed, ref, watch } from 'vue'

import { i18n } from '@/i18n'

export interface ColumnConfigColumn {
  key: string
  label: string
  visibility: string
  description?: string
}

export interface ColumnConfigStateOptions<T extends ColumnConfigColumn> {
  show: () => boolean
  visibleColumns: () => Record<string, boolean> | undefined
  columnOrder: () => string[] | undefined
  currentDisplayMode?: () => string | undefined
  columns: () => T[]
  requiredColumns: () => string[]
  storageKeys: () => string[]
  defaultMode?: string
  fallbackToAllColumns?: boolean
}

const MODE_ORDER = ['minimal', 'compact', 'standard', 'extended', 'full']

export function useColumnConfigState<T extends ColumnConfigColumn>(options: ColumnConfigStateOptions<T>) {
  // 响应式数据
  const localVisibleColumns = ref<Record<string, boolean>>({})
  const currentMode = ref<string>(options.defaultMode ?? 'standard')

  // 检查是否为必选字段
  const isRequiredColumn = (key: string): boolean => {
    return options.requiredColumns().includes(key)
  }

  // 初始化数据
  const initLocalData = () => {
    // 从 props 初始化数据
    const visibleColumns = options.visibleColumns()
    if (visibleColumns && typeof visibleColumns === 'object') {
      localVisibleColumns.value = { ...visibleColumns }
    } else {
      // 默认显示所有列
      options.columns().forEach(col => {
        localVisibleColumns.value[col.key] = true
      })
    }

    // 确保必选字段始终显示
    options.requiredColumns().forEach(key => {
      localVisibleColumns.value[key] = true
    })

    const displayMode = options.currentDisplayMode?.()
    if (displayMode) {
      currentMode.value = displayMode
    }
  }

  // 立即初始化
  initLocalData()

  // 监听 props 变化
  watch(() => options.show(), (newVal) => {
    if (newVal) {
      // 每次打开时重新初始化数据
      initLocalData()
    }
  })

  watch(() => options.visibleColumns(), (newVal) => {
    if (newVal && typeof newVal === 'object') {
      localVisibleColumns.value = { ...newVal }
    }
  }, { deep: true, immediate: true })

  watch(() => options.currentDisplayMode?.(), (newVal) => {
    if (newVal) {
      currentMode.value = newVal
    }
  })

  // 根据顺序排列的列
  const orderedColumns = computed<T[]>(() => {
    try {
      const columnMap = new Map(options.columns().map(col => [col.key, col]))
      const rawOrder = options.columnOrder()
      const fallbackOrder = options.columns().map(col => col.key)
      const order = rawOrder && (rawOrder.length > 0 || options.fallbackToAllColumns === false)
        ? rawOrder
        : fallbackOrder
      return order
        .map(key => columnMap.get(key))
        .filter((col): col is T => Boolean(col))
    } catch (error) {
      console.error('Error in orderedColumns computed:', error)
      return options.columns()
    }
  })

  // 可见字段数量统计
  const visibleColumnCount = computed(() => {
    return Object.values(localVisibleColumns.value).filter(visible => visible === true).length
  })

  // 列可见性切换
  const toggleColumnVisibility = (key: string, event: Event) => {
    // 阻止必选字段被取消选择
    if (isRequiredColumn(key)) {
      console.warn(`字段 ${key} 是必选字段，不能隐藏`)
      return
    }

    const target = event.target as HTMLInputElement
    localVisibleColumns.value[key] = target.checked
  }

  // 应用预设
  const applyPreset = (preset: { visibleColumns: Record<string, boolean>; mode?: string }) => {
    localVisibleColumns.value = { ...preset.visibleColumns }
    // 确保必选字段始终显示
    options.requiredColumns().forEach(key => {
      localVisibleColumns.value[key] = true
    })
    if (preset.mode) currentMode.value = preset.mode
  }

  // 更新显示模式
  const updateDisplayMode = () => {
    // 根据显示模式自动调整可见列
    const currentIndex = MODE_ORDER.indexOf(currentMode.value)

    const newVisibleColumns: Record<string, boolean> = {}
    options.columns().forEach(col => {
      const colIndex = MODE_ORDER.indexOf(col.visibility)
      newVisibleColumns[col.key] = colIndex <= currentIndex
    })

    // 确保必选字段始终显示
    options.requiredColumns().forEach(key => {
      newVisibleColumns[key] = true
    })

    localVisibleColumns.value = newVisibleColumns
  }

  // 重置为默认配置
  const resetToDefault = () => {
    localVisibleColumns.value = options.columns().reduce((acc, col) => {
      acc[col.key] = true
      return acc
    }, {} as Record<string, boolean>)

    currentMode.value = 'standard'
  }

  // 清空存储的配置
  const clearStoredConfig = () => {
    try {
      options.storageKeys().forEach(key => localStorage.removeItem(key))
      resetToDefault()
      alert(i18n.global.t('request.toast.colConfigCleared'))
    } catch (error) {
      console.warn('清空配置失败:', error)
    }
  }

  return {
    localVisibleColumns,
    currentMode,
    isRequiredColumn,
    orderedColumns,
    visibleColumnCount,
    toggleColumnVisibility,
    applyPreset,
    updateDisplayMode,
    resetToDefault,
    clearStoredConfig
  }
}
