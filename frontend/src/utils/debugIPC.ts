/**
 * IPC调试工具 - 用于测试和诊断IPC通信
 */

import { EnvironmentDetector } from '../services/api/environmentDetector'
import { CommunicationFactory } from '../services/api/communicationFactory'
import { logger } from './logger'

export class IPCDebugger {
  /**
   * 检测当前环境信息
   */
  static checkEnvironment(): void {
    const env = EnvironmentDetector.getEnvironmentInfo()
    
    console.group('🔍 IPC Environment Detection')
    console.log('Environment:', env.environment)
    console.log('Is Electron:', env.isElectron)
    console.log('Is Browser:', env.isBrowser)
    console.log('Is Vue3 Development:', EnvironmentDetector.isVue3Development())
    console.log('Is Direct IPC Supported:', EnvironmentDetector.isDirectIPCSupported())
    console.log('Is IPC Available:', env.isIPCAvailable)
    console.log('Available Methods:', EnvironmentDetector.getAvailableCommunicationMethods())
    
    if (env.userAgent) {
      console.log('User Agent:', env.userAgent)
    }
    
    if (env.electronVersion) {
      console.log('Electron Version:', env.electronVersion)
    }
    
    console.groupEnd()
  }

  /**
   * 测试通信工厂
   */
  static async testCommunicationFactory(): Promise<void> {
    console.group('🏭 Communication Factory Test')
    
    try {
      const methods = CommunicationFactory.getAvailableCommunicationMethods()
      console.log('Available Communication Methods:', methods)
      
      // 测试适配器创建
      console.log('Creating adapter...')
      CommunicationFactory.createAdapter()
      console.log('Adapter created successfully')
      
      // 测试连接
      console.log('Testing connection...')
      const connectionTest = await CommunicationFactory.testConnection()
      console.log('Connection test result:', connectionTest)
      
    } catch (error) {
      console.error('Communication factory test failed:', error)
      logger.error('Communication factory test failed', { error: error instanceof Error ? error.message : String(error) })
    }
    
    console.groupEnd()
  }

  /**
   * 诊断IPC问题
   */
  static diagnoseIPC(): void {
    console.group('🩺 IPC Diagnosis')
    
    // 环境检测
    this.checkEnvironment()
    
    // 检查window对象
    if (typeof window !== 'undefined') {
      console.log('Window location:', window.location.href)
      console.log('Window.electronAPI available:', !!(window as any).electronAPI)
      console.log('Window.golangAPI available:', !!(window as any).golangAPI)
    }
    
    // 检查process对象
    if (typeof process !== 'undefined') {
      console.log('Process env NODE_ENV:', process.env?.NODE_ENV)
      console.log('Process versions:', process.versions)
    }
    
    console.groupEnd()
  }

  /**
   * 完整IPC测试
   */
  static async runFullTest(): Promise<void> {
    console.group('🚀 Full IPC Test Suite')
    
    try {
      // 1. 环境诊断
      this.diagnoseIPC()
      
      // 2. 通信工厂测试
      await this.testCommunicationFactory()
      
      console.log('✅ Full IPC test completed successfully')
      
    } catch (error) {
      console.error('❌ Full IPC test failed:', error)
      logger.error('Full IPC test failed', { error: error instanceof Error ? error.message : String(error) })
    }
    
    console.groupEnd()
  }
}

// 导出到window对象供控制台使用
if (typeof window !== 'undefined') {
  (window as any).IPCDebugger = IPCDebugger
  console.log('💡 IPCDebugger available on window.IPCDebugger')
}