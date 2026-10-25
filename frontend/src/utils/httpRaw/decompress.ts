import * as pako from 'pako'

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

/**
 * 尝试解压缩内容
 * @param content 原始内容
 * @param contentType 内容类型
 * @param contentEncoding 内容编码
 * @returns 解压缩后的内容
 */
export function tryDecompressContent(content: string, contentType: string = '', contentEncoding: string = ''): string {
  if (!content) return content
  
  console.log('🗗️ 尝试解压缩内容:', {
    contentLength: content.length,
    contentType,
    contentEncoding,
    firstBytes: Array.from(content.substring(0, 10)).map(c => '0x' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ')
  })
  
  // 检测是否为需要解压缩的文本文件
  const isJavaScript = contentType.toLowerCase().includes('javascript') || contentType.toLowerCase().includes('application/javascript')
  const isASPX = contentType.toLowerCase().includes('aspx') || contentType.toLowerCase().includes('text/html')
  const isTextFile = contentType.toLowerCase().includes('text/') || isJavaScript || isASPX
  
  // 检测gzip魔数 (0x1f, 0x8b)
  const hasGzipMagic = content.length >= 2 && 
    content.charCodeAt(0) === 0x1F && 
    content.charCodeAt(1) === 0x8B
  
  // 如果有gzip编码头或检测到gzip魔数
  if (contentEncoding.toLowerCase().includes('gzip') || hasGzipMagic) {
    console.log('🗗️ 检测到gzip压缩数据，开始解压缩...')
    try {
      // 直接将字符串转换为Uint8Array
      const bytes = new Uint8Array(content.length)
      for (let i = 0; i < content.length; i++) {
        bytes[i] = content.charCodeAt(i) & 0xFF
      }
      
      console.log('🔍 Gzip数据检查:', {
        length: bytes.length,
        magic: `0x${bytes[0].toString(16)}${bytes[1].toString(16)}`,
        method: bytes[2],
        isValidGzip: bytes[0] === 0x1F && bytes[1] === 0x8B && bytes[2] === 0x08
      })
      
      const decompressed = pako.inflate(bytes, { to: 'string' })
      console.log('✅ Gzip解压缩成功! 原始长度:', content.length, '解压后长度:', decompressed.length)
      return decompressed
    } catch (error) {
      console.error('❌ Gzip解压缩失败:', error)
      const errorMessage = error instanceof Error ? error.message : String(error)
      return `[Gzip解压缩失败]

错误信息: ${errorMessage}
原始长度: ${content.length} 字节
Content-Type: ${contentType}
Content-Encoding: ${contentEncoding}

原始数据头部分析:
${Array.from(content.substring(0, 16)).map((c, i) => 
  `字节${i}: 0x${c.charCodeAt(0).toString(16).padStart(2, '0')} (${c.charCodeAt(0)})`).join('\n')}

这可能是由于：
1. 数据传输过程中被损坏
2. 不是标准的gzip格式
3. 编码转换问题

原始内容预览:
${content.substring(0, 200)}${content.length > 200 ? '...' : ''}`
    }
  }
  
  // 对于JavaScript/ASPX等文本文件，如果包含乱码字符，强制尝试解压缩
  if (isTextFile && /[^\x20-\x7E\r\n\t]/.test(content.substring(0, 200))) {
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
    return `[JavaScript/ASPX文件显示异常]

文件信息:
- 类型: ${contentType}
- 编码: ${contentEncoding || '未指定'}
- 大小: ${content.length} 字符
- 问题: 包含二进制字符，可能被压缩或编码

建议解决方案:
1. 检查服务器是否正确设置了Content-Encoding
2. 确认文件是否被gzip压缩但缺少正确的响应头
3. 尝试使用其他工具解压缩

字节分析(前16字节):
${Array.from(content.substring(0, 16)).map((c, i) => 
  `${i.toString().padStart(2, '0')}: 0x${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(' ')}

如果这是压缩文件，请确保服务器设置了正确的Content-Encoding头。`
  }
  
  console.log('✅ 内容无需解压缩，直接返回')
  return content
}
