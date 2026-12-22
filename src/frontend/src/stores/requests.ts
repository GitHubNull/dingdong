import { i18n } from '@/i18n'
import { ref } from 'vue'
import { type RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { createRequestBatchBuffer, createResponseUpdateQueue, mergeRequestBatch } from './requestBatch'
import { applyResponseUpdate, createCapturedRequest } from './requestEvents'
import {
  computeRequestStats,
  computeStatsForTimeRange,
  filterErrorRequests,
  filterSlowRequests
} from './requestStats'

let ipcInitialized = false
const captureBuffer = createRequestBatchBuffer()
// 响应事件可能先于请求批次落表，先暂存，入表时再合并
const pendingResponses = new Map<string, any>()
const revisions = ref<Record<string, number>>({})

function bumpRevision(id: string | number): void {
  const key = String(id)
  revisions.value[key] = (revisions.value[key] || 0) + 1
}

function resetRevisions(requests: RequestItem[]): void {
  revisions.value = Object.fromEntries(requests.map(request => [String(request.id), 1]))
}

function removeRevisions(ids: string[]): void {
  for (const id of ids) {
    delete revisions.value[id]
    pendingResponses.delete(id)
  }
}

function withPendingResponse(request: RequestItem): RequestItem {
  const response = pendingResponses.get(String(request.id))
  if (!response) return request
  pendingResponses.delete(String(request.id))
  return applyResponseUpdate(request, response)
}

let ipcListenersRegistered = false

function registerIpcListeners() {
  if (ipcListenersRegistered) return
  ipcListenersRegistered = true
  ipcApiService.onRequestCaptured((payload) => {
    const request = createCapturedRequest(payload)
    if (request) requestsStore.queueRequest(request)
  })
  ipcApiService.onResponseCaptured((response) => {
    responseQueue.push(response.request_id ?? response.requestId, response)
  })
  ipcApiService.onRequestUpdated((data) => {
    const id = String(data?.id ?? '')
    if (!id) return
    const target = requestsStore.requests.value.find((item) => String(item.id) === id)
    if (!target) return
    if (typeof data.note === 'string') target.note = data.note
    if (typeof data.color === 'string') target.color = data.color
    bumpRevision(id)
  })
  ipcApiService.onReconnected(() => {
    void requestsStore.loadRequests().then(() => {
      requestsStore.ipcConnected.value = true
    }).catch((error) => {
      console.error('❌ Web 调试重连后加载请求失败:', error)
    })
  })
}

// 全局请求数据存储
export const requestsStore = {
  // 请求列表
  requests: ref<RequestItem[]>([]),
  revisions,
  loading: ref(false),
  ipcConnected: ref(false),
  // 从后端加载请求数据
  async loadRequests() {
    try {
      this.loading.value = true
      const requests = await ipcApiService.getRequests(1000, 0)
      this.requests.value = requests
      resetRevisions(requests)
      return requests
    } catch (error) {
      console.error('❌ 加载请求失败:', error)
      this.requests.value = []
      throw error
    } finally {
      this.loading.value = false
    }
  },

  addRequest(request: RequestItem) {
    if (this.requests.value.some(item => String(item.id) === String(request.id))) return
    this.requests.value.unshift(withPendingResponse(request))
    bumpRevision(request.id)
    if (this.requests.value.length > 2000) {
      const removed = this.requests.value.slice(2000).map(item => String(item.id))
      this.requests.value = this.requests.value.slice(0, 2000)
      removeRevisions(removed)
    }
  },

  queueRequest(request: RequestItem) {
    if (this.requests.value.some(item => String(item.id) === String(request.id))) return
    captureBuffer.enqueue(request, (batch) => {
      this.requests.value = mergeRequestBatch(this.requests.value, batch.map(withPendingResponse))
      batch.forEach(item => bumpRevision(item.id))
    })
  },

  // 更新请求（当收到响应时）
  updateRequest(requestId: string | number, response: any) {
    if (requestId === undefined || requestId === null) return
    const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
    if (index !== -1) {
      this.requests.value[index] = applyResponseUpdate(this.requests.value[index], response)
      bumpRevision(requestId)
      return
    }
    // 请求事件仍在批处理队列中，等入表时合并
    pendingResponses.set(String(requestId), response)
    if (pendingResponses.size > 2000) {
      const oldest = pendingResponses.keys().next().value
      if (oldest !== undefined) pendingResponses.delete(oldest)
    }
  },
  
  // 清空请求
  async clearRequests() {
    try {
      await ipcApiService.clearAllRequests()
      this.requests.value = []
      revisions.value = {}
      pendingResponses.clear()
      responseQueue.clear()
    } catch (error) {
      console.error('清空请求失败:', error)
    }
  },
  // 清空所有请求（别名方法）
  async clearAllRequests() {
    return this.clearRequests()
  },
  
  // 获取请求列表
  getRequests() {
    return this.requests.value
  },
  
  // 初始化IPC连接
  async initializeIPC() {
    if (ipcInitialized) return
    ipcInitialized = true
    try {
      registerIpcListeners()
      await this.loadRequests()
      this.ipcConnected.value = ipcApiService.isConnected
    } catch (error) {
      console.error('❌ IPC初始化失败:', error)
      ipcInitialized = false
      this.ipcConnected.value = false
      await this.loadRequests().catch((loadError) => {
        console.error('❌ 加载历史数据也失败:', loadError)
      })
    }
  },
  
  // 断开IPC连接
  disconnectIPC() {
    // 连接由ipcApiService管理
    this.ipcConnected.value = false
  },
  
  // 获取请求在当前列表中的显示序号（相对位置）
  getRequestDisplayIndex(requestId: string | number): number {
    const index = this.requests.value.findIndex(r => r.id === requestId)
    return index + 1 // 从1开始计数
  },
  
  // 删除请求
  async deleteRequests(requestIds: string[]) {
    try {
      // 从后端批量删除
      await ipcApiService.deleteRequests(requestIds)
      
      this.requests.value = this.requests.value.filter(r => !requestIds.includes(String(r.id)))
      removeRevisions(requestIds)
    } catch (error) {
      console.error('删除请求失败:', error)
      throw error
    }
  },
  
  // 更新请求备注
  async updateRequestNote(requestId: string | number, note: string) {
    try {
      // 调用后端API更新备注
      await ipcApiService.updateRequestMetadata(String(requestId), { note })
      
      const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
      if (index !== -1) {
        this.requests.value[index].note = note
        bumpRevision(requestId)
      }
    } catch (error) {
      console.error('⚠️ 备注更新失败:', error)
      throw error
    }
  },
  
  // 更新请求颜色标记
  async updateRequestColor(requestId: string | number, color: string | null) {
    try {
      await ipcApiService.updateRequestMetadata(String(requestId), { color: color ?? undefined })
      const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
      if (index !== -1) {
        const updatedRequest = { ...this.requests.value[index], color: color ?? undefined }
        this.requests.value.splice(index, 1, updatedRequest)
        bumpRevision(requestId)
      }
    } catch (error) {
      console.error('⚠️ Store颜色标记更新失败:', error)
      throw error
    }
  },
  
  // 更新请求元数据（备注、颜色标记等）
  async updateRequestMetadata(requestId: string, metadata: { notes?: string, colorMark?: string }) {
    try {
      // 转换字段名以匹配后端API
      const apiMetadata: { note?: string, color?: string } = {}
      if (metadata.notes !== undefined) {
        apiMetadata.note = metadata.notes
      }
      if (metadata.colorMark !== undefined) {
        apiMetadata.color = metadata.colorMark
      }
      
      // 调用后端API更新
      await ipcApiService.updateRequestMetadata(requestId, apiMetadata)
      
      // 更新本地状态
      const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
      if (index !== -1) {
        this.requests.value[index] = {
          ...this.requests.value[index],
          ...metadata
        }
        bumpRevision(requestId)
      } else {
        throw new Error(i18n.global.t('request.notFound'))
      }
    } catch (error) {
      console.error('更新请求元数据失败:', error)
      throw error
    }
  },
  
  // 重置序号
  async resetSequenceNumbers() {
    try {
      // 模拟后端API调用
      // 重置序号
      
      // 重新按时间戳排序并分配序号
      this.requests.value.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      this.requests.value.forEach((request, index) => {
        request.sequence_number = index + 1
      })
      
      // 序号重置成功
    } catch (error) {
      console.error('重置序号失败:', error)
      throw error
    }
  },
  
  // 刷新请求数据（用于视图切换时）
  async refreshRequests() {
    try {
      await this.loadRequests()
    } catch (error) {
      console.error('❌ 刷新请求数据失败:', error)
    }
  },
  
  // 拦截相关方法
  
  // 切换拦截状态
  async toggleIntercept(enabled: boolean) {
    try {
      await ipcApiService.toggleIntercept(enabled)
      // 拦截状态切换成功
    } catch (error) {
      console.error('切换拦截状态失败:', error)
      throw error
    }
  },
  
  // 获取拦截队列
  async getInterceptQueue(): Promise<RequestItem[]> {
    try {
      const queue = await ipcApiService.getInterceptQueue()
      return queue
    } catch (error) {
      console.error('获取拦截队列失败:', error)
      return []
    }
  },
  
  // 处理拦截的请求
  async handleInterceptedRequest(requestId: string | number, action: 'forward' | 'drop') {
    try {
      await ipcApiService.handleInterceptedRequest(requestId, action)
      // 拦截请求处理成功
    } catch (error) {
      console.error('处理拦截请求失败:', error)
      throw error
    }
  },

  // 统计相关方法
  
  // 获取请求统计信息
  getRequestStats() {
    return computeRequestStats(this.requests.value)
  },

  // 获取实时统计信息（包括时间范围）
  getStatsForTimeRange(minutes: number = 60) {
    return computeStatsForTimeRange(this.requests.value, minutes)
  },

  // 获取错误请求列表
  getErrorRequests() {
    return filterErrorRequests(this.requests.value)
  },

  // 获取慢请求列表（响应时间超过阈值）
  getSlowRequests(thresholdMs: number = 5000) {
    return filterSlowRequests(this.requests.value, thresholdMs)
  }
}

const responseQueue = createResponseUpdateQueue((id, response) => requestsStore.updateRequest(id, response))
