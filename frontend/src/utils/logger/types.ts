/**
 * 统一日志系统类型定义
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
