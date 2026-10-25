/**
 * IPC状态监控器 - 监控IPC连接状态和错误
 * 
 * 职责：
 * - 实时监控IPC连接状态
 * - 记录和分析IPC错误
 * - 提供连接恢复机制
 * - 向用户界面报告IPC状态
 */

import { logger } from '../../utils/logger'
import { EnvironmentDetector } from './environmentDetector'
import type { CommunicationAdapter } from './communicationAdapter'

export interface IPCStatusInfo {
  connected: boolean
  environment: string
  adapter: string | null
  lastError: string | null
  errorCount: number
  connectionStartTime: Date | null
  lastSuccessfulRequest: Date | null
  reconnectAttempts: number
  maxReconnectAttempts: number
}

export interface IPCErrorDetail {
  timestamp: Date
  error: Error
  operation: string
  environment: string
  adapter: string | null
  context?: any
}

export class IPCStatusMonitor {
  private static instance: IPCStatusMonitor | null = null
  
  private status: IPCStatusInfo = {
    connected: false,
    environment: 'unknown',
    adapter: null,
    lastError: null,
    errorCount: 0,
    connectionStartTime: null,
    lastSuccessfulRequest: null,
    reconnectAttempts: 0,
    maxReconnectAttempts: 5
  }
  
  private errorHistory: IPCErrorDetail[] = []
  private maxErrorHistory = 50
  private listeners: Set<(status: IPCStatusInfo) => void> = new Set()
  private currentAdapter: CommunicationAdapter | null = null
  
  private constructor() {
    this.initializeMonitoring()
  }
  
  static getInstance(): IPCStatusMonitor {
    if (!this.instance) {
      this.instance = new IPCStatusMonitor()
    }
    return this.instance
  }
  
  private initializeMonitoring(): void {
    this.status.environment = EnvironmentDetector.getEnvironment()
    logger.info('IPC Status Monitor initialized', { environment: this.status.environment })
  }
  
  /**
   * 设置当前使用的通信适配器
   */
  setAdapter(adapter: CommunicationAdapter): void {
    this.currentAdapter = adapter
    this.status.adapter = adapter.constructor.name
    this.status.connectionStartTime = new Date()
    logger.info('IPC adapter set', { adapter: this.status.adapter })
    this.notifyListeners()
  }
  
  /**
   * 报告连接成功
   */
  reportConnectionSuccess(): void {
    this.status.connected = true
    this.status.lastError = null
    this.status.reconnectAttempts = 0
    this.status.lastSuccessfulRequest = new Date()
    
    logger.info('IPC connection established', {
      adapter: this.status.adapter,
      environment: this.status.environment
    })
    
    this.notifyListeners()
  }
  
  /**
   * 报告连接断开
   */
  reportConnectionLost(error?: Error): void {
    this.status.connected = false
    
    if (error) {
      this.recordError(error, 'connection_lost')
    }
    
    logger.warn('IPC connection lost', {
      adapter: this.status.adapter,
      error: error?.message
    })
    
    this.notifyListeners()
  }
  
  /**
   * 报告IPC操作成功
   */
  reportOperationSuccess(operation: string): void {
    this.status.lastSuccessfulRequest = new Date()
    logger.debug('IPC operation successful', { operation })
  }
  
  /**
   * 报告IPC操作错误
   */
  reportOperationError(error: Error, operation: string, context?: any): void {
    this.recordError(error, operation, context)
    
    // 如果是连接类错误，标记为断开
    if (this.isConnectionError(error)) {
      this.status.connected = false
    }
    
    logger.error('IPC operation failed', {
      operation,
      error: error.message,
      adapter: this.status.adapter,
      context
    })
    
    this.notifyListeners()
  }
  
  /**
   * 记录错误详情
   */
  private recordError(error: Error, operation: string, context?: any): void {
    const errorDetail: IPCErrorDetail = {
      timestamp: new Date(),
      error,
      operation,
      environment: this.status.environment,
      adapter: this.status.adapter,
      context
    }
    
    this.errorHistory.unshift(errorDetail)
    
    // 保持错误历史记录在限制范围内
    if (this.errorHistory.length > this.maxErrorHistory) {
      this.errorHistory = this.errorHistory.slice(0, this.maxErrorHistory)
    }
    
    this.status.errorCount++
    this.status.lastError = error.message
  }
  
