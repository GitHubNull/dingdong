/**
 * 编码工具函数库
 * 提供各种编码/解码功能
 */

/**
 * Base64解码为字符串（无 charset 时按 UTF-8→GB18030 智能回落）
 * @param str Base64编码的字符串
 * @param contentType 可选的 Content-Type（用于提取 charset）
 * @returns 解码后的字符串
 */
export function base64DecodeUTF8(str: string, contentType: string = ''): string {
  try {
    // 首先进行Base64解码
    const decoded = atob(str)

    // 然后按 charset 解码
    const bytes = new Uint8Array(decoded.length)
    for (let i = 0; i < decoded.length; i++) {
      bytes[i] = decoded.charCodeAt(i)
    }

    return decodeBytesWithCharset(bytes, contentType)
  } catch (error) {
    console.warn('Base64解码失败:', error)
    return str // 解码失败时返回原字符串
  }
}

/** 从 Content-Type 提取归一化 charset（gbk/gb2312 → gb18030，TextDecoder 原生支持超集） */
export function extractCharset(contentType: string = ''): string | null {
  const match = /charset\s*=\s*"?([^";,\s]+)"?/i.exec(contentType)
  if (!match) return null
  const label = match[1].trim().toLowerCase()
  if (!label) return null
  if (label === 'gbk' || label === 'gb2312' || label === 'gb_2312-80' || label === 'x-gbk') {
    return 'gb18030'
  }
  return label
}

export function isUtf8Charset(charset: string | null): boolean {
  return charset === 'utf-8' || charset === 'utf8' || charset === 'unicode-1-1-utf-8'
}

/** 将 Content-Type 的 charset 改写为 utf-8（无 charset 时补上） */
export function withUtf8Charset(contentType: string): string {
  if (/charset\s*=/i.test(contentType)) {
    return contentType.replace(/charset\s*=\s*"?([^";,\s]+)"?/i, 'charset=utf-8')
  }
  const trimmed = contentType.trim()
  return `${trimmed}; charset=utf-8`
}

