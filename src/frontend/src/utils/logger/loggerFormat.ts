import { LogLevel } from './types'
import type { LogField } from './types'
import { formatByPattern } from '@/utils/datetime'

/**
 * 获取调用者信息。
 * 栈帧从第 3 行开始扫描，跳过日志器内部调用，只保留文件名和行号。
 */
export function getCaller(): string {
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
 * 格式化日志消息。
 * 最终格式: timestamp level caller - message
 */
export function formatMessage(level: LogLevel, message: string, fields?: LogField): string {
  // 时间格式（本机时区）: 2025-07-20 14:35:22.458
  const timestamp = formatByPattern(new Date(), 'YYYY-MM-DD HH:mm:ss.SSS')

  // 级别格式: [INFO]
  const levelStr = `[${level}]`

  // 获取调用位置
  const caller = getCaller()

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
 * 简单的sprintf实现
 */
export function sprintf(format: string, ...args: any[]): string {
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
