/**
 * 全局日期时间格式核心（纯函数，不依赖 Vue/设置 store）。
 * 占位符：YYYY YY MM DD HH hh mm ss SSS SSSS A a；
 * SSS=毫秒（3 位），SSSS=0.1 毫秒（4 位，JS Date 精度极限，第 4 位恒为 0 的整数倍）。
 */

export const DEFAULT_DATETIME_PATTERN = 'YYYY-MM-DD HH:mm:ss'
export const DATETIME_PATTERN_MAX_LEN = 64

/** 最长匹配优先，与后端 settings/ui.rs 的白名单保持一致。 */
const TOKENS = ['SSSS', 'YYYY', 'SSS', 'YY', 'MM', 'DD', 'HH', 'hh', 'mm', 'ss', 'A', 'a'] as const

const DATE_TOKENS = new Set(['YYYY', 'YY', 'MM', 'DD'])
const TIME_TOKENS = new Set(['HH', 'hh', 'mm', 'ss', 'SSS', 'SSSS', 'A', 'a'])

interface PatternPart {
  kind: 'token' | 'literal'
  text: string
}

export function tokenizePattern(pattern: string): PatternPart[] {
  const parts: PatternPart[] = []
  let rest = pattern
  let literal = ''
  while (rest.length) {
    const token = TOKENS.find((candidate) => rest.startsWith(candidate))
    if (token) {
      if (literal) {
        parts.push({ kind: 'literal', text: literal })
        literal = ''
      }
      parts.push({ kind: 'token', text: token })
      rest = rest.slice(token.length)
      continue
    }
    literal += rest[0]
    rest = rest.slice(1)
  }
  if (literal) parts.push({ kind: 'literal', text: literal })
  return parts
}

/** 校验格式模板；返回 null 表示合法，否则返回错误描述（供设置页预校验）。 */
export function validateDatetimePattern(pattern: string): string | null {
  const trimmed = pattern.trim()
  if (!trimmed) return '日期时间格式不能为空'
  if (trimmed.length > DATETIME_PATTERN_MAX_LEN) {
    return `日期时间格式不能超过 ${DATETIME_PATTERN_MAX_LEN} 字节`
  }
  const parts = tokenizePattern(trimmed)
  for (const part of parts) {
    if (part.kind === 'literal') {
      for (const ch of part.text) {
        if (/[A-Za-z]/.test(ch)) return `日期时间格式包含无法识别的字母: ${ch}`
        if (ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f) {
          return '日期时间格式不能包含控制字符'
        }
      }
    }
  }
  const tokens = new Set(parts.filter((part) => part.kind === 'token').map((part) => part.text))
  const hasYear = tokens.has('YYYY') || tokens.has('YY')
  const hasHour = tokens.has('HH') || tokens.has('hh')
  if (!(hasYear && tokens.has('MM') && tokens.has('DD') && hasHour && tokens.has('mm') && tokens.has('ss'))) {
    return '日期时间格式必须包含 YYYY、MM、DD、HH、mm、ss 占位符'
  }
  return null
}

const pad = (value: number, width = 2): string => String(value).padStart(width, '0')

/** 按模板格式化（始终本机时区）。 */
export function formatByPattern(date: Date, pattern: string): string {
  const hours = date.getHours()
  const tokenValue = (token: string): string => {
    switch (token) {
      case 'YYYY': return pad(date.getFullYear(), 4)
      case 'YY': return pad(date.getFullYear() % 100)
      case 'MM': return pad(date.getMonth() + 1)
      case 'DD': return pad(date.getDate())
      case 'HH': return pad(hours)
      case 'hh': return pad(hours % 12 || 12)
      case 'mm': return pad(date.getMinutes())
      case 'ss': return pad(date.getSeconds())
      case 'SSS': return pad(date.getMilliseconds(), 3)
      case 'SSSS': return pad(date.getMilliseconds() * 10, 4)
      case 'A': return hours < 12 ? 'AM' : 'PM'
      case 'a': return hours < 12 ? 'am' : 'pm'
      default: return token
    }
  }
  return tokenizePattern(pattern)
    .map((part) => (part.kind === 'token' ? tokenValue(part.text) : part.text))
    .join('')
}

