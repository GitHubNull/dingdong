/**
 * Vue3日志插件 - 统一日志系统的Vue3集成
 * 
 * 功能：
 * - 注册全局$logger方法
 * - 提供组合式API
 * - 自动集成IPC适配器
 */

import type { App } from 'vue'
import { UnifiedLogger, logger, LoggerConfig, LogLevel } from './UnifiedLogger'

// Vue3插件接口扩展
declare module 'vue' {
  interface ComponentCustomProperties {
    $logger: typeof logger
  }
}

export interface LoggerPluginOptions {
  config?: Partial<LoggerConfig>
  enableGlobalProperties?: boolean
  ipcAdapter?: any
}

/**
 * Vue3日志插件
 */
export const LoggerPlugin = {
  install(app: App, options: LoggerPluginOptions = {}) {
    const {
      config = {},
      enableGlobalProperties = true,
      ipcAdapter
    } = options

    // 如果提供了IPC适配器，自动配置
    if (ipcAdapter) {
      config.enableIPC = true
      config.ipcAdapter = ipcAdapter
    }

    // 初始化日志器
    UnifiedLogger.init(config)

    // 注册全局属性
    if (enableGlobalProperties) {
      app.config.globalProperties.$logger = logger
    }

    // 提供日志器实例
    app.provide('logger', logger)
    app.provide('unifiedLogger', UnifiedLogger.getInstance())

    // 开发环境下的调试信息
    if (process.env.NODE_ENV === 'development') {
      logger.info('Vue3 Logger Plugin initialized', {
        config: {
          level: config.level || LogLevel.INFO,
          enableConsole: config.enableConsole ?? true,
          enableIPC: config.enableIPC ?? false,
          enableLocalStorage: config.enableLocalStorage ?? true
        },
        hasIPCAdapter: !!ipcAdapter
      })
    }
  }
}

/**
 * 组合式API - 在组件中使用日志
 */
export function useLogger() {
  return {
    logger,
    debug: logger.debug,
    info: logger.info,
    warn: logger.warn,
    error: logger.error,
    fatal: logger.fatal,
    debugf: logger.debugf,
    infof: logger.infof,
    warnf: logger.warnf,
    errorf: logger.errorf,
    fatalf: logger.fatalf
  }
}

/**
 * 组合式API - 用于配置和管理日志
 */
export function useLoggerConfig() {
  const instance = UnifiedLogger.getInstance()
  
  return {
    updateConfig: (config: Partial<LoggerConfig>) => instance.updateConfig(config),
    getLocalLogs: () => instance.getLocalLogs(),
    clearLocalLogs: () => instance.clearLocalLogs(),
    
    // IPC集成辅助方法
    enableIPC: (ipcAdapter: any) => {
      instance.updateConfig({
        enableIPC: true,
        ipcAdapter
      })
    },
    
    disableIPC: () => {
      instance.updateConfig({
        enableIPC: false,
        ipcAdapter: undefined
      })
    }
  }
}

/**
 * 错误处理辅助 - 捕获Vue错误并记录日志
 */
export function setupErrorLogging(app: App) {
  // Vue全局错误处理
  app.config.errorHandler = (error, instance, info) => {
    const err = error instanceof Error ? error : new Error(String(error))
    logger.error('Vue error caught', {
      error: err.message,
      stack: err.stack,
      component: instance?.$options.name || 'Unknown',
      info
    })
  }

  // 全局未捕获错误
  window.addEventListener('error', (event) => {
    logger.error('Global error caught', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: event.error?.stack
    })
  })

  // Promise未捕获拒绝
  window.addEventListener('unhandledrejection', (event) => {
    logger.error('Unhandled promise rejection', {
      reason: event.reason,
      promise: event.promise
    })
  })
}

/**
 * 开发工具集成
 */
export function setupDevTools() {
  if (process.env.NODE_ENV === 'development') {
    // 在开发环境下暴露日志器到全局
    (window as any).dingdongLogger = logger
    ;(window as any).dingdongLoggerInstance = UnifiedLogger.getInstance()
    
    logger.debug('Development tools enabled', {
      message: 'Logger available at window.dingdongLogger'
    })
  }
}

export default LoggerPlugin