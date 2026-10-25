/**
 * 统一日志系统 - 前端版本
 * 
 * 实现与后端一致的日志格式：
 * 2025-07-20 14:35:22.458 [INFO] Component.vue:32 - User login succeeded. userId=12345, device=Android
 * 
 * 功能：
 * - 与后端相同的日志格式
 * - 支持IPC传输到后端
 * - 本地存储和配置管理
 * - Vue3插件集成
 */

import { LogLevel } from './types'
import type { LogEntry, LogField, LoggerConfig } from './types'
import { formatMessage, getCaller, sprintf } from './loggerFormat'
import { getDefaultConfig } from './loggerConfig'
import { clearStoredLogs, readStoredLogs, saveLogEntry } from './loggerStorage'

export { LogLevel }
export type { LogEntry, LogField, LoggerConfig }

/**
 * 统一日志器类
 */
export class UnifiedLogger {
  private config: LoggerConfig
  private static instance: UnifiedLogger | null = null

  constructor(config: LoggerConfig) {
    this.config = config
  }

  /**
   * 单例模式获取实例
   */
  static getInstance(): UnifiedLogger {
    if (!UnifiedLogger.instance) {
      UnifiedLogger.instance = new UnifiedLogger(getDefaultConfig())
    }
    return UnifiedLogger.instance
  }

  /**
   * 初始化日志器
   */
  static init(config: Partial<LoggerConfig>): void {
    const finalConfig = { ...getDefaultConfig(), ...config }
    UnifiedLogger.instance = new UnifiedLogger(finalConfig)
  }

  /**
   * 检查日志级别是否应该输出
   */
  private shouldLog(level: LogLevel): boolean {
    const levels = [LogLevel.DEBUG, LogLevel.INFO, LogLevel.WARN, LogLevel.ERROR, LogLevel.FATAL]
    const configLevel = levels.indexOf(this.config.level)
    const messageLevel = levels.indexOf(level)
    
    return messageLevel >= configLevel
  }

  /**
   * 输出日志到控制台
   */
  private outputToConsole(formattedMessage: string, level: LogLevel): void {
    if (!this.config.enableConsole) return
    
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(formattedMessage)
        break
      case LogLevel.INFO:
        console.info(formattedMessage)
        break
      case LogLevel.WARN:
        console.warn(formattedMessage)
        break
      case LogLevel.ERROR:
      case LogLevel.FATAL:
        console.error(formattedMessage)
        break
    }
  }

  /**
   * 发送日志到后端IPC
   */
  private async sendToIPC(entry: LogEntry): Promise<void> {
    if (!this.config.enableIPC || !this.config.ipcAdapter) return
    
    try {
      // 发送日志到后端
      await this.config.ipcAdapter.sendLog?.(entry)
    } catch (error) {
      // IPC发送失败时不要再次记录日志，避免无限循环
      console.error('Failed to send log via IPC:', error)
    }
  }

  /**
   * 保存日志到本地存储
   */
  private saveToLocalStorage(entry: LogEntry): void {
    if (!this.config.enableLocalStorage) return
    saveLogEntry(entry, this.config.maxLocalEntries)
  }

  /**
   * 核心日志方法
   */
  private log(level: LogLevel, message: string, fields?: LogField): void {
    if (!this.shouldLog(level)) return
    
    const formattedMessage = formatMessage(level, message, fields)
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      caller: getCaller(),
      message,
      fields
    }
    
    // 输出到控制台
    this.outputToConsole(formattedMessage, level)
    
    // 发送到IPC（异步）
    this.sendToIPC(entry).catch(() => {
      // 静默处理IPC错误
    })
    
    // 保存到本地存储
    this.saveToLocalStorage(entry)
  }

  /**
   * Debug日志
   */
  debug(message: string, fields?: LogField): void {
    this.log(LogLevel.DEBUG, message, fields)
  }

  /**
   * Info日志
   */
  info(message: string, fields?: LogField): void {
    this.log(LogLevel.INFO, message, fields)
  }

  /**
   * Warn日志
   */
  warn(message: string, fields?: LogField): void {
    this.log(LogLevel.WARN, message, fields)
  }

  /**
   * Error日志
   */
  error(message: string, fields?: LogField): void {
    this.log(LogLevel.ERROR, message, fields)
  }

  /**
   * Fatal日志
   */
  fatal(message: string, fields?: LogField): void {
    this.log(LogLevel.FATAL, message, fields)
  }

  /**
   * 格式化Debug日志
   */
  debugf(format: string, ...args: any[]): void {
    this.debug(sprintf(format, ...args))
  }

  /**
   * 格式化Info日志
   */
  infof(format: string, ...args: any[]): void {
    this.info(sprintf(format, ...args))
  }

  /**
   * 格式化Warn日志
   */
  warnf(format: string, ...args: any[]): void {
    this.warn(sprintf(format, ...args))
  }

  /**
   * 格式化Error日志
   */
  errorf(format: string, ...args: any[]): void {
    this.error(sprintf(format, ...args))
  }

  /**
   * 格式化Fatal日志
   */
  fatalf(format: string, ...args: any[]): void {
    this.fatal(sprintf(format, ...args))
  }

  /**
   * 更新配置
   */
  updateConfig(newConfig: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...newConfig }
  }

  /**
   * 获取本地存储的日志
   */
  getLocalLogs(): LogEntry[] {
    return readStoredLogs()
  }

  /**
   * 清空本地日志
   */
  clearLocalLogs(): void {
    clearStoredLogs()
  }
}

