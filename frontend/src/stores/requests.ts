import { ref } from 'vue'
import { type RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { decodeResponseBody } from '@/utils/encoding'

// 存储配置
const STORAGE_KEY = 'goditing_requests_data'
const STORAGE_EXPIRY = 24 * 60 * 60 * 1000 // 24小时过期

// 全局请求数据存储
export const requestsStore = {
  // 请求列表
  requests: ref<RequestItem[]>([]),
  loading: ref(false),
  ipcConnected: ref(false),
  
  // 保存数据到localStorage
  saveToStorage() {
    try {
      const data = {
        requests: this.requests.value,
        timestamp: Date.now()
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      // 数据已保存到localStorage
    } catch (error) {
      console.warn('❌ 保存请求数据到localStorage失败:', error)
    }
  },
  
  // 从localStorage恢复数据
  loadFromStorage() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const data = JSON.parse(stored)
        const now = Date.now()
        
        // 检查数据是否过期
        if (data.timestamp && (now - data.timestamp) < STORAGE_EXPIRY) {
          if (data.requests && Array.isArray(data.requests)) {
            this.requests.value = data.requests
            // 从localStorage恢复数据
            return true
          }
        } else {
          // localStorage数据已过期
          localStorage.removeItem(STORAGE_KEY)
        }
      }
    } catch (error) {
      console.warn('❌ 从localStorage恢复请求数据失败:', error)
      localStorage.removeItem(STORAGE_KEY)
    }
    return false
  },
  
  // 清除localStorage数据
  clearStorage() {
    localStorage.removeItem(STORAGE_KEY)
    // localStorage数据已清除
  },
  
  
  // 从后端加载请求数据
  async loadRequests() {
    try {
      this.loading.value = true
      
      // 先尝试从localStorage恢复
      const hasLocalData = this.loadFromStorage()
      if (hasLocalData) {
        // 使用本地缓存数据
        // 有本地数据时，在后台异步更新
        this.updateFromBackend()
        return this.requests.value
      }
      
      // 从后端加载请求数据 (通过IPC)
      const requests = await ipcApiService.getRequests(1000, 0)
      this.requests.value = requests
      
      // 保存到localStorage
      this.saveToStorage()
      
      // 后端数据加载完成
      return requests
    } catch (error) {
      console.error('❌ 加载请求失败:', error)
      this.requests.value = [] // 确保在失败时清空数据
      throw error
    } finally {
      this.loading.value = false
    }
  },
  
  // 后台更新数据（不阻塞UI）
  async updateFromBackend() {
    try {
      // 后台更新请求数据 (通过IPC)
      const requests = await ipcApiService.getRequests(1000, 0)
      if (!Array.isArray(requests) || requests.length === 0) return

      // 用后端新数据刷新已存在行（状态码/长度等），保留本地标记字段
      const byId = new Map(requests.map(r => [String(r.id), r]))
      this.requests.value = this.requests.value.map(local => {
        const fresh = byId.get(String(local.id))
        if (!fresh) return local
        return {
          ...fresh,
          note: local.note || fresh.note,
          color: local.color || fresh.color,
          colorMark: local.colorMark || fresh.colorMark
        }
      })

      // 追加本地没有的新请求
      const localIds = new Set(this.requests.value.map(r => String(r.id)))
      const newRequests = requests.filter(r => !localIds.has(String(r.id)))
      if (newRequests.length > 0) {
        this.requests.value = [...newRequests, ...this.requests.value]
      }

      this.saveToStorage()
    } catch (error) {
      console.warn('❌ 后台更新失败:', error)
    }
  },
  
  // 添加新请求
  addRequest(request: RequestItem) {
    this.requests.value.unshift(request) // 新请求添加到开头
    
    // 限制最大数量，避免内存溢出
    if (this.requests.value.length > 1000) {
      this.requests.value = this.requests.value.slice(0, 1000)
    }
    
    // 保存到localStorage
    this.saveToStorage()
  },
  
  // 更新请求（当收到响应时）
  updateRequest(requestId: string | number, response: any) {
    const index = this.requests.value.findIndex(r => String(r.id) === String(requestId))
    if (index !== -1) {
      // 更新请求响应数据
      
      this.requests.value[index] = {
        ...this.requests.value[index],
        statusCode: response.status_code || response.statusCode || 0,
        duration: response.duration || 0,
        responseLength: response.size ?? response.response_length ?? this.requests.value[index].responseLength,
        responseHeaders: response.headers || this.requests.value[index].responseHeaders,
        responseBody: response.body ? (typeof response.body === 'string' ? decodeResponseBody(response.body, response.content_type || '') : response.body) : undefined
      }
      
      // 保存到localStorage
      this.saveToStorage()
    } else {
      console.warn('⚠️ 未找到要更新的请求:', requestId)
    }
  },
  
  // 清空请求
  async clearRequests() {
    try {
      await ipcApiService.clearAllRequests()
      this.requests.value = []
      this.clearStorage() // 清除localStorage
      // 清空请求成功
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
    try {
      // 设置IPC事件监听器
      ipcApiService.onRequestCaptured((transaction) => {
        // IPC收到新请求
        // 转换transaction为RequestItem格式
        const requestItem: RequestItem = {
          id: transaction.request.id,
          sequence_number: transaction.request.sequence_number,
          
          // 20-field enhanced structure
          dataSequence: transaction.request.display_index || 0,
          method: transaction.request.method,
          host: transaction.request.host,
          targetPort: transaction.request.port || 80,
          url: transaction.request.url || transaction.request.path,
          path: transaction.request.path,
          statusCode: 0, // 初始状态
          
          dateTime: transaction.request.timestamp,
          responseLength: 0,
          contentType: transaction.request.content_type || 'unknown',
          hasParams: (transaction.request.url || transaction.request.path || '').includes('?'),
          
          isModified: false,
          isTLS: transaction.request.url?.startsWith('https://') || false,
          
          timestamp: transaction.request.timestamp,
          duration: 0,
          headers: transaction.request.headers,
          requestBody: transaction.request.body,
          responseBody: undefined
        }
        this.addRequest(requestItem)
      })
      
      ipcApiService.onResponseCaptured((response) => {
        // IPC收到新响应（后端事件字段是 request_id）
        this.updateRequest(response.request_id ?? response.requestId, response)
      })
      
      ipcApiService.onProxyStatusChanged((status) => {
        // 代理状态变化
        console.log('代理状态变化:', status)
      })
      
      // 先加载历史数据
      await this.loadRequests()
      
      // 连接状态通过ipcApiService管理
      this.ipcConnected.value = ipcApiService.isConnected
      
      console.log('✅ IPC初始化完成')
      
    } catch (error) {
      console.error('❌ IPC初始化失败:', error)
      this.ipcConnected.value = false
      
      // 即使IPC失败，也尝试加载历史数据
      try {
        console.log('🔄 IPC失败，尝试仅加载历史数据')
        await this.loadRequests()
      } catch (loadError) {
        console.error('❌ 加载历史数据也失败:', loadError)
      }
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
      
      // 从本地状态删除 - 确保类型一致性
      this.requests.value = this.requests.value.filter(r => !requestIds.includes(String(r.id)))
      this.saveToStorage() // 保存到localStorage
      // 删除请求成功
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
      
      // 更新本地状态
      const index = this.requests.value.findIndex(r => r.id === requestId)
      if (index !== -1) {
        this.requests.value[index].note = note
        this.saveToStorage()
        console.log('✅ 备注更新成功:', requestId, note)
      }
    } catch (error) {
      console.error('⚠️ 备注更新失败:', error)
      throw error
    }
  },
  
  // 更新请求颜色标记
  async updateRequestColor(requestId: string | number, color: string | null) {
    try {
      console.log('🎨 Store updateRequestColor:', { requestId, color })
      
      // 调用后端API更新颜色标记 - 这里的color应该是后端格式
      await ipcApiService.updateRequestMetadata(String(requestId), { color: color ?? undefined })
      console.log('✅ 后端API调用成功')
      
      // 更新本地状态 - 使用Vue的响应式更新
      const index = this.requests.value.findIndex(r => r.id === requestId)
      if (index !== -1) {
        // 确保更新颜色字段 - 使用响应式方式
        const oldColor = this.requests.value[index].color
        const updatedRequest = { ...this.requests.value[index], color: color ?? undefined }
        this.requests.value.splice(index, 1, updatedRequest)
        
        this.saveToStorage()
        console.log('✅ Store颜色标记更新成功:', { 
          requestId, 
          oldColor, 
          newColor: color,
          updatedRecord: this.requests.value[index]
        })
      } else {
        console.warn('⚠️ Store未找到要更新的请求:', requestId)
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
        this.saveToStorage() // 保存到localStorage
        // 请求元数据更新成功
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
    // 刷新请求数据
    try {
      // 清除localStorage缓存，强制从后端重新加载
      this.clearStorage()
      
      // 重新加载数据
      await this.loadRequests()
      
      // 请求数据刷新完成
    } catch (error) {
      console.error('❌ 刷新请求数据失败:', error)
      // 如果刷新失败，尝试从localStorage恢复
      this.loadFromStorage()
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