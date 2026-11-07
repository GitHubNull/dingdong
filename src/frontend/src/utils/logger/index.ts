/**
 * 统一日志系统 - 导出入口
 * 
 * 提供完整的日志解决方案：
 * - 与后端格式一致的日志记录
 * - Vue3插件集成
 * - IPC通信支持
 * - 本地存储管理
 */

// 先导入依赖项避免循环依赖
import { LogLevel, UnifiedLogger, logger } from './UnifiedLogger'

// 核心日志器
export {
  UnifiedLogger,
  LogLevel,
  logger,
  legacyLogger,
  type LogField,
  type LogEntry,
  type LoggerConfig
} from './UnifiedLogger'

// Vue3插件
export {
  LoggerPlugin,
  useLogger,
  useLoggerConfig,
  setupErrorLogging,
  setupDevTools,
  type LoggerPluginOptions
} from './vue3Plugin'

// 默认导出
export { logger as default } from './UnifiedLogger'

/**
 * 快速初始化方法
 */
export function initLogger(config?: {
  level?: string
  enableIPC?: boolean
  ipcAdapter?: any
}) {
  const loggerConfig = {
    level: config?.level === 'debug' ? LogLevel.DEBUG : 
           config?.level === 'warn' ? LogLevel.WARN :
           config?.level === 'error' ? LogLevel.ERROR : LogLevel.INFO,
    enableConsole: true,
    enableIPC: config?.enableIPC || false,
    enableLocalStorage: true,
    maxLocalEntries: 1000,
    ipcAdapter: config?.ipcAdapter
  }
  
  UnifiedLogger.init(loggerConfig)
  return logger
}