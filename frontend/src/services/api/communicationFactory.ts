import type { CommunicationAdapter } from './communicationAdapter'
import { EnvironmentDetector } from './environmentDetector'
import { ElectronIPCAdapter } from './electronIPCAdapter'
import { Vue3IPCAdapter } from './vue3IPCAdapter'
import { WailsAdapter } from './wailsAdapter'
import { TauriAdapter } from './tauriAdapter'
import { logger } from '../../utils/logger'

/**
 * 通信工厂类 - 增强IPC架构
 * 
 * 职责：
 * - 支持Electron环境和Vue3开发环境
 * - 根据环境选择合适的IPC通信适配器
 * - 提供统一的IPC通信接口
 */
export class CommunicationFactory {
  private static instance: CommunicationAdapter | null = null

  /**
   * 创建通信适配器（纯IPC模式）
   */
  static createAdapter(): CommunicationAdapter {
    if (this.instance) {
      return this.instance
    }

    // 首先验证环境是否支持IPC
    try {
      EnvironmentDetector.validateIPCEnvironment()
    } catch (error: any) {
      logger.fatal('IPC environment validation failed', {
        error: error.message,
        diagnostics: EnvironmentDetector.getIPCDiagnostics()
      })
      throw error
    }

    const environment = EnvironmentDetector.getEnvironment()
    const diagnostics = EnvironmentDetector.getIPCDiagnostics()
    
    logger.info('Creating communication adapter', {
      environment,
      diagnostics
    })

    try {
      switch (environment) {
        case 'tauri':
          logger.info('Creating Tauri adapter')
          this.instance = new TauriAdapter()
          break

        case 'wails':
          // Wails环境：使用Wails运行时API
          if (!diagnostics.wailsAPIs) {
            const error = new Error('Wails环境中缺少必要的go API')
            logger.fatal('Wails APIs not available', {
              environment,
              error: error.message
            })
            throw error
          }
          
          logger.info('Creating Wails adapter')
          this.instance = new WailsAdapter()
          break

        case 'electron':
          // Electron环境：使用preload脚本暴露的APIs
          if (!diagnostics.electronAPIs || !diagnostics.golangAPIs) {
            const missingAPIs = []
            if (!diagnostics.electronAPIs) missingAPIs.push('electronAPI')
            if (!diagnostics.golangAPIs) missingAPIs.push('golangAPI')
            
            const error = new Error(`Electron环境中缺少必要的APIs: ${missingAPIs.join(', ')}`)
            logger.fatal('Electron APIs not available', {
              environment,
              missingAPIs,
              error: error.message
            })
            throw error
          }
          
          logger.info('Creating Electron IPC adapter')
          this.instance = new ElectronIPCAdapter()
          break

        case 'vue3-dev':
          // Vue3开发环境：使用直接Unix套接字连接
          logger.info('Creating Vue3 direct IPC adapter')
          this.instance = new Vue3IPCAdapter()
          break

        case 'browser': {
          // 普通浏览器环境：完全禁止
          const browserError = new Error('浏览器环境不支持IPC通信！请使用Wails、Vue3开发环境或Electron环境。')
          logger.fatal('Browser environment rejected', {
            environment,
            error: browserError.message
          })
          throw browserError
        }

        default: {
          // 未知/不支持的环境
          const unknownError = new Error(`不支持的环境: ${environment}. 仅支持: tauri, wails, electron, vue3-dev`)
          logger.fatal('Unsupported environment', {
            environment,
            error: unknownError.message,
            diagnostics
          })
          throw unknownError
        }
      }
    } catch (error: any) {
      logger.fatal('Failed to create communication adapter', {
        error: error.message,
        stack: error.stack,
        environment,
        diagnostics
      })
      throw error
    }

    logger.info('Communication adapter created successfully', {
      environment,
      adapterType: this.instance?.constructor.name
    })

    return this.instance!
  }

  /**
   * 获取当前适配器实例
   */
  static getInstance(): CommunicationAdapter | null {
    return this.instance
  }

  /**
   * 重置适配器实例（主要用于测试）
   */
  static resetInstance(): void {
    if (this.instance) {
      // 先断开连接
      try {
        this.instance.disconnect()
      } catch (error: any) {
        logger.warn('Error disconnecting adapter', {
          error: error.message
        })
      }
    }
    this.instance = null
  }

  /**
   * 强制创建IPC适配器（用于测试）
   */
  static createIPCAdapter(): CommunicationAdapter {
    const environment = EnvironmentDetector.getEnvironment()
    if (environment === 'wails') {
      return new WailsAdapter()
    } else if (environment === 'vue3-dev') {
      return new Vue3IPCAdapter()
    } else {
      return new ElectronIPCAdapter()
    }
  }

  /**
   * 检测并报告可用的通信方式
   */
  static getAvailableCommunicationMethods(): {
    environment: string
    methods: string[]
    required: string
    current?: string
    adapter?: string
  } {
    const environment = EnvironmentDetector.getEnvironment()
    
    let current: string | undefined
    let adapter: string | undefined
    if (this.instance) {
      current = 'ipc'
      if (environment === 'wails') {
        adapter = 'wails'
      } else if (environment === 'vue3-dev') {
        adapter = 'vue3-ipc'
      } else if (environment === 'electron') {
        adapter = 'electron-ipc'
      }
    }

    return {
      environment,
      methods: ['ipc'],
      required: 'ipc',
      current,
      adapter
    }
  }

  /**
   * 测试IPC适配器连接
   */
  static async testConnection(): Promise<{
    success: boolean
    adapter: string
    environment: string
    details?: any
    error?: string
  }> {
    try {
      const adapter = this.createAdapter()
      const environment = EnvironmentDetector.getEnvironment()
      
      let adapterType = 'ipc'
      if (environment === 'wails') {
        adapterType = 'wails'
      } else if (environment === 'vue3-dev') {
        adapterType = 'vue3-ipc'
      } else if (environment === 'electron') {
        adapterType = 'electron-ipc'
      }

      await adapter.connect()
      
      // 尝试获取代理状态来测试连接
      const status = await adapter.getProxyStatus()
      
      return {
        success: true,
        adapter: adapterType,
        environment,
        details: {
          connected: adapter.isConnected(),
          status,
          adapterType
        }
      }
    } catch (error) {
      const environment = EnvironmentDetector.getEnvironment()
      let adapterType = 'ipc'
      if (environment === 'wails') {
        adapterType = 'wails'
      } else if (environment === 'vue3-dev') {
        adapterType = 'vue3-ipc'
      } else if (environment === 'electron') {
        adapterType = 'electron-ipc'
      }
      
      return {
        success: false,
        adapter: adapterType,
        environment,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  }
}