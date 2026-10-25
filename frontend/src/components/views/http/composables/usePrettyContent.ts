import { computed } from 'vue'
import { tryDecompressContent } from '../../../../utils/httpRawFormatter'

/**
 * HttpPrettyView 的报文美化：拆出 headers/body、按 Content-Encoding 解压、
 * 尝试格式化 JSON 或 XML。
 */
export function usePrettyContent(getRawContent: () => string) {
  const formattedContent = computed(() => {
    const rawContent = getRawContent()
    if (!rawContent) return ''

    // 分离 Headers 和 Body
    const parts = rawContent.split('\r\n\r\n')
    if (parts.length < 2) return rawContent

    const headersPart = parts[0]
    let bodyPart = parts.slice(1).join('\r\n\r\n')

    if (!bodyPart) return headersPart

    // 提取 Content-Type 和 Content-Encoding 信息
    const headers = headersPart.toLowerCase()
    const contentTypeMatch = headers.match(/content-type:\s*([^\r\n]+)/)
    const contentEncodingMatch = headers.match(/content-encoding:\s*([^\r\n]+)/)

    const contentType = contentTypeMatch ? contentTypeMatch[1].trim() : ''
    const contentEncoding = contentEncodingMatch ? contentEncodingMatch[1].trim() : ''

    // 尝试 gzip 解压缩
    try {
      const decompressedBody = tryDecompressContent(bodyPart, contentType, contentEncoding)
      if (decompressedBody !== bodyPart) {
        console.log('✅ HttpPrettyView: gzip解压缩成功')
        bodyPart = decompressedBody
      }
    } catch (error) {
      console.warn('⚠️ HttpPrettyView: gzip解压缩失败:', error)
    }

    // 格式化 Body 部分
    let formattedBody = bodyPart
    try {
      // 尝试格式化 JSON
      const parsed = JSON.parse(bodyPart)
      formattedBody = JSON.stringify(parsed, null, 2)
    } catch {
      // 检查是否是 XML 并尝试简单格式化
      if (bodyPart.trim().startsWith('<')) {
        // 简单的 XML 格式化（添加换行）
        formattedBody = bodyPart.replace(/></g, '>\r\n<')
      }
      // 其他情况保持原样
    }

    return `${headersPart}\r\n\r\n${formattedBody}`
  })

  const formattedLines = computed(() => formattedContent.value.split('\n'))

  return { formattedContent, formattedLines }
}
