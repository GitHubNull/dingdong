import type { ComputedRef, Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { useRequestSelection } from '@/composables/useRequestSelection'
import type { SendToComparerOptions } from '@/components/comparer/sendToComparer'

interface RequestListSelectionWiringOptions {
  requests: ComputedRef<RequestItem[]>
  onRequestSelect: (request: RequestItem) => void
  onSendToRepeater: (requests: RequestItem[]) => void
  onSendToIntruder: (requests: RequestItem[]) => void
  onSendToMock: (requests: RequestItem[]) => void
  onSendToHammer: (requests: RequestItem[]) => void
  onSendToAuthz: (requests: RequestItem[]) => void
  onSendToComparer: (requests: RequestItem[], opts?: SendToComparerOptions) => void
  /** 外部选择状态（跨模块挂载保留） */
  selectedIds?: Ref<Set<string>>
  currentSelectedId?: Ref<string | null>
  onClearSelection?: () => void
}

export function useRequestListSelectionWiring(options: RequestListSelectionWiringOptions) {
  // 使用组合式函数 - 基于过滤后的请求
  const selection = useRequestSelection(options.requests, {
    selectedIds: options.selectedIds,
    currentSelectedId: options.currentSelectedId,
    onSelectionChange: (_ids, items) => {
      // 选择变化时的回调处理
      if (items.length === 1) {
        options.onRequestSelect(items[0])
      }
    }
  })

  const clearSelection = () => {
    selection.clearSelection()
    options.onClearSelection?.()
  }

  const handleRowSelect = (request: RequestItem, event: MouseEvent) => {
    selection.toggleSelection(String(request.id), event)
  }

  const handleRowClick = (request: RequestItem, event: MouseEvent) => {
    if (!event.ctrlKey && !event.shiftKey) {
      selection.setCurrent(String(request.id))
      options.onRequestSelect(request)
    }
  }

  const sendToRepeater = (requests?: RequestItem[]) => {
    const requestsToSend = requests || selection.selectedItems.value
    options.onSendToRepeater(requestsToSend)
  }

  const handleSendToRepeater = (request: RequestItem) => {
    sendToRepeater([request])
  }

  const handleBatchSendToRepeater = () => {
    sendToRepeater(selection.selectedItems.value)
  }

  const sendToIntruder = (requests?: RequestItem[]) => {
    options.onSendToIntruder(requests || selection.selectedItems.value)
  }

  const handleSendToIntruder = (request: RequestItem) => {
    sendToIntruder([request])
  }

  const handleBatchSendToIntruder = () => {
    sendToIntruder(selection.selectedItems.value)
  }

  const sendToMock = (requests?: RequestItem[]) => {
    options.onSendToMock(requests || selection.selectedItems.value)
  }

  const handleSendToMock = (request: RequestItem) => {
    sendToMock([request])
  }

  const handleBatchSendToMock = () => {
    sendToMock(selection.selectedItems.value)
  }

  const handleSendToHammer = (request: RequestItem) => {
    options.onSendToHammer([request])
  }

  const sendToAuthz = (requests?: RequestItem[]) => {
    options.onSendToAuthz(requests || selection.selectedItems.value)
  }

  const handleSendToAuthz = (request: RequestItem) => {
    sendToAuthz([request])
  }

  const handleBatchSendToAuthz = () => {
    sendToAuthz(selection.selectedItems.value)
  }

  const sendToComparer = (requests?: RequestItem[], opts?: SendToComparerOptions) => {
    options.onSendToComparer(requests || selection.selectedItems.value, opts)
  }

  const handleSendToComparer = (request: RequestItem, opts: SendToComparerOptions) => {
    sendToComparer([request], opts)
  }

  const handleBatchSendToComparer = (opts: SendToComparerOptions) => {
    sendToComparer(selection.selectedItems.value, opts)
  }

  return {
    selectedIds: selection.selectedIds,
    currentSelectedId: selection.currentSelectedId,
    selectedItems: selection.selectedItems,
    isIndeterminate: selection.isIndeterminate,
    selectAllState: selection.selectAllState,
    handleSelectAll: selection.handleSelectAll,
    clearSelection,
    setCurrent: selection.setCurrent,
    syncSelection: selection.syncSelection,
    handleRowSelect,
    handleRowClick,
    sendToRepeater,
    handleSendToRepeater,
    handleBatchSendToRepeater,
    sendToIntruder,
    handleSendToIntruder,
    handleBatchSendToIntruder,
    sendToMock,
    handleSendToMock,
    handleBatchSendToMock,
    handleSendToHammer,
    sendToAuthz,
    handleSendToAuthz,
    handleBatchSendToAuthz,
    sendToComparer,
    handleSendToComparer,
    handleBatchSendToComparer
  }
}
