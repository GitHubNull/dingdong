/**
 * 请求数据状态管理（使用Pinia）
 * 管理请求列表、选择状态、过滤等
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { apiService } from '../services/api'
import { wailsApi } from '../services/wailsApi'
import type { RequestItem, GetRequestsParams } from '../types/api'
import type { LoadingState, SelectionState, PaginationState } from '../types/common'

export const useRequestsStore = defineStore('requests', () => {
  // 状态
  const requests = ref<RequestItem[]>([])
  const loading = ref<LoadingState>({
    loading: false,
    error: null,
    lastUpdated: null
  })
  
  const selection = ref<SelectionState>({
    selectedIds: new Set(),
    currentId: null,
    lastSelectedId: null,
    selectAll: false,
    indeterminate: false
  })
  
  const pagination = ref<PaginationState>({
    currentPage: 1,
    pageSize: 100,
    totalItems: 0,
    totalPages: 0
  })
  
  const wsConnected = ref(false)
  
  // 计算属性
  const selectedRequests = computed(() => {
    return requests.value.filter(request => 
      selection.value.selectedIds.has(String(request.id))
    )
  })
  
  const requestsMap = computed(() => {
    const map = new Map<string, RequestItem>()
    requests.value.forEach(request => {
      map.set(String(request.id), request)
    })
    return map
  })
  
  const statistics = computed(() => {
    const stats = {
      total: requests.value.length,
      methods: {} as Record<string, number>,
      statusCodes: {} as Record<string, number>,
      hosts: {} as Record<string, number>,
      totalSize: 0,
      averageResponseTime: 0
    }
    
    let totalResponseTime = 0
    let responseTimeCount = 0
    
    requests.value.forEach(request => {
      // 统计方法
      stats.methods[request.method] = (stats.methods[request.method] || 0) + 1
      
      // 统计状态码
      if (request.statusCode) {
        const status = String(request.statusCode)
        stats.statusCodes[status] = (stats.statusCodes[status] || 0) + 1
      }
      
      // 统计主机
      if (request.host) {
        stats.hosts[request.host] = (stats.hosts[request.host] || 0) + 1
      }
      
      // 计算总大小
      if (request.requestSize) stats.totalSize += request.requestSize
      if (request.responseSize) stats.totalSize += request.responseSize
      
      // 计算平均响应时间
      if (request.responseTime) {
        totalResponseTime += request.responseTime
        responseTimeCount++
      }
    })
    
    if (responseTimeCount > 0) {
      stats.averageResponseTime = totalResponseTime / responseTimeCount
    }
    
    return stats
  })
  
  // Actions
  const loadRequests = async (params?: GetRequestsParams) => {
    loading.value.loading = true
    loading.value.error = null
    
    try {
      const response = await apiService.getRequests(params)
      const list = Array.isArray(response) ? response : []
      requests.value = list.map(r => r as unknown as RequestItem)

      // 更新分页信息
      pagination.value.totalItems = requests.value.length
      pagination.value.totalPages = Math.ceil(pagination.value.totalItems / pagination.value.pageSize)
      
      loading.value.lastUpdated = new Date()
    } catch (error) {
      loading.value.error = error instanceof Error ? error.message : '加载请求失败'
      console.error('加载请求失败:', error)
    } finally {
      loading.value.loading = false
    }
  }
  
  const addRequest = (request: RequestItem) => {
    // 检查是否已存在
    const existingIndex = requests.value.findIndex(r => r.id === request.id)
    if (existingIndex !== -1) {
      // 更新现有请求
      requests.value[existingIndex] = request
    } else {
      // 添加新请求到列表开头（最新的在前）
      requests.value.unshift(request)
    }
    
    // 更新统计
    pagination.value.totalItems = requests.value.length
    pagination.value.totalPages = Math.ceil(pagination.value.totalItems / pagination.value.pageSize)
  }
  
  const updateRequest = (requestId: string | number, updates: Partial<RequestItem>) => {
    const index = requests.value.findIndex(r => r.id === requestId)
    if (index !== -1) {
      requests.value[index] = { ...requests.value[index], ...updates }
    }
  }
  
  const deleteRequests = async (requestIds: (string | number)[]) => {
    try {
      // 调用API删除
      await apiService.deleteRequests(requestIds.map(String))
      
      // 从本地状态中移除
      requests.value = requests.value.filter(
        request => !requestIds.includes(request.id)
      )
      
      // 清除选择状态
      requestIds.forEach(id => {
        selection.value.selectedIds.delete(String(id))
      })
      
      // 更新分页
      pagination.value.totalItems = requests.value.length
      pagination.value.totalPages = Math.ceil(pagination.value.totalItems / pagination.value.pageSize)
      
    } catch (error) {
      console.error('删除请求失败:', error)
      throw error
    }
  }
  
  const clearRequests = async () => {
    try {
      await apiService.clearRequests()
      requests.value = []
      clearSelection()
      
      // 重置分页
      pagination.value.totalItems = 0
      pagination.value.totalPages = 0
      pagination.value.currentPage = 1
      
    } catch (error) {
      console.error('清空请求失败:', error)
      throw error
    }
  }
  
  const resetSequenceNumbers = async () => {
    try {
      await apiService.resetSequenceNumbers()
      // 重新加载数据
      await loadRequests()
    } catch (error) {
      console.error('重置序号失败:', error)
      throw error
    }
  }
  
  // 选择管理
  const selectRequest = (requestId: string | number) => {
    const id = String(requestId)
    selection.value.currentId = id
    selection.value.lastSelectedId = id
    
    // 清除多选
    selection.value.selectedIds.clear()
    selection.value.selectedIds.add(id)
    
    updateSelectionState()
  }
  
  const toggleSelection = (requestId: string | number) => {
    const id = String(requestId)
    
    if (selection.value.selectedIds.has(id)) {
      selection.value.selectedIds.delete(id)
    } else {
      selection.value.selectedIds.add(id)
    }
    
    selection.value.lastSelectedId = id
    updateSelectionState()
  }
  
  const selectRange = (startId: string | number, endId: string | number) => {
    const start = requests.value.findIndex(r => r.id === startId)
    const end = requests.value.findIndex(r => r.id === endId)
    
    if (start !== -1 && end !== -1) {
      const min = Math.min(start, end)
      const max = Math.max(start, end)
      
      for (let i = min; i <= max; i++) {
        selection.value.selectedIds.add(String(requests.value[i].id))
      }
      
      updateSelectionState()
    }
  }
  
  const selectAll = () => {
    requests.value.forEach(request => {
      selection.value.selectedIds.add(String(request.id))
    })
    updateSelectionState()
  }
  
  const clearSelection = () => {
    selection.value.selectedIds.clear()
    selection.value.currentId = null
    selection.value.lastSelectedId = null
    updateSelectionState()
  }
  
  const updateSelectionState = () => {
    const totalItems = requests.value.length
    const selectedCount = selection.value.selectedIds.size
    
    selection.value.selectAll = totalItems > 0 && selectedCount === totalItems
    selection.value.indeterminate = selectedCount > 0 && selectedCount < totalItems
  }
  
  // 分页管理
  const setPage = (page: number) => {
    if (page >= 1 && page <= pagination.value.totalPages) {
      pagination.value.currentPage = page
    }
  }
  
  const setPageSize = (size: number) => {
    pagination.value.pageSize = size
    pagination.value.totalPages = Math.ceil(pagination.value.totalItems / size)
    pagination.value.currentPage = 1 // 重置到第一页
  }
  
  // WebSocket管理
  // 原 wsManager 指向已删除的本地 IPC 服务；改为订阅 Wails 事件通道，保持功能等价
  const connectWebSocket = () => {
    wailsApi.onRequestCaptured((data) => {
      if (data) {
        addRequest(data as RequestItem)
      }
    })
    wsConnected.value = true
  }

  const disconnectWebSocket = () => {
    wailsApi.off('request:captured')
    wsConnected.value = false
  }
  
  // 查找请求
  const findRequestById = (id: string | number): RequestItem | undefined => {
    return requestsMap.value.get(String(id))
  }
  
  const findRequestsByHost = (host: string): RequestItem[] => {
    return requests.value.filter(request => request.host === host)
  }
  
  const findRequestsByMethod = (method: string): RequestItem[] => {
    return requests.value.filter(request => request.method === method)
  }
  
  return {
    // State
    requests,
    loading,
    selection,
    pagination,
    wsConnected,
    
    // Getters
    selectedRequests,
    requestsMap,
    statistics,
    
    // Actions
    loadRequests,
    addRequest,
    updateRequest,
    deleteRequests,
    clearRequests,
    resetSequenceNumbers,
    
    // Selection
    selectRequest,
    toggleSelection,
    selectRange,
    selectAll,
    clearSelection,
    
    // Pagination
    setPage,
    setPageSize,
    
    // WebSocket
    connectWebSocket,
    disconnectWebSocket,
    
    // Utils
    findRequestById,
    findRequestsByHost,
    findRequestsByMethod
  }
})