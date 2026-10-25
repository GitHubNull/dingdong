import { ref } from 'vue'
import { type RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { decodeResponseBody } from '@/utils/encoding'

let ipcInitialized = false
let pendingCaptured: RequestItem[] = []
let flushHandle: ReturnType<typeof setTimeout> | null = null

// 全局请求数据存储
export const requestsStore = {
  // 请求列表
  requests: ref<RequestItem[]>([]),
  loading: ref(false),
  ipcConnected: ref(false),
  
  // 从后端加载请求数据
  async loadRequests() {
    try {
      this.loading.value = true
      const requests = await ipcApiService.getRequests(1000, 0)
      this.requests.value = requests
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
    this.requests.value.unshift(request)
    if (this.requests.value.length > 2000) {
      this.requests.value = this.requests.value.slice(0, 2000)
    }
  },

  queueRequest(request: RequestItem) {
    if (this.requests.value.some(item => String(item.id) === String(request.id))) return
    if (pendingCaptured.some(item => String(item.id) === String(request.id))) return
    pendingCaptured.push(request)
    if (flushHandle !== null) return
    flushHandle = setTimeout(() => {
      const batch = pendingCaptured
      pendingCaptured = []
      flushHandle = null
      this.requests.value = [...batch.reverse(), ...this.requests.value]
        .filter((item, index, items) => items.findIndex(candidate => candidate.id === item.id) === index)
        .slice(0, 2000)
    }, 50)
  },

  // 更新请求（当收到响应时）
  updateRequest(requestId: string | number, response: any) {
    const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
    if (index !== -1) {
      const current = this.requests.value[index]
      this.requests.value[index] = {
        ...current,
        statusCode: response.status_code || response.statusCode || 0,
        duration: response.duration || 0,
        responseLength: response.size ?? response.response_length ?? current.responseLength,
        responseHeaders: response.headers || current.responseHeaders,
        responseBody: response.body
          ? (typeof response.body === 'string' ? decodeResponseBody(response.body, response.content_type || '') : response.body)
          : current.responseBody
      }
    } else {
      console.warn('⚠️ 未找到要更新的请求:', requestId)
    }
  },
  
  // 清空请求
  async clearRequests() {
    try {
      await ipcApiService.clearAllRequests()
      this.requests.value = []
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
      ipcApiService.onRequestCaptured((payload) => {
        const request = payload?.request ?? payload
        if (!request?.id) return
        const timestamp = new Date(request.timestamp || Date.now())
        this.queueRequest({
          id: String(request.id),
          sequence_number: request.sequence_number ?? 0,
          dataSequence: request.data_sequence ?? request.sequence_number ?? 0,
          method: request.method || 'GET',
          host: request.host || '',
          targetPort: request.port || 80,
          url: request.url || request.path || '',
          path: request.path || request.url || '',
          statusCode: request.status_code ?? 0,
          dateTime: timestamp,
          responseLength: request.response_length ?? 0,
          contentType: request.content_type || 'unknown',
          hasParams: !!request.has_params,
          isModified: !!request.is_modified,
          isTLS: !!request.is_tls,
          timestamp,
          duration: 0,
          headers: request.headers || {},
          requestBody: '',
          responseBody: '',
          color: request.color || '',
          note: request.note || ''
        })
      })
      ipcApiService.onResponseCaptured((response) => {
        this.updateRequest(response.request_id ?? response.requestId, response)
      })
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
      
      const index = this.requests.value.findIndex(r => r.id === requestId)
      if (index !== -1) {
        this.requests.value[index].note = note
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
      const index = this.requests.value.findIndex(r => r.id === requestId)
      if (index !== -1) {
        const updatedRequest = { ...this.requests.value[index], color: color ?? undefined }
        this.requests.value.splice(index, 1, updatedRequest)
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
      const index = this.requests.value.findIndex(r => r.id === requestId)
      if (index !== -1) {
        this.requests.value[index] = {
          ...this.requests.value[index],
          ...metadata
        }
      } else {
        throw new Error('未找到要更新的请求')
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
    const requests = this.requests.value
    
    if (requests.length === 0) {
      return {
        totalRequests: 0,
        totalResponses: 0,
        successfulResponses: 0,
        errorResponses: 0,
        averageResponseTime: 0,
        requestRate: 0,
        statusCodeDistribution: {},
        methodDistribution: {},
        hostDistribution: {}
      }
    }

    // 基础统计
    const totalRequests = requests.length
    const responsesWithStatus = requests.filter(req => req.statusCode !== undefined && req.statusCode !== null)
    const totalResponses = responsesWithStatus.length

    // 成功和错误响应统计
    const successfulResponses = responsesWithStatus.filter(req => {
      const status = req.statusCode || 0
      return status >= 200 && status < 400
    }).length

    const errorResponses = responsesWithStatus.filter(req => {
      const status = req.statusCode || 0
      return status >= 400
    }).length

    // 平均响应时间计算
    const responsesWithTime = requests.filter(req => req.responseTime !== undefined && req.responseTime !== null && req.responseTime > 0)
    const averageResponseTime = responsesWithTime.length > 0
      ? responsesWithTime.reduce((sum, req) => sum + (req.responseTime || 0), 0) / responsesWithTime.length
      : 0

    // 请求速率计算（过去一分钟的请求数）
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000)
    const recentRequests = requests.filter(req => {
      if (!req.timestamp) return false
      const requestTime = new Date(req.timestamp)
      return requestTime > oneMinuteAgo
    })
    const requestRate = recentRequests.length

    // 状态码分布
    const statusCodeDistribution: Record<string, number> = {}
    responsesWithStatus.forEach(req => {
      const status = req.statusCode?.toString() || 'unknown'
      statusCodeDistribution[status] = (statusCodeDistribution[status] || 0) + 1
    })

    // HTTP方法分布
    const methodDistribution: Record<string, number> = {}
    requests.forEach(req => {
      const method = req.method || 'unknown'
      methodDistribution[method] = (methodDistribution[method] || 0) + 1
    })

    // 主机分布
    const hostDistribution: Record<string, number> = {}
    requests.forEach(req => {
      const host = req.host || 'unknown'
      hostDistribution[host] = (hostDistribution[host] || 0) + 1
    })

    return {
      totalRequests,
      totalResponses,
      successfulResponses,
      errorResponses,
      averageResponseTime,
      requestRate,
      statusCodeDistribution,
      methodDistribution,
      hostDistribution
    }
  },

  // 获取实时统计信息（包括时间范围）
  getStatsForTimeRange(minutes: number = 60) {
    const cutoffTime = new Date(Date.now() - minutes * 60 * 1000)
    const recentRequests = this.requests.value.filter(req => {
      if (!req.timestamp) return false
      const requestTime = new Date(req.timestamp)
      return requestTime > cutoffTime
    })

    // 临时修改requests.value进行统计
    const originalRequests = this.requests.value
    this.requests.value = recentRequests
    const stats = this.getRequestStats()
    this.requests.value = originalRequests

    return {
      ...stats,
      timeRange: minutes,
      timeRangeLabel: minutes === 60 ? '过去1小时' : `过去${minutes}分钟`
    }
  },

  // 获取错误请求列表
  getErrorRequests() {
    return this.requests.value.filter(req => {
      const status = req.statusCode || 0
      return status >= 400
    })
  },

  // 获取慢请求列表（响应时间超过阈值）
  getSlowRequests(thresholdMs: number = 5000) {
    return this.requests.value.filter(req => {
      return req.responseTime && req.responseTime > thresholdMs
    })
  }
}