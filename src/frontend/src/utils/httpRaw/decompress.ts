import * as pako from 'pako'
import { i18n } from '@/i18n'

/**
 * Gzip解压缩工具函数
 * @param compressedData 压缩后的数据
 * @returns 解压缩后的文本
 */
export function decompressGzip(compressedData: Uint8Array): string {
  try {
    const decompressed = pako.inflate(compressedData, { to: 'string' })
    return decompressed
  } catch (error) {
    console.warn('Gzip解压缩失败:', error)
    throw error
  }
}

/**
 * 检测内容是否为gzip压缩格式
 * @param data 数据
 * @returns 是否为gzip格式
 */
export function isGzipCompressed(data: string): boolean {
  // 检测gzip魔数（前两个字节为0x1f 0x8b）
  if (data.length < 2) return false
  
  // 尝试将字符串转换为字节数组
  try {
    const bytes = new Uint8Array(data.length)
    for (let i = 0; i < data.length; i++) {
      bytes[i] = data.charCodeAt(i)
    }
    
    // 检查gzip魔数
    return bytes[0] === 0x1f && bytes[1] === 0x8b
  } catch {
    return false
  }
}

const BINARY_SAMPLE_LENGTH = 200
const BINARY_SUSPICIOUS_RATIO = 0.05

/**
 * 判断文本前段是否像二进制数据：只统计控制字符与 U+FFFD 替换符，
 * 中文等非 ASCII 可打印字符属于合法文本，不能算作二进制。
 */
export function looksLikeBinaryContent(text: string, sampleLength: number = BINARY_SAMPLE_LENGTH): boolean {
  const sample = text.slice(0, sampleLength)
  if (!sample) return false

  let suspicious = 0
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i)
    if (code === 0x00) return true
    const isControl = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d
    const isC1 = code >= 0x7f && code <= 0x9f
    if (isControl || isC1 || code === 0xfffd) suspicious++
  }

  return suspicious / sample.length > BINARY_SUSPICIOUS_RATIO
}

/**
 * 尝试解压缩内容
 * @param content 原始内容
 * @param contentType 内容类型
 * @param contentEncoding 内容编码
 * @returns 解压缩后的内容
 */
export function tryDecompressContent(content: string, contentType: string = '', contentEncoding: string = ''): string {
  if (!content) return content

  // 检测是否为需要解压缩的文本文件
  const isJavaScript = contentType.toLowerCase().includes('javascript') || contentType.toLowerCase().includes('application/javascript')
  const isASPX = contentType.toLowerCase().includes('aspx') || contentType.toLowerCase().includes('text/html')
  const isTextFile = contentType.toLowerCase().includes('text/') || isJavaScript || isASPX

  // 检测gzip魔数 (0x1f, 0x8b)
  const hasGzipMagic = content.length >= 2 &&
    content.charCodeAt(0) === 0x1F &&
    content.charCodeAt(1) === 0x8B

  // 后端在返回详情前已按 Content-Encoding 解压，headers 仍保留 gzip 声明；
  // 只认 gzip 魔数，避免对已解压的文本二次解压。
  if (hasGzipMagic) {
    try {
      // 直接将字符串转换为Uint8Array
      const bytes = new Uint8Array(content.length)
      for (let i = 0; i < content.length; i++) {
        bytes[i] = content.charCodeAt(i) & 0xFF
      }

      return pako.inflate(bytes, { to: 'string' })
    } catch (error) {
      console.error('❌ Gzip解压缩失败:', error)
      const errorMessage = error instanceof Error ? error.message : String(error)
return i18n.global.t('request.raw.gzipFailBlock', {
        msg: errorMessage,
        len: content.length,
        type: contentType,
        encoding: contentEncoding,
        bytes: Array.from(content.substring(0, 16)).map((c, i) =>
          i18n.global.t('request.raw.gzipByteLine', {
            i,
            hex: c.charCodeAt(0).toString(16).padStart(2, '0'),
            dec: c.charCodeAt(0)
          })).join('\n'),
        preview: content.substring(0, 200) + (content.length > 200 ? '...' : '')
      })
    }
  }
  
  // 对于JavaScript/ASPX等文本文件，如果包含乱码字符，强制尝试解压缩
  if (isTextFile && looksLikeBinaryContent(content)) {
    console.log('🗗️ 文本文件包含二进制字符，强制尝试gzip解压缩...')
    
    // 检查是否像gzip数据
    const bytes = new Uint8Array(content.length)
    for (let i = 0; i < content.length; i++) {
      bytes[i] = content.charCodeAt(i) & 0xFF
    }
    
    // 如果前两个字节是gzip魔数
    if (bytes[0] === 0x1F && bytes[1] === 0x8B) {
      try {
        const decompressed = pako.inflate(bytes, { to: 'string' })
        console.log('✅ 强制gzip解压缩成功! 解压后长度:', decompressed.length)
        return decompressed
      } catch (error) {
        console.warn('⚠️ 强制gzip解压缩失败:', error)
      }
    }
    
    // 如果不是gzip，返回友好的错误信息
return i18n.global.t('request.raw.jsAbnormalBlock', {
      type: contentType,
      encoding: contentEncoding || i18n.global.t('request.raw.unspecified'),
      len: content.length,
      bytes: Array.from(content.substring(0, 16)).map((c, i) =>
        i18n.global.t('request.raw.jsByteCell', {
          i: i.toString().padStart(2, '0'),
          hex: c.charCodeAt(0).toString(16).padStart(2, '0')
        })).join(' ')
    })
  }
  
  console.log('✅ 内容无需解压缩，直接返回')
  return content
}