/** 自动模式：按系统地区（locale）选择当地惯用格式；默认中国标准格式。 */
const AUTO_PATTERNS: Array<[RegExp, string]> = [
  [/^zh/i, 'YYYY-MM-DD HH:mm:ss'],
  [/^ja/i, 'YYYY/MM/DD HH:mm:ss'],
  [/^ko/i, 'YYYY. MM. DD. HH:mm:ss'],
  [/^en[-_]US/i, 'MM/DD/YYYY hh:mm:ss A'],
  [/^en/i, 'DD/MM/YYYY HH:mm:ss'],
  [/^(de|nl|ru|pl|tr|it|uk|be|bg|sr|hr|cs|sk|sl|fi|no|da|sv|et|lv|lt)/i, 'DD.MM.YYYY HH:mm:ss'],
  [/^(fr|es|pt|el|hu|ro|ar|he|th|vi|id|ms)/i, 'DD/MM/YYYY HH:mm:ss']
]

export function systemLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || navigator.language || 'zh-CN'
  } catch {
    return 'zh-CN'
  }
}

export function autoPatternForLocale(locale: string): string {
  const hit = AUTO_PATTERNS.find(([regex]) => regex.test(locale))
  return hit ? hit[1] : DEFAULT_DATETIME_PATTERN
}

/** 提取模板中的时间子模板（首个时间占位符起到末尾，剥掉前导分隔符）。 */
export function timeSubpattern(pattern: string): string {
  const parts = tokenizePattern(pattern)
  const start = parts.findIndex((part) => part.kind === 'token' && TIME_TOKENS.has(part.text))
  if (start < 0) return 'HH:mm:ss'
  return parts
    .slice(start)
    .map((part) => part.text)
    .join('')
    .replace(/^[\s\-/.:_T]+/, '')
}

/** 提取模板中的日期子模板（开头到最后一个日期占位符，剥掉尾部分隔符）。 */
export function dateSubpattern(pattern: string): string {
  const parts = tokenizePattern(pattern)
  let end = -1
  parts.forEach((part, index) => {
    if (part.kind === 'token' && DATE_TOKENS.has(part.text)) end = index
  })
  if (end < 0) return 'YYYY-MM-DD'
  return parts
    .slice(0, end + 1)
    .map((part) => part.text)
    .join('')
    .replace(/[\s\-/.:_T]+$/, '')
}

const NAIVE_DATETIME = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?)?$/

/**
 * 解析输入为 Date；无时区标记的朴素串按 naiveUtc 决定解释为 UTC 还是本地。
 * 解析失败返回 null。
 */
export function parseDateInput(
  input: Date | string | number | null | undefined,
  naiveUtc = false
): Date | null {
  if (input === null || input === undefined || input === '') return null
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input
  if (typeof input === 'number') {
    const date = new Date(input)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const text = String(input).trim()
  if (!text) return null
  if (NAIVE_DATETIME.test(text)) {
    const iso = text.replace(' ', 'T') + (naiveUtc ? 'Z' : '')
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 文件名安全化：非法字符与控制字符转 -，空白折叠为 _。 */
export function sanitizeFilenamePart(text: string): string {
  return text
    .replace(/[\\/:*?"<>|]/g, '-')
    .split('')
    .map((ch) => (ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f ? '-' : ch))
    .join('')
    .replace(/\s+/g, '_')
    .replace(/-{2,}/g, '-')
}

/** 按模板生成文件名时间戳（本机时区，文件名安全）。 */
export function formatFilenameStamp(date: Date, pattern: string): string {
  return sanitizeFilenamePart(formatByPattern(date, pattern))
}
