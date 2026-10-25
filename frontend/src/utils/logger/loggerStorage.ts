import type { LogEntry } from './types'

export const LOG_STORAGE_KEY = 'goditing_logs'

/**
 * 追加一条日志到本地存储，并按上限裁剪旧记录。
 */
export function saveLogEntry(entry: LogEntry, maxEntries: number): void {
  try {
    const existingLogs = JSON.parse(localStorage.getItem(LOG_STORAGE_KEY) || '[]')

    // 添加新日志
    existingLogs.push({
      ...entry,
      timestamp: entry.timestamp.toISOString()
    })

    // 限制最大条数
    if (existingLogs.length > maxEntries) {
      existingLogs.splice(0, existingLogs.length - maxEntries)
    }

    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(existingLogs))
  } catch (error) {
    // 本地存储失败时用控制台记录
    console.error('Failed to save log to localStorage:', error)
  }
}

/**
 * 读取本地存储的日志。
 */
export function readStoredLogs(): LogEntry[] {
  try {
    const logs = JSON.parse(localStorage.getItem(LOG_STORAGE_KEY) || '[]')

    return logs.map((log: any) => ({
      ...log,
      timestamp: new Date(log.timestamp)
    }))
  } catch {
    return []
  }
}

/**
 * 清空本地日志。
 */
export function clearStoredLogs(): void {
  try {
    localStorage.removeItem(LOG_STORAGE_KEY)
  } catch (error) {
    console.error('Failed to clear local logs:', error)
  }
}
