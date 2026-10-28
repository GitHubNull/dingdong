import { computed, onMounted, ref, watch } from 'vue'
import type { TableColumn } from '../../types'

interface GTableColumnsProps {
  columns: TableColumn[]
  dataSource: any[]
  bordered?: boolean
  hoverable?: boolean
  size?: 'small' | 'medium' | 'large'
  columnWidths?: Record<string, number>
  rowKey?: string | ((record: any) => string)
}

export function useGTableColumns(props: GTableColumnsProps) {
  // 列宽调整状态
  const currentColumnWidths = ref<Record<string, number>>({})

  // 初始化列宽
  const initializeColumnWidths = () => {
    if (props.columnWidths) {
      currentColumnWidths.value = { ...props.columnWidths }
    } else if (props.columns) {
      props.columns.forEach(col => {
        if (col.key && col.width) {
          currentColumnWidths.value[col.key] = parseInt(col.width)
        }
      })
    }
  }

  // 组件挂载时初始化列宽
  onMounted(() => {
    initializeColumnWidths()
  })

  // 监听props变化
  watch(() => props.columnWidths, (newWidths) => {
    if (newWidths) {
      currentColumnWidths.value = { ...newWidths }
    }
  }, { deep: true })

  // 安全的数据和列，确保不会导致渲染错误
  const safeColumns = computed(() => {
    if (!props.columns || !Array.isArray(props.columns)) {
      return []
    }
    return props.columns.filter(col => col && typeof col === 'object' && col.key).map(col => ({
      ...col,
      width: `${currentColumnWidths.value[col.key] || parseInt(col.width || '100')}px`
    }))
  })

  const safeData = computed(() => {
    if (!props.dataSource || !Array.isArray(props.dataSource)) {
      return []
    }
    return props.dataSource.filter(item => item != null && typeof item === 'object')
  })

  // Table classes
  const tableClasses = computed(() => {
    const baseClasses = [
      'g-table',
      'w-full'
    ]

    if (props.bordered) {
      baseClasses.push('border border-gray-200')
    }

    if (props.size) {
      baseClasses.push(`g-table--${props.size}`)
    }

    return baseClasses.join(' ')
  })

  const getRowKey = (record: any, index: number): string => {
    const rowKey = props.rowKey ?? 'id'
    if (typeof rowKey === 'function') {
      return String(rowKey(record))
    }
    return String(record[rowKey] ?? index)
  }

  const getColumnValue = (record: any, column: TableColumn): any => {
    if (!record || !column) return ''
    const key = column.dataIndex || column.key

    // 直接从record中获取字段值，因为现在数据结构是标准的
    try {
      const value = record[key]
      return value !== undefined ? value : ''
    } catch {
      return ''
    }
  }

  // 单元格样式类
  const getCellClass = (record: any, column: TableColumn): string => {
    const classes = []

    if (column.align) {
      classes.push(`text-${column.align}`)
    }

    if (props.hoverable) {
      classes.push('hover:bg-gray-50')
    }

    // 根据数据类型添加特定样式
    const value = getColumnValue(record, column)
    if (typeof value === 'number') {
      classes.push('font-mono')
    }

    return classes.join(' ')
  }

  // 表头单元格样式类
  const getHeaderCellClass = (column: TableColumn, sortKey: string): string => {
    const classes = []

    if (column.sortable) {
      classes.push('cursor-pointer', 'select-none')
    }

    if (sortKey === column.key) {
      classes.push('bg-blue-50')
    }

    return classes.join(' ')
  }

  return {
    currentColumnWidths,
    safeColumns,
    safeData,
    tableClasses,
    getRowKey,
    getColumnValue,
    getCellClass,
    getHeaderCellClass
  }
}
