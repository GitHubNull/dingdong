/**
 * 字符串工具函数 - 单一职责原则
 * 专门负责字符串操作和安全检查
 */

/**
 * 安全的字符串startsWith检查
 * @param str - 要检查的字符串
 * @param searchString - 搜索的前缀
 * @returns 如果字符串以指定前缀开始返回true，否则返回false
 */
export function safeStartsWith(str: unknown, searchString: string): boolean {
  if (!str || typeof str !== 'string') {
    return false
  }
  
  if (!searchString || typeof searchString !== 'string') {
    return false
  }
  
  try {
    return str.startsWith(searchString)
  } catch (error) {
    console.warn('Error in safeStartsWith:', error)
    return false
  }
}

/**
 * 安全的字符串endsWith检查
 * @param str - 要检查的字符串
 * @param searchString - 搜索的后缀
 * @returns 如果字符串以指定后缀结束返回true，否则返回false
 */
export function safeEndsWith(str: unknown, searchString: string): boolean {
  if (!str || typeof str !== 'string') {
    return false
  }
  
  if (!searchString || typeof searchString !== 'string') {
    return false
  }
  
  try {
    return str.endsWith(searchString)
  } catch (error) {
    console.warn('Error in safeEndsWith:', error)
    return false
  }
}

/**
 * 安全的字符串includes检查
 * @param str - 要检查的字符串
 * @param searchString - 搜索的子字符串
 * @returns 如果字符串包含指定子字符串返回true，否则返回false
 */
export function safeIncludes(str: unknown, searchString: string): boolean {
  if (!str || typeof str !== 'string') {
    return false
  }
  
  if (!searchString || typeof searchString !== 'string') {
    return false
  }
  
  try {
    return str.includes(searchString)
  } catch (error) {
    console.warn('Error in safeIncludes:', error)
    return false
  }
}

/**
 * 检查值是否为有效的非空字符串
 * @param value - 要检查的值
 * @returns 如果是有效的非空字符串返回true，否则返回false
 */
export function isValidString(value: unknown): value is string {
  return value != null && typeof value === 'string' && value.length > 0
}

/**
 * 安全的字符串转换，处理null/undefined
 * @param value - 要转换的值
 * @param defaultValue - 默认值
 * @returns 转换后的字符串或默认值
 */
export function safeStringify(value: unknown, defaultValue: string = ''): string {
  if (value == null) {
    return defaultValue
  }
  
  if (typeof value === 'string') {
    return value
  }
  
  try {
    return String(value)
  } catch (error) {
    console.warn('Error in safeStringify:', error)
    return defaultValue
  }
}