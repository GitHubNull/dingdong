import { onUnmounted, ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'

export function useRequestListIntercept() {
  const interceptEnabled = ref(false)
  const interceptQueue = ref<RequestItem[]>([])
  const interceptMonitoringInterval = ref<ReturnType<typeof setInterval> | null>(null)

  // 监听拦截队列的方法
  const startInterceptQueueMonitoring = () => {
    // 使用WebSocket或定时器监听拦截队列
    const checkQueue = async () => {
      if (!interceptEnabled.value) return

      try {
        const queue = await requestsStore.getInterceptQueue()
        interceptQueue.value = queue
      } catch (error) {
        console.warn('获取拦截队列失败:', error)
      }
    }

    // 立即检查一次
    checkQueue()

    // 每秒检查一次拦截队列（生产环境应该使用WebSocket）
    const intervalId = setInterval(checkQueue, 1000)

    // 存储定时器ID以便清理
    if (!interceptMonitoringInterval.value) {
      interceptMonitoringInterval.value = intervalId
    }
  }

  const handleInterceptToggle = async (enabled: boolean) => {
    try {
      // 调用API启用/禁用拦截
      await requestsStore.toggleIntercept(enabled)
      interceptEnabled.value = enabled

      if (enabled) {
        // 开启拦截时，开始监听拦截队列
        startInterceptQueueMonitoring()
      } else {
        // 关闭拦截时，清空拦截队列
        interceptQueue.value = []
      }
    } catch (error) {
      console.error('切换拦截状态失败:', error)
      // 恢复开关状态
      interceptEnabled.value = !enabled
    }
  }

  // 拦截操作处理方法
  const handleForwardRequest = async (request: RequestItem) => {
    try {
      await requestsStore.handleInterceptedRequest(request.id, 'forward')

      // 从拦截队列中移除
      interceptQueue.value = interceptQueue.value.filter(r => r.id !== request.id)
    } catch (error) {
      console.error('转发请求失败:', error)
    }
  }

  const handleDropRequest = async (request: RequestItem) => {
    try {
      await requestsStore.handleInterceptedRequest(request.id, 'drop')

      // 从拦截队列中移除
      interceptQueue.value = interceptQueue.value.filter(r => r.id !== request.id)
    } catch (error) {
      console.error('丢弃请求失败:', error)
    }
  }

  const handleForwardAll = async () => {
    try {
      // 批量转发所有拦截的请求
      const forwardPromises = interceptQueue.value.map(request =>
        requestsStore.handleInterceptedRequest(request.id, 'forward')
      )

      await Promise.all(forwardPromises)

      // 清空拦截队列
      interceptQueue.value = []
    } catch (error) {
      console.error('批量转发失败:', error)
    }
  }

  const handleEditAndForward = (request: RequestItem) => {
    // 暂时先直接转发
    handleForwardRequest(request)
  }

  onUnmounted(() => {
    // 清理拦截监听定时器
    if (interceptMonitoringInterval.value) {
      clearInterval(interceptMonitoringInterval.value)
      interceptMonitoringInterval.value = null
    }
  })

  return {
    interceptEnabled,
    interceptQueue,
    handleInterceptToggle,
    handleForwardRequest,
    handleDropRequest,
    handleForwardAll,
    handleEditAndForward
  }
}
