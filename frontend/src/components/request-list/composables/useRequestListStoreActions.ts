import { onMounted } from 'vue'
import { requestsStore } from '@/stores/requests'

export function useRequestListStoreActions(clearSelection: () => void) {
  const handleResetSequence = async () => {
    try {
      await requestsStore.resetSequenceNumbers()
    } catch (error) {
      console.error('重置序号失败:', error)
    }
  }

  const handleClearHistory = async () => {
    try {
      // 清空所有请求历史
      await requestsStore.clearRequests()

      // 清除选中状态
      clearSelection()
    } catch (error) {
      console.error('清空历史失败:', error)
    }
  }

  onMounted(() => {
    // 初始化时加载请求数据
    requestsStore.loadRequests()
  })

  return {
    handleResetSequence,
    handleClearHistory
  }
}
