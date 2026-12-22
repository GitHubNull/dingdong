import { looksLikeBinaryContent, tryDecompressContent } from '../../../../utils/httpRawFormatter'

// 响应体解码处理函数 - 集成 gzip 解压缩
export function processResponseBodyDecoding(body: string, contentType?: string): string {
  if (!body || typeof body !== 'string') return body

  console.log('🔧 开始处理响应体解码:', {
    bodyLength: body.length,
    contentType,
    firstChars: body.substring(0, 50)
  })

  const type = contentType?.toLowerCase() || ''

  // 使用增强的 gzip 解压缩功能
  try {
    const decodedBody = tryDecompressContent(body, type, '')
    if (decodedBody !== body) {
      console.log('✅ 内容解压缩成功')
      return decodedBody
    }
  } catch (error) {
    console.warn('⚠️ 内容解压缩失败:', error)
  }

  // 如果内容还是看起来像乱码，尝试其他解码方式
  if (looksLikeBinaryContent(body, 200)) {
    console.log('🔍 检测到乱码字符，尝试其他解码方式')

    try {
      // 尝试 Base64 解码
      if (/^[A-Za-z0-9+/]*={0,2}$/.test(body.trim())) {
        const decoded = atob(body)
        console.log('✅ Base64解码成功')
        return decoded
      }

      // 尝试 URL 解码
      const decoded = decodeURIComponent(body)
      console.log('✅ URL解码成功')
      return decoded
    } catch (e) {
      console.warn('⚠️ 其他解码方式失败:', e)

      // 如果是 JavaScript 或 CSS 文件，提供友好提示
      if (type.includes('javascript') || type.includes('css')) {
        return `/* 内容可能被gzip压缩，无法直接显示 */\n/* 原始内容长度: ${body.length} 字符 */\n/* Content-Type: ${contentType} */\n\n/* 如需查看原始内容，请使用二进制编辑器或专用工具 */\n\n${body.substring(0, 200)}...`
      }
    }
  }

  return body
}
