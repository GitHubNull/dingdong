/**
 * Vue3 IPC适配器 - 用于Vue3开发环境的IPC通信
 * 
 * 职责：
 * - 实现CommunicationAdapter接口
 * - 通过UnixSocketClient与后端通信
 * - 提供完整的API方法实现
 * - 处理连接管理和错误恢复
 */

import type { CommunicationAdapter } from './communicationAdapter'
import { UnixSocketClient } from './unixSocketClient'
import { logger } from '../../utils/logger'

export class Vue3IPCAdapter implements CommunicationAdapter {
  private client: UnixSocketClient
  private connected = false

  constructor() {
    this.client = new UnixSocketClient()
    this.setupEventListeners()
  }

  /**
   * 设置事件监听器
   */
  private setupEventListeners(): void {
    this.client.on('open', () => {
      this.connected = true
      logger.info('Vue3 IPC adapter connected')
    })

    this.client.on('close', () => {
      this.connected = false
      logger.info('Vue3 IPC adapter disconnected')
    })

    this.client.on('error', (error: Error) => {
      logger.error('Vue3 IPC adapter error', { error: error.message })
    })
  }

  // 连接管理
  async connect(): Promise<void> {
    try {
      await this.client.connect()
      this.connected = true
    } catch (error) {
      logger.error('Failed to connect Vue3 IPC adapter', { error: error instanceof Error ? error.message : String(error) })
      throw error
    }
  }

  disconnect(): void {
    this.client.disconnect()
    this.connected = false
  }

  isConnected(): boolean {
    return this.connected && this.client.isConnected
  }

  // 代理控制方法
  async startProxy(port?: number): Promise<any> {
    return this.client.sendRequest('proxy.start', { port: port || 8888 })
  }

  async stopProxy(): Promise<any> {
    return this.client.sendRequest('proxy.stop')
  }

  async getProxyStatus(): Promise<any> {
    return this.client.sendRequest('proxy.getStatus')
  }

  async restartProxy(port?: number): Promise<any> {
    return this.client.sendRequest('proxy.restart', { port: port || 8888 })
  }

  // 请求管理方法
  async getRequests(options?: any): Promise<any[]> {
    const response = await this.client.sendRequest('requests.list', options)
    return response.requests || []
  }

  async getRequest(id: string): Promise<any> {
    return this.client.sendRequest('requests.get', { id })
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return this.client.sendRequest('requests.delete', { ids })
  }

  async clearRequests(): Promise<any> {
    return this.client.sendRequest('requests.clear')
  }

  // 拦截控制方法
  async enableIntercept(): Promise<any> {
    return this.client.sendRequest('intercept.enable')
  }

  async disableIntercept(): Promise<any> {
    return this.client.sendRequest('intercept.disable')
  }

  async forwardRequest(requestId: string): Promise<any> {
    return this.client.sendRequest('intercept.forward', { requestId })
  }

  async dropRequest(requestId: string): Promise<any> {
    return this.client.sendRequest('intercept.drop', { requestId })
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    return this.client.sendRequest('intercept.modify', { requestId, modifications })
  }

  // 重放功能
  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return this.client.sendRequest('replay.start', { 
      type: 'single',
      request,
      config 
    })
  }

  // 统计信息
  async getStatistics(): Promise<any> {
    return this.client.sendRequest('stats.get')
  }

  // 事件管理 - 这些方法在Vue3环境中可能不完全支持
  on(event: string, callback: Function): void {
    this.client.on(event, callback)
  }

  off(event: string, callback?: Function): void {
    this.client.off(event, callback)
  }

  // 可选方法（在Vue3环境中不支持）
  async minimizeWindow(): Promise<boolean> {
    logger.warn('minimizeWindow not supported in Vue3 environment')
    return false
  }

  async maximizeWindow(): Promise<boolean> {
    logger.warn('maximizeWindow not supported in Vue3 environment')
    return false
  }

  async closeWindow(): Promise<boolean> {
    logger.warn('closeWindow not supported in Vue3 environment')
    return false
  }

  async quitApp(): Promise<boolean> {
    logger.warn('quitApp not supported in Vue3 environment')
    return false
  }

  async restartApp(): Promise<boolean> {
    logger.warn('restartApp not supported in Vue3 environment')
    return false
  }

  async getAppVersion(): Promise<string> {
    logger.warn('getAppVersion not supported in Vue3 environment')
    return 'vue3-dev'
  }

  async openFile(_options?: any): Promise<string[]> {
    logger.warn('openFile not supported in Vue3 environment')
    return []
  }

  async saveFile(_data: string, _options?: any): Promise<string> {
    logger.warn('saveFile not supported in Vue3 environment')
    throw new Error('File operations not supported in Vue3 environment')
  }

  async exportFile(_data: any, _format: string): Promise<string> {
    logger.warn('exportFile not supported in Vue3 environment')
    throw new Error('File operations not supported in Vue3 environment')
  }

  async getSystemInfo(): Promise<any> {
    return {
      platform: 'vue3-dev',
      environment: 'development',
      timestamp: new Date().toISOString()
    }
  }

  async backupData(_path?: string): Promise<any> {
    logger.warn('backupData not supported in Vue3 environment')
    throw new Error('Backup operations not supported in Vue3 environment')
  }

  async restoreData(_path: string): Promise<any> {
    logger.warn('restoreData not supported in Vue3 environment')
    throw new Error('Restore operations not supported in Vue3 environment')
  }

  /**
   * 获取适配器诊断信息
   */
  getDiagnostics(): any {
    return {
      type: 'Vue3IPCAdapter',
      connected: this.connected,
      client: this.client.getDiagnostics()
    }
  }

  // 通用调用方法 - 通过UnixSocketClient进行通用调用
  async call(method: string, params?: any): Promise<any> {
    return this.client.sendRequest(method, params || {})
  }

  // 获取拦截规则
  async getInterceptRules(): Promise<any[]> {
    try {
      const result = await this.client.sendRequest('intercept.getRules', {})
      return Array.isArray(result) ? result : []
    } catch (error) {
      logger.error('Failed to get intercept rules via Vue3 adapter', { error: error instanceof Error ? error.message : String(error) })
      return []
    }
  }

  // 获取拦截队列
  async getInterceptQueue(): Promise<any[]> {
    try {
      const result = await this.client.sendRequest('intercept.getQueue', {})
      return Array.isArray(result) ? result : []
    } catch (error) {
      logger.error('Failed to get intercept queue via Vue3 adapter', { error: error instanceof Error ? error.message : String(error) })
      return []
    }
  }

  // 获取重放历史
  async getReplayHistory(params?: any): Promise<any[]> {
    try {
      const result = await this.client.sendRequest('replay.getHistory', params || {})
      return Array.isArray(result) ? result : []
    } catch (error) {
      logger.error('Failed to get replay history via Vue3 adapter', { error: error instanceof Error ? error.message : String(error) })
      return []
    }
  }

  // 拦截状态获取
  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return this.client.sendRequest('intercept.status')
  }

  // 批量转发所有拦截的请求
  async forwardAllRequests(): Promise<any> {
    return this.client.sendRequest('intercept.forwardAll')
  }

  // 批量丢弃所有拦截的请求
  async dropAllRequests(): Promise<any> {
    return this.client.sendRequest('intercept.dropAll')
  }

  // 重置序列号
  async resetSequenceNumbers(): Promise<void> {
    await this.client.sendRequest('sequence.reset')
  }

  // 重放请求 - 提供兼容性实现
  async replayRequest(request: any, config?: any): Promise<any> {
    return this.replayRequestWithConfig(request, config || {})
  }
}