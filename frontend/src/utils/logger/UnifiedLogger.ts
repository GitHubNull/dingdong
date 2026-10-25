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

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  FATAL = 'FATAL'
}

export interface LogField {
  [key: string]: any
}

export interface LogEntry {
  timestamp: Date
  level: LogLevel
  caller: string
  message: string
  fields?: LogField
}

export interface LoggerConfig {
  level: LogLevel
  enableConsole: boolean
  enableIPC: boolean
  enableLocalStorage: boolean
  maxLocalEntries: number
  ipcAdapter?: any // IPC适配器实例
}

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
   * 获取调用者信息
   */
  private getCaller(): string {
    const error = new Error()
    const stack = error.stack
    
    if (!stack) return 'unknown:0'
    
    const lines = stack.split('\n')
    
    // 跳过Error构造、getCaller、以及当前日志方法的调用
    for (let i = 3; i < lines.length; i++) {
      const line = lines[i]
      
      // 跳过logger内部调用
      if (line.includes('UnifiedLogger') || line.includes('Logger.ts')) {
        continue
      }
      
      // 提取文件名和行号
      const match = line.match(/at.*\((.+):(\d+):(\d+)\)/) || line.match(/at (.+):(\d+):(\d+)/)
      
      if (match) {
        const filePath = match[1]
        const lineNumber = match[2]
        
        // 只保留文件名
        const fileName = filePath.split('/').pop()?.split('\\').pop() || 'unknown'
        
        return `${fileName}:${lineNumber}`
      }
    }
    
    return 'unknown:0'
  }

  /**
   * 格式化日志消息
   */
  private formatMessage(level: LogLevel, message: string, fields?: LogField): string {
    // 时间格式: 2025-07-20 14:35:22.458
    const timestamp = new Date().toISOString()
      .replace('T', ' ')
      .replace('Z', '')
      .substring(0, 23)
    
    // 级别格式: [INFO]
    const levelStr = `[${level}]`
    
    // 获取调用位置
    const caller = this.getCaller()
    
    // 构建消息
    let finalMessage = message
    
    // 如果有字段，添加到消息后面
    if (fields && Object.keys(fields).length > 0) {
      const fieldStrings = Object.entries(fields).map(([key, value]) => {
        return `${key}=${JSON.stringify(value)}`
      })
      
      if (finalMessage) {
        finalMessage = `${finalMessage}. ${fieldStrings.join(', ')}`
      } else {
        finalMessage = fieldStrings.join(', ')
      }
    }
    
    // 最终格式: timestamp level caller - message
    return `${timestamp} ${levelStr} ${caller} - ${finalMessage}`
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
    
    try {
      const storageKey = 'goditing_logs'
      const existingLogs = JSON.parse(localStorage.getItem(storageKey) || '[]')
      
      // 添加新日志
      existingLogs.push({
        ...entry,
        timestamp: entry.timestamp.toISOString()
      })
      
      // 限制最大条数
      if (existingLogs.length > this.config.maxLocalEntries) {
        existingLogs.splice(0, existingLogs.length - this.config.maxLocalEntries)
      }
      
      localStorage.setItem(storageKey, JSON.stringify(existingLogs))
    } catch (error) {
      // 本地存储失败时用控制台记录
      console.error('Failed to save log to localStorage:', error)
    }
  }

  /**
   * 核心日志方法
   */
  private log(level: LogLevel, message: string, fields?: LogField): void {
    if (!this.shouldLog(level)) return
    
    const formattedMessage = this.formatMessage(level, message, fields)
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      caller: this.getCaller(),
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
    this.debug(this.sprintf(format, ...args))
  }

  /**
   * 格式化Info日志
   */
  infof(format: string, ...args: any[]): void {
    this.info(this.sprintf(format, ...args))
  }

  /**
   * 格式化Warn日志
   */
  warnf(format: string, ...args: any[]): void {
    this.warn(this.sprintf(format, ...args))
  }

  /**
   * 格式化Error日志
   */
  errorf(format: string, ...args: any[]): void {
    this.error(this.sprintf(format, ...args))
  }

  /**
   * 格式化Fatal日志
   */
  fatalf(format: string, ...args: any[]): void {
    this.fatal(this.sprintf(format, ...args))
  }

  /**
   * 简单的sprintf实现
   */
  private sprintf(format: string, ...args: any[]): string {
    let i = 0
    return format.replace(/%[sdifj%]/g, (match) => {
      if (i >= args.length) return match
      
      const arg = args[i++]
      switch (match) {
        case '%s': return String(arg)
        case '%d': 
        case '%i': return String(Number(arg))
        case '%f': return String(Number(arg))
        case '%j': return JSON.stringify(arg)
        case '%%': return '%'
        default: return match
      }
    })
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
    try {
      const storageKey = 'goditing_logs'
      const logs = JSON.parse(localStorage.getItem(storageKey) || '[]')
      
      return logs.map((log: any) => ({
        ...log,
        timestamp: new Date(log.timestamp)
      }))
    } catch {
      return []
    }
  }

  /**
   * 清空本地日志
   */
  clearLocalLogs(): void {
    try {
      localStorage.removeItem('goditing_logs')
    } catch (error) {
      console.error('Failed to clear local logs:', error)
    }
  }
}

/**
 * 默认配置
 */
function getDefaultConfig(): LoggerConfig {
  return {
    level: LogLevel.INFO,
    enableConsole: true,
    enableIPC: false, // 默认关闭，需要手动启用
    enableLocalStorage: true,
    maxLocalEntries: 1000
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