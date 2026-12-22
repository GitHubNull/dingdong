/**
 * 请求选择逻辑组合式函数
 * 提供多选、全选等选择功能
 */

import { ref, computed, type Ref } from 'vue'
import type { RequestItem } from '../services/api'

export interface UseRequestSelectionOptions {
  /** 是否启用多选模式 */
  multiSelect?: boolean
  /** 选择变化回调 */
  onSelectionChange?: (selectedIds: Set<string>, selectedItems: RequestItem[]) => void
  /** 外部提供的勾选集合（用于跨组件挂载保留选择状态） */
  selectedIds?: Ref<Set<string>>
  /** 外部提供的当前单选行 id */
  currentSelectedId?: Ref<string | null>
}

export function useRequestSelection(
  requests: Ref<RequestItem[]>,
  options: UseRequestSelectionOptions = {}
) {
  const { multiSelect = true, onSelectionChange } = options
  
  // 选中的ID集合
  const selectedIds = options.selectedIds ?? ref<Set<string>>(new Set())
  
  // 当前单选的ID
  const currentSelectedId = options.currentSelectedId ?? ref<string | null>(null)
  
  // 计算属性：选中的请求项
  const selectedItems = computed(() => {
    return requests.value.filter(request => selectedIds.value.has(String(request.id)))
  })
  
  // 计算属性：是否全选状态
  const isAllSelected = computed(() => {
    return requests.value.length > 0 && selectedIds.value.size === requests.value.length
  })
  
  // 计算属性：是否部分选中状态
  const isIndeterminate = computed(() => {
    return selectedIds.value.size > 0 && selectedIds.value.size < requests.value.length
  })
  
  // 计算属性：全选框状态
  const selectAllState = computed({
    get: () => isAllSelected.value,
    set: (value: boolean) => {
      handleSelectAll(value)
    }
  })
  
  /**
   * 切换单个项目的选中状态
   */
  const toggleSelection = (requestId: string, _event?: MouseEvent) => {
    if (!multiSelect) {
      // 单选模式
      if (currentSelectedId.value === requestId) {
        currentSelectedId.value = null
        selectedIds.value.clear()
      } else {
        currentSelectedId.value = requestId
        selectedIds.value.clear()
        selectedIds.value.add(requestId)
      }
    } else {
      // 多选模式 - 直接切换选中状态（checkbox行为）
      if (selectedIds.value.has(requestId)) {
        selectedIds.value.delete(requestId)
        // 如果取消选中的是当前项，清除当前项
        if (currentSelectedId.value === requestId) {
          currentSelectedId.value = null
        }
      } else {
        selectedIds.value.add(requestId)
        currentSelectedId.value = requestId
      }
    }
    
    // 强制触发响应式更新
    selectedIds.value = new Set(selectedIds.value)
    
    // 触发回调
    onSelectionChange?.(selectedIds.value, selectedItems.value)
  }
  
  /**
   * 处理全选/取消全选
   */
  const handleSelectAll = (selected: boolean) => {
    if (selected) {
      // 全选
      requests.value.forEach(request => {
        selectedIds.value.add(String(request.id))
      })
    } else {
      // 取消全选
      selectedIds.value.clear()
      currentSelectedId.value = null
    }
    
    // 强制触发响应式更新
    selectedIds.value = new Set(selectedIds.value)
    
    onSelectionChange?.(selectedIds.value, selectedItems.value)
  }
  
  /**
   * 清空所有选择
   */
  const clearSelection = () => {
    selectedIds.value.clear()
    currentSelectedId.value = null
    // 强制触发响应式更新
    selectedIds.value = new Set(selectedIds.value)
    onSelectionChange?.(selectedIds.value, selectedItems.value)
  }

  /**
   * 设置当前详情项（不影响勾选集合）
   */
  const setCurrent = (requestId: string | null) => {
    currentSelectedId.value = requestId
  }

  /**
   * 同步选择集合（表格勾选列使用，不改变当前详情项）
   */
  const syncSelection = (requestIds: string[]) => {
    selectedIds.value = new Set(requestIds.map(String))
  }
  
  /**
   * 选择指定的请求项
   */
  const selectItems = (requestIds: string[]) => {
    selectedIds.value.clear()
    requestIds.forEach(id => selectedIds.value.add(id))
    currentSelectedId.value = requestIds[requestIds.length - 1] || null
    // 强制触发响应式更新
    selectedIds.value = new Set(selectedIds.value)
    onSelectionChange?.(selectedIds.value, selectedItems.value)
  }
  
  /**
   * 反选
   */
  const invertSelection = () => {
    const newSelection = new Set<string>()
    requests.value.forEach(request => {
      if (!selectedIds.value.has(String(request.id))) {
        newSelection.add(String(request.id))
      }
    })
    selectedIds.value = newSelection
    onSelectionChange?.(selectedIds.value, selectedItems.value)
  }
  
  /**
   * 检查是否选中指定项
   */
  const isSelected = (requestId: string) => {
    return selectedIds.value.has(requestId)
  }
  
  /**
   * 检查是否是当前选中项（用于高亮显示）
   */
  const isCurrent = (requestId: string) => {
    return currentSelectedId.value === requestId
  }
  
  return {
    // 状态
    selectedIds,
    currentSelectedId,
    selectedItems,
    isAllSelected,
    isIndeterminate,
    selectAllState,
    
    // 方法
    toggleSelection,
    handleSelectAll,
    clearSelection,
    setCurrent,
    syncSelection,
    selectItems,
    invertSelection,
    isSelected,
    isCurrent
  }
}