  /**
   * 判断是否为连接类错误
   */
  private isConnectionError(error: Error): boolean {
    const connectionErrorKeywords = [
      'EPIPE', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT',
      'connection', 'socket', 'not connected', 'not available'
    ]
    
    // 修复：确保 error.message 存在
    const errorMessage = (error.message || '').toLowerCase()
    return connectionErrorKeywords.some(keyword => 
      errorMessage.includes(keyword.toLowerCase())
    )
  }
  
  /**
   * 尝试重连
   */
  async attemptReconnect(): Promise<boolean> {
    if (this.status.reconnectAttempts >= this.status.maxReconnectAttempts) {
      logger.error('Maximum reconnect attempts reached', {
        attempts: this.status.reconnectAttempts,
        max: this.status.maxReconnectAttempts
      })
      return false
    }
    
    this.status.reconnectAttempts++
    
    logger.info('Attempting IPC reconnection', {
      attempt: this.status.reconnectAttempts,
      max: this.status.maxReconnectAttempts
    })
    
    try {
      if (this.currentAdapter) {
        await this.currentAdapter.connect()
        this.reportConnectionSuccess()
        return true
      }
    } catch (error) {
      this.reportOperationError(error as Error, 'reconnect')
    }
    
    return false
  }
  
  /**
   * 获取当前状态
   */
  getStatus(): IPCStatusInfo {
    return { ...this.status }
  }
  
  /**
   * 获取错误历史
   */
  getErrorHistory(): IPCErrorDetail[] {
    return [...this.errorHistory]
  }
  
  /**
   * 获取连接诊断信息
   */
  getDiagnostics(): {
    status: IPCStatusInfo
    environmentDiagnostics: any
    recentErrors: IPCErrorDetail[]
    recommendations: string[]
  } {
    const environmentDiagnostics = EnvironmentDetector.getIPCDiagnostics()
    const recentErrors = this.errorHistory.slice(0, 5)
    const recommendations: string[] = []
    
    // 生成修复建议
    if (!this.status.connected) {
      recommendations.push('检查IPC服务器是否正在运行')
      
      if (this.status.environment === 'electron') {
        if (!environmentDiagnostics.electronAPIs) {
          recommendations.push('检查Electron preload脚本是否正确加载')
        }
        if (!environmentDiagnostics.golangAPIs) {
          recommendations.push('检查Golang API是否正确暴露到渲染进程')
        }
      }
      
      if (this.status.environment === 'vue3-dev') {
        recommendations.push('确认Golang后端已启动并监听Unix套接字')
        recommendations.push('检查套接字路径权限')
      }
    }
    
    if (this.status.errorCount > 10) {
      recommendations.push('考虑重启应用程序以清除累积错误')
    }
    
    return {
      status: this.getStatus(),
      environmentDiagnostics,
      recentErrors,
      recommendations
    }
  }
  
  /**
   * 添加状态监听器
   */
  addStatusListener(listener: (status: IPCStatusInfo) => void): void {
    this.listeners.add(listener)
  }
  
  /**
   * 移除状态监听器
   */
  removeStatusListener(listener: (status: IPCStatusInfo) => void): void {
    this.listeners.delete(listener)
  }
  
  /**
   * 通知所有监听器
   */
  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.getStatus())
      } catch (error: any) {
        logger.error('Error in status listener', { error: error.message })
      }
    })
  }
  
  /**
   * 清除错误历史
   */
  clearErrorHistory(): void {
    this.errorHistory = []
    this.status.errorCount = 0
    this.status.lastError = null
    logger.info('IPC error history cleared')
    this.notifyListeners()
  }
  
  /**
   * 重置重连计数器
   */
  resetReconnectAttempts(): void {
    this.status.reconnectAttempts = 0
    logger.info('Reconnect attempts counter reset')
  }
}

// 导出单例实例
export const ipcStatusMonitor = IPCStatusMonitor.getInstance()