/**
 * 全局便捷方法
 */
export const logger = {
  debug: (message: string, fields?: LogField) => UnifiedLogger.getInstance().debug(message, fields),
  info: (message: string, fields?: LogField) => UnifiedLogger.getInstance().info(message, fields),
  warn: (message: string, fields?: LogField) => UnifiedLogger.getInstance().warn(message, fields),
  error: (message: string, fields?: LogField) => UnifiedLogger.getInstance().error(message, fields),
  fatal: (message: string, fields?: LogField) => UnifiedLogger.getInstance().fatal(message, fields),
  
  debugf: (format: string, ...args: any[]) => UnifiedLogger.getInstance().debugf(format, ...args),
  infof: (format: string, ...args: any[]) => UnifiedLogger.getInstance().infof(format, ...args),
  warnf: (format: string, ...args: any[]) => UnifiedLogger.getInstance().warnf(format, ...args),
  errorf: (format: string, ...args: any[]) => UnifiedLogger.getInstance().errorf(format, ...args),
  fatalf: (format: string, ...args: any[]) => UnifiedLogger.getInstance().fatalf(format, ...args),
  
  init: (config: Partial<LoggerConfig>) => UnifiedLogger.init(config),
  getInstance: () => UnifiedLogger.getInstance(),
  updateConfig: (config: Partial<LoggerConfig>) => UnifiedLogger.getInstance().updateConfig(config),
  getLocalLogs: () => UnifiedLogger.getInstance().getLocalLogs(),
  clearLocalLogs: () => UnifiedLogger.getInstance().clearLocalLogs()
}

// 兼容性方法，逐步替换console.*
export const legacyLogger = {
  log: (message: any, ...args: any[]) => {
    const msg = typeof message === 'string' ? message : JSON.stringify(message)
    const fields = args.length > 0 ? { args } : undefined
    logger.info(msg, fields)
  },
  info: (message: any, ...args: any[]) => {
    const msg = typeof message === 'string' ? message : JSON.stringify(message)
    const fields = args.length > 0 ? { args } : undefined
    logger.info(msg, fields)
  },
  warn: (message: any, ...args: any[]) => {
    const msg = typeof message === 'string' ? message : JSON.stringify(message)
    const fields = args.length > 0 ? { args } : undefined
    logger.warn(msg, fields)
  },
  error: (message: any, ...args: any[]) => {
    const msg = typeof message === 'string' ? message : JSON.stringify(message)
    const fields = args.length > 0 ? { args } : undefined
    logger.error(msg, fields)
  },
  debug: (message: any, ...args: any[]) => {
    const msg = typeof message === 'string' ? message : JSON.stringify(message)
    const fields = args.length > 0 ? { args } : undefined
    logger.debug(msg, fields)
  }
}

export default logger
