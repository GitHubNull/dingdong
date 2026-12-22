import { computed, ref, type ComputedRef } from 'vue'
import type { TableColumn } from '../../types'

export type TableSortOrder = 'asc' | 'desc' | null

export interface GTableSortControl {
  sortKey?: () => string | undefined
  sortOrder?: () => TableSortOrder | undefined
}

function nextSortState(currentKey: string, currentOrder: TableSortOrder, columnKey: string): {
  key: string
  order: TableSortOrder
} {
  if (currentKey !== columnKey) return { key: columnKey, order: 'asc' }
  if (currentOrder === 'asc') return { key: columnKey, order: 'desc' }
  if (currentOrder === 'desc') return { key: '', order: null }
  return { key: columnKey, order: 'asc' }
}

export function useGTableSort(
  safeData: ComputedRef<any[]>,
  safeColumns: ComputedRef<TableColumn[]>,
  getColumnValue: (record: any, column: TableColumn) => any,
  emitSortChange: (sortKey: string, sortOrder: TableSortOrder) => void,
  control?: GTableSortControl
) {
  // 非受控模式的内部排序状态
  const innerSortKey = ref('')
  const innerSortOrder = ref<TableSortOrder>(null)

  const controlled = computed(() => control?.sortKey?.() !== undefined)
  const sortKey = computed(() => (
    controlled.value ? control?.sortKey?.() ?? '' : innerSortKey.value
  ))
  const sortOrder = computed<TableSortOrder>(() => (
    controlled.value ? control?.sortOrder?.() ?? null : innerSortOrder.value
  ))

  const sortedData = computed(() => {
    if (!safeData.value.length) return safeData.value
    if (!sortKey.value || !sortOrder.value) return safeData.value

    const column = safeColumns.value.find(col => col.key === sortKey.value)
    if (!column) return safeData.value

    const valueOf = (record: any): any => (
      column.sortValue ? column.sortValue(record) : getColumnValue(record, column)
    )
    const data = [...safeData.value]

    return data.sort((a, b) => {
      const aVal = valueOf(a)
      const bVal = valueOf(b)
      let result = 0
      if (aVal < bVal) result = -1
      else if (aVal > bVal) result = 1
      return sortOrder.value === 'desc' ? -result : result
    })
  })

  const handleSort = (columnKey: string) => {
    const next = nextSortState(sortKey.value, sortOrder.value, columnKey)
    if (!controlled.value) {
      innerSortKey.value = next.key
      innerSortOrder.value = next.order
    }
    emitSortChange(next.key, next.order)
  }

  const handleHeaderClick = (column: TableColumn) => {
    if (column.sortable) {
      handleSort(column.key)
    }
  }

  return {
    sortKey,
    sortOrder,
    sortedData,
    handleHeaderClick
  }
}
