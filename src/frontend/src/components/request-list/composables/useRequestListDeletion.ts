import { ref, type ComputedRef, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { toast } from '@/composables/useToast'
import { useI18n } from 'vue-i18n'

interface RequestListDeletionOptions {
  selectedIds: Ref<Set<string>>
  selectedItems: ComputedRef<RequestItem[]>
  clearSelection: () => void
  onDeleted: (requestIds: string[]) => void
}

export function useRequestListDeletion(options: RequestListDeletionOptions) {
  const { t } = useI18n()
  const showDeleteConfirm = ref(false)
  const deleteProgress = ref({ show: false, current: 0, total: 0 })
  const undoDeleteTimer = ref<ReturnType<typeof setTimeout> | null>(null)
  const recentlyDeleted = ref<{ requests: RequestItem[], timestamp: number } | null>(null)

  const handleDeleteConfirmed = async () => {
    const idsToDelete = Array.from(options.selectedIds.value)
    const requestsToDelete = options.selectedItems.value.slice() // 复制一份用于撤销

    showDeleteConfirm.value = false

    // 显示删除进度
    deleteProgress.value = { show: true, current: 0, total: idsToDelete.length }

    try {
      // 模拟批量删除进度（如果删除的请求很多）
      if (idsToDelete.length > 10) {
        for (let i = 0; i < idsToDelete.length; i += 10) {
          const batch = idsToDelete.slice(i, i + 10)
          await requestsStore.deleteRequests(batch)
          deleteProgress.value.current = Math.min(i + 10, idsToDelete.length)

          // 给用户看到进度的时间
          if (i + 10 < idsToDelete.length) {
            await new Promise(resolve => setTimeout(resolve, 100))
          }
        }
      } else {
        await requestsStore.deleteRequests(idsToDelete)
        deleteProgress.value.current = idsToDelete.length
      }

      // 隐藏删除进度
      deleteProgress.value.show = false

      // 设置撤销状态
      recentlyDeleted.value = {
        requests: requestsToDelete,
        timestamp: Date.now()
      }

      // 30秒后自动清除撤销状态
      undoDeleteTimer.value = setTimeout(() => {
        clearUndoState()
      }, 30000)

      options.onDeleted(idsToDelete)
      options.clearSelection()

      toast.success(t('request.toast.deleted', { count: idsToDelete.length }), {
        title: t('request.toast.deleteOkTitle'),
        duration: 3000
      })
    } catch (error) {
      console.error('删除请求失败:', error)
      deleteProgress.value.show = false

      // 显示错误提示
      toast.error(t('request.toast.deleteFail', { msg: error instanceof Error ? error.message : t('request.toast.unknownError') }))
    }
  }

  const deleteRequests = async (requestIds: string[]) => {
    try {
      await requestsStore.deleteRequests(requestIds)
      options.onDeleted(requestIds)
      options.clearSelection()
    } catch (error) {
      console.error('删除请求失败:', error)
    }
  }

  // 撤销删除
  const handleUndoDelete = () => {
    if (!recentlyDeleted.value) return

    // 清除撤销状态
    clearUndoState()
  }

  // 清除撤销状态
  const clearUndoState = () => {
    if (undoDeleteTimer.value) {
      clearTimeout(undoDeleteTimer.value)
      undoDeleteTimer.value = null
    }
    recentlyDeleted.value = null
  }

  return {
    showDeleteConfirm,
    deleteProgress,
    recentlyDeleted,
    handleDeleteConfirmed,
    deleteRequests,
    handleUndoDelete,
    clearUndoState
  }
}
