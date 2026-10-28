import { computed } from 'vue'
import { tryDecompressContent } from '../../../../utils/httpRawFormatter'

interface SplitContent {
  headersPart: string
  bodyPart: string
}

/**
 * 拆分报文头与报文体，并按 Content-Encoding 尝试解压报文体。
 * 无法拆分（没有空行分隔）时返回 null。
 */
export function splitAndDecompress(rawContent: string): SplitContent | null {
  if (!rawContent) return null

  const parts = rawContent.split('\r\n\r\n')
  if (parts.length < 2) return null

  const headersPart = parts[0]
  let bodyPart = parts.slice(1).join('\r\n\r\n')
  if (!bodyPart) return { headersPart, bodyPart: '' }

  const headers = headersPart.toLowerCase()
  const contentTypeMatch = headers.match(/content-type:\s*([^\r\n]+)/)
  const contentEncodingMatch = headers.match(/content-encoding:\s*([^\r\n]+)/)
  const contentType = contentTypeMatch ? contentTypeMatch[1].trim() : ''
  const contentEncoding = contentEncodingMatch ? contentEncodingMatch[1].trim() : ''

  try {
    const decompressed = tryDecompressContent(bodyPart, contentType, contentEncoding)
    if (decompressed !== bodyPart) {
      bodyPart = decompressed
    }
  } catch (error) {
    console.warn('⚠️ 报文体解压失败:', error)
  }

  return { headersPart, bodyPart }
}

const PRETTY_SIZE_LIMIT = 5 * 1024 * 1024

/** 判断报文内容是否能被“美化”（JSON 或 XML） */
export function canPretty(rawContent: string): boolean {
  const split = splitAndDecompress(rawContent)
  if (!split || !split.bodyPart) return false
  if (split.bodyPart.length > PRETTY_SIZE_LIMIT) return false

  try {
    JSON.parse(split.bodyPart)
    return true
  } catch {
    return split.bodyPart.trim().startsWith('<')
  }
}

/**
 * HttpPrettyView 的报文美化：拆出 headers/body、按 Content-Encoding 解压、
 * 尝试格式化 JSON 或 XML。
 */
export function usePrettyContent(getRawContent: () => string) {
  const formattedContent = computed(() => {
    const rawContent = getRawContent()
    if (!rawContent) return ''

    const split = splitAndDecompress(rawContent)
    if (!split) return rawContent
    if (!split.bodyPart) return split.headersPart

    // 格式化 Body 部分
    let formattedBody = split.bodyPart
    try {
      // 尝试格式化 JSON
      formattedBody = JSON.stringify(JSON.parse(split.bodyPart), null, 2)
    } catch {
      // 检查是否是 XML 并尝试简单格式化
      if (split.bodyPart.trim().startsWith('<')) {
        formattedBody = split.bodyPart.replace(/></g, '>\r\n<')
      }
      // 其他情况保持原样
    }

    return `${split.headersPart}\r\n\r\n${formattedBody}`
  })

  const formattedLines = computed(() => formattedContent.value.split('\n'))

  return { formattedContent, formattedLines }
}