export function isValidUtf8Bytes(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

function tryDecodeBytes(bytes: Uint8Array, label: string, fatal = false): string | null {
  try {
    return new TextDecoder(label, { fatal }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * 按 charset 解码字节：声明了 charset 优先使用；缺省时先严格 UTF-8，
 * 失败回落 GB18030（中文站点 GBK/GB2312 场景），最后非 fatal UTF-8 兜底。
 */
export function decodeBytesWithCharset(bytes: Uint8Array, contentType: string = ''): string {
  const charset = extractCharset(contentType)
  if (charset) {
    const decoded = tryDecodeBytes(bytes, charset)
    if (decoded !== null) return decoded
  }
  const strictUtf8 = tryDecodeBytes(bytes, 'utf-8', true)
  if (strictUtf8 !== null) return strictUtf8
  const gb18030 = tryDecodeBytes(bytes, 'gb18030')
  if (gb18030 !== null) return gb18030
  return new TextDecoder('utf-8').decode(bytes)
}

/**
 * UTF-8字符串编码为Base64
 * @param str UTF-8字符串
 * @returns Base64编码的字符串
 */
export function utf8ToBase64(str: string): string {
  try {
    const encoder = new TextEncoder()
    const bytes = encoder.encode(str)
    
    let binary = ''
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    
    return btoa(binary)
  } catch (error) {
    console.warn('UTF-8编码失败:', error)
    return str
  }
}

/**
 * 将字符串转换为十六进制显示格式
 * @param str 输入字符串
 * @param bytesPerLine 每行显示的字节数，默认16
 * @returns 十六进制格式化字符串
 */
export function stringToHex(str: string, bytesPerLine: number = 16): string {
  const encoder = new TextEncoder()
  const bytes = encoder.encode(str)
  
  let hex = ''
  let ascii = ''
  let result = ''
  
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    hex += byte.toString(16).padStart(2, '0').toUpperCase() + ' '
    ascii += (byte >= 32 && byte <= 126) ? String.fromCharCode(byte) : '.'
    
    if ((i + 1) % bytesPerLine === 0 || i === bytes.length - 1) {
      const offset = Math.floor(i / bytesPerLine) * bytesPerLine
      const hexPart = hex.padEnd(bytesPerLine * 3, ' ')
      result += `${offset.toString(16).padStart(8, '0').toUpperCase()}  ${hexPart} ${ascii}\n`
      hex = ''
      ascii = ''
    }
  }
  
  return result.trim()
}

/**
 * URL编码
 * @param str 待编码的字符串
 * @returns URL编码后的字符串
 */
export function urlEncode(str: string): string {
  return encodeURIComponent(str)
}

/**
 * URL解码
 * @param str URL编码的字符串
 * @returns 解码后的字符串
 */
export function urlDecode(str: string): string {
  try {
    return decodeURIComponent(str)
  } catch (error) {
    console.warn('URL解码失败:', error)
    return str
  }
}

/**
 * HTML实体编码
 * @param str 待编码的字符串
 * @returns HTML实体编码后的字符串
 */
export function htmlEncode(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * HTML实体解码
 * @param str HTML实体编码的字符串
 * @returns 解码后的字符串
 */
export function htmlDecode(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

const BINARY_CONTENT_TYPES = [
  'image/',
  'video/',
  'audio/',
  'application/pdf',
  'application/zip',
  'application/gzip',
  'application/x-gzip',
  'application/tar',
  'application/x-tar',
  'application/octet-stream',
  'application/x-binary',
  'application/x-msdownload',
  'application/x-shockwave-flash'
]

export function isBinaryContentType(contentType: string = ''): boolean {
  const contentTypeLower = contentType.toLowerCase()
  return BINARY_CONTENT_TYPES.some(type => contentTypeLower.includes(type))
}

export function base64ToBytes(base64Data: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64Data.trim())) return null
  try {
    const decoded = atob(base64Data)
    const bytes = new Uint8Array(decoded.length)
    for (let index = 0; index < decoded.length; index++) {
      bytes[index] = decoded.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

/**
 * 智能解码响应体数据
 * 根据Content-Type判断是否为二进制数据，对于二进制数据保持base64编码
 * @param base64Data Base64编码的数据
 * @param contentType 内容类型
 * @returns 解码后的字符串或原始base64数据
 */
export function decodeResponseBody(base64Data: string, contentType: string = ''): string {
  if (!base64Data) return ''

  const isValidBase64 = /^[A-Za-z0-9+/]*={0,2}$/.test(base64Data.trim())
  if (!isValidBase64) return base64Data

  const textTypes = [
    'text/',
    'application/json',
    'application/xml',
    'application/javascript',
    'application/ecmascript',
    'application/x-javascript',
    'application/x-www-form-urlencoded',
    'application/rss+xml',
    'application/atom+xml',
    'application/xhtml+xml'
  ]

  const contentTypeLower = contentType.toLowerCase()
  const isText = textTypes.some(type => contentTypeLower.includes(type))

  if (isBinaryContentType(contentType)) return base64Data

  if (isText || !contentType) {
    try {
      const decoded = base64DecodeUTF8(base64Data, contentType)
      // 可打印字符：排除控制字符与解码失败替换符（U+FFFD），中文等非 ASCII 文本计入可打印
      let printableChars = 0
      for (const char of decoded) {
        const code = char.codePointAt(0) ?? 0
        const isControl = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d
        if (!isControl && code !== 0xfffd) printableChars += char.length
      }
      const printableRatio = decoded.length > 0 ? printableChars / decoded.length : 1
      if (printableRatio < 0.7 && decoded.length > 100) return base64Data
      return decoded
    } catch {
      return base64Data
    }
  }

  try {
    return base64DecodeUTF8(base64Data, contentType)
  } catch {
    return base64Data
  }
}
/**
 * 字节数组编码为Base64（分块处理，避免大文件展开参数溢出）
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}
