import { computed } from 'vue'
import { isRenderableMediaType, tryDecompressContent } from '../../../../utils/httpRawFormatter'
import { escapeHtml } from './renderUtils'
import {
  BODY_SYNTAX_MAX_BYTES,
  detectBodyLanguage,
  tokenizeBody,
  tokensToHtml
} from '../editor/httpSyntax'

export interface HttpRenderProps {
  content: string
  rawBody?: string
  contentType?: string
  headers?: Record<string, string>
  isRequest?: boolean
}

export interface RenderInfo {
  contentType: string
  size: number
}

// 响应体解码处理函数 - 集成 gzip 解压缩
function processResponseBodyDecoding(body: string, contentType?: string): string {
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
  if (body.includes('♦') || body.includes('►') || /[^\x20-\x7E\r\n\t]/.test(body.substring(0, 100))) {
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

/**
 * HttpRenderView 的数据层：解析内容类型、提取响应体、解压、XSS 清理、
 * 媒体 data URL、源码统计与高亮。视图模式和工具栏动作保留在组件内。
 */
export function useHttpRenderData(props: HttpRenderProps) {
  const renderInfo = computed<RenderInfo | null>(() => {
    // 优先使用传入的 props
    if (props.contentType && props.rawBody) {
      return {
        contentType: props.contentType,
        size: new TextEncoder().encode(props.rawBody).length
      }
    }

    // 回退到从 content 中解析
    if (!props.content) return null

    // 尝试从 HTTP 响应中提取 Content-Type
    const lines = props.content.split('\n')
    let contentType = 'text/html'
    let bodyStartIndex = -1

    // 查找响应头中的 Content-Type
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].toLowerCase()
      if (line.startsWith('content-type:')) {
        contentType = line.split(':')[1].trim()
      }
      if (line.trim() === '') {
        bodyStartIndex = i + 1
        break
      }
    }

    // 计算响应体大小
    const body = bodyStartIndex >= 0 ? lines.slice(bodyStartIndex).join('\n') : props.content
    const size = new TextEncoder().encode(body).length

    return {
      contentType,
      size
    }
  })

  const isRenderableContent = computed(() => {
    // 对于请求报文，由于不包含 HTML/图片等可渲染内容，不应该使用 iframe 预览
    if (props.isRequest) {
      return false
    }

    if (!renderInfo.value) {
      // 如果没有 renderInfo 但有 content，对于响应消息才尝试渲染
      if (props.content && !props.isRequest) {
        return true
      }
      return false
    }

    const contentType = renderInfo.value.contentType.toLowerCase()
    const { isRenderable } = isRenderableMediaType(contentType)

    // 检查是否是可以渲染的内容类型（包括新的媒体类型）
    return isRenderable ||
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      contentType.includes('text/xml') ||
      contentType.includes('application/xml') ||
      contentType.includes('text/css') ||
      contentType.includes('application/javascript') ||
      contentType.includes('text/javascript') ||
      contentType.includes('text/plain') ||
      contentType.includes('application/json')
  })

  const isImageContent = computed(() => {
    if (!renderInfo.value) return false
    const contentType = renderInfo.value.contentType.toLowerCase()
    const { isRenderable, mediaType } = isRenderableMediaType(contentType)
    console.log('媒体类型检测:', { contentType, isRenderable, mediaType })
    return isRenderable && mediaType === 'image'
  })

  const isVideoContent = computed(() => {
    if (!renderInfo.value) return false
    const contentType = renderInfo.value.contentType.toLowerCase()
    const { isRenderable, mediaType } = isRenderableMediaType(contentType)
    return isRenderable && mediaType === 'video'
  })

  const isAudioContent = computed(() => {
    if (!renderInfo.value) return false
    const contentType = renderInfo.value.contentType.toLowerCase()
    const { isRenderable, mediaType } = isRenderableMediaType(contentType)
    return isRenderable && mediaType === 'audio'
  })

  const isPdfContent = computed(() => {
    if (!renderInfo.value) return false
    const contentType = renderInfo.value.contentType.toLowerCase()
    const { isRenderable, mediaType } = isRenderableMediaType(contentType)
    return isRenderable && mediaType === 'pdf'
  })

  const isHtmlContent = computed(() => {
    if (!renderInfo.value) return false
    const contentType = renderInfo.value.contentType.toLowerCase()
    return contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      contentType.includes('text/xml') ||
      contentType.includes('application/xml')
  })

  const responseBody = computed(() => {
    // 优先使用传入的原始响应体
    if (props.rawBody) {
      return processResponseBodyDecoding(props.rawBody, props.contentType)
    }

    // 回退到从 content 中解析
    if (!props.content) {
      return ''
    }

    const lines = props.content.split('\n')
    let bodyStartIndex = -1

    // 查找空行，标识响应体开始
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === '') {
        bodyStartIndex = i + 1
        break
      }
    }

    // 如果找到了 body 开始位置
    if (bodyStartIndex >= 0 && bodyStartIndex < lines.length) {
      const bodyLines = lines.slice(bodyStartIndex)

      // 对于图片等二进制数据，如果 body 部分只有一行且看起来像 base64，直接返回
      if (bodyLines.length === 1 && /^[A-Za-z0-9+/]*={0,2}$/.test(bodyLines[0].trim())) {
        return bodyLines[0]
      }
      const rawBody = bodyLines.join('\n')
      return processResponseBodyDecoding(rawBody, props.contentType)
    }

    // 如果没有找到 body 分隔符，对于请求消息可能整个内容就是可渲染的
    return processResponseBodyDecoding(props.content, props.contentType)
  })

  const sanitizedContent = computed(() => {
    if (!isRenderableContent.value) {
      return ''
    }

    let content = responseBody.value

    if (!content) {
      return ''
    }

    // 检查是否是纯文本内容（如 HTTP 报文）
    const contentType = renderInfo.value?.contentType?.toLowerCase() || ''
    const isPlainText = !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/xml') &&
      !contentType.includes('application/xml')

    if (isPlainText) {
      // 对于纯文本内容（如 HTTP 请求报文），包装在 <pre> 标签中保持格式
      const escapedContent = content
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')

      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style src="./HttpRenderView.styles.css"></style>
</head>
<body>
  <pre class="http-message">${escapedContent}</pre>
</body>
</html>`
    }

    // 对于 HTML 内容，进行基本的 XSS 防护
    content = content.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    content = content.replace(/javascript:/gi, '')
    content = content.replace(/on\w+\s*=/gi, '')

    return content
  })

  const lineCount = computed(() => responseBody.value.split('\n').length)
  const charCount = computed(() => responseBody.value.length)

  const highlightedSource = computed(() => {
    // 语法高亮：按 Content-Type 路由到共享 tokenizer（.dd-tok-* 全局类着色），
    // 无法识别类型或超大小阈值时回退纯文本转义。
    const content = responseBody.value
    const language = detectBodyLanguage(renderInfo.value?.contentType ?? null)
    if (!language || content.length > BODY_SYNTAX_MAX_BYTES) {
      return escapeHtml(content)
    }
    return tokensToHtml(content, tokenizeBody(content, language, 0))
  })

  const mediaDataUrl = computed(() => {
    if (!isImageContent.value && !isVideoContent.value && !isAudioContent.value && !isPdfContent.value) return ''

    const contentType = renderInfo.value?.contentType || 'image/png'
    const body = responseBody.value

    // 添加详细的调试信息
    console.log('HttpRenderView - 图片数据处理:', {
      contentType,
      bodyType: typeof body,
      bodyLength: body?.length,
      isBase64: /^[A-Za-z0-9+/]*={0,2}$/.test(String(body).trim()),
      preview: String(body).substring(0, 100),
      bodyPreviewBytes: body ? Array.from(body.substring(0, 20)).map(c => c.charCodeAt(0)) : [],
      dataSource: props.rawBody ? 'rawBody prop' : 'parsed from content',
      hasRawBody: Boolean(props.rawBody),
      hasContentType: Boolean(props.contentType)
    })

    // 如果已经是完整的 data URL
    if (body.startsWith('data:')) {
      return body
    }

    // 对于图片数据，responseBody 应该已经是 base64 编码的数据（由于新的智能解码函数）
    try {
      // 检查是否是有效的 base64 数据
      if (/^[A-Za-z0-9+/]*={0,2}$/.test(body.trim())) {
        return `data:${contentType};base64,${body}`
      }

      // 如果不是 base64，数据可能已经损坏，不要尝试重新编码
      console.warn('图片数据不是有效的base64格式，可能已经损坏')
      return ''
    } catch (error) {
      console.warn('图片数据解析失败:', error)
      return ''
    }
  })

  return {
    renderInfo,
    isRenderableContent,
    isImageContent,
    isVideoContent,
    isAudioContent,
    isPdfContent,
    isHtmlContent,
    responseBody,
    sanitizedContent,
    lineCount,
    charCount,
    highlightedSource,
    mediaDataUrl
  }
}
