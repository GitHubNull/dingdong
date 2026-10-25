import { LogLevel } from './types'
import type { LoggerConfig } from './types'

/**
 * 默认配置
 */
export function getDefaultConfig(): LoggerConfig {
  return {
    level: LogLevel.INFO,
    enableConsole: true,
    enableIPC: false, // 默认关闭，需要手动启用
    enableLocalStorage: true,
    maxLocalEntries: 1000
  }
}
