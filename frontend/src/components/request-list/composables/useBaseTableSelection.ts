import { computed, ref } from 'vue'
import type { RequestItem } from '@/services/api'

interface BaseTableSelectionOptions {
  data: () => RequestItem[]
  rowKey: () => string | undefined
  emitSelectionChange: (selection: RequestItem[]) => void
}

export function useBaseTableSelection(options: BaseTableSelectionOptions) {
  // 选择状态
  const selectedItems = ref<Set<string>>(new Set())

  const selectedCount = computed(() => selectedItems.value.size)

  const isAllSelected = computed(() => {
    return options.data().length > 0 && selectedItems.value.size === options.data().length
  })

  const isIndeterminate = computed(() => {
    return selectedItems.value.size > 0 && selectedItems.value.size < options.data().length
  })

  const getRowId = (record: RequestItem): string => {
    return String(record[(options.rowKey() ?? 'id') as keyof RequestItem])
  }

  const isSelected = (record: RequestItem): boolean => {
    return selectedItems.value.has(getRowId(record))
  }

  const getSelectedRecords = (): RequestItem[] => {
    return options.data().filter(item => selectedItems.value.has(getRowId(item)))
  }

  const emitSelectionChange = () => {
    options.emitSelectionChange(getSelectedRecords())
  }

  const clearSelection = () => {
    selectedItems.value.clear()
  }

  const toggleSelect = (record: RequestItem, selected: boolean) => {
    const id = getRowId(record)
    if (selected) {
      selectedItems.value.add(id)
    } else {
      selectedItems.value.delete(id)
    }
    emitSelectionChange()
  }

  const toggleSelectAll = (selected: boolean) => {
    if (selected) {
      options.data().forEach(item => {
        selectedItems.value.add(getRowId(item))
      })
    } else {
      selectedItems.value.clear()
    }
    emitSelectionChange()
  }

  return {
    selectedCount,
    isAllSelected,
    isIndeterminate,
    isSelected,
    toggleSelect,
    toggleSelectAll,
    getSelectedRecords,
    clearSelection
  }
}
