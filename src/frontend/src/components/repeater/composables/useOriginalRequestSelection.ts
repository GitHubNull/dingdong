import type { Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { useRequestSelection } from '@/composables/useRequestSelection'
import { useI18n } from 'vue-i18n'
import { repeaterViewStore } from '@/stores/repeaterView'

interface UseOriginalRequestSelectionOptions {
  requests: Ref<RequestItem[]>
  onSelect: (request: RequestItem) => void
  onMultiSelect: (requestIds: string[]) => void
  onDeleteSelected: (requestIds: (string | number)[]) => void
}

/**
 * 原始请求列表的选择交互：多选、全选、行点击与删除确认。
 * 复用通用 useRequestSelection，保持原有 emit 语义。
 */
export function useOriginalRequestSelection(options: UseOriginalRequestSelectionOptions) {
  const { t } = useI18n()
  const { requests, onSelect, onMultiSelect, onDeleteSelected } = options

  const {
    selectedIds,
    selectAllState,
    isIndeterminate,
    toggleSelection,
    handleSelectAll,
    isSelected,
    clearSelection,
    selectItems
  } = useRequestSelection(requests, {
    selectedIds: repeaterViewStore.selectedOriginalIds,
    onSelectionChange: (ids, items) => {
      onMultiSelect([...ids])
      if (ids.size === 1 && items.length === 1) {
        onSelect(items[0])
      }
    }
  })

  const handleRowSelect = (request: RequestItem, event: MouseEvent) => {
    toggleSelection(String(request.id), event)
  }

  const handleRowClick = (request: RequestItem, event: MouseEvent) => {
    if (!event.ctrlKey && !event.shiftKey) {
      selectItems([String(request.id)])
    } else {
      toggleSelection(String(request.id), event)
    }
  }

  const handleDeleteSelected = () => {
    if (selectedIds.value.size === 0) {
      return
    }

    const count = selectedIds.value.size
    const message = t('repeater.origList.confirmDeleteSelected', { count })

    if (confirm(message)) {
      onDeleteSelected([...selectedIds.value])
      clearSelection()
    }
  }

  return {
    selectedIds,
    selectAllState,
    isIndeterminate,
    isSelected,
    handleSelectAll,
    handleRowSelect,
    handleRowClick,
    handleDeleteSelected
  }
}
