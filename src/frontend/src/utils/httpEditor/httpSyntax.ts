/**
 * HTTP 报文语法高亮 tokenizer（纯函数层，不依赖 CodeMirror 运行时）。
 *
 * 产出统一的 {from, to, className} token 序列，className 为固定 .dd-tok-* 类；
 * 颜色全部由全局 CSS 变量提供（styles/theme.css 浅色、theme-dark.css 暗色），
 * 因此 CodeMirror 装饰、Render 视图 v-html、完整长图截图三处渲染共用同一结果，
 * 主题切换零重算。
 *
 * 注意：输入文本须与渲染目标坐标系一致（编辑器 doc 已把 \r\n 归一化为 \n）。
 */

import { highlightTree, tagHighlighter, tags } from '@lezer/highlight'
import type { LRLanguage } from '@codemirror/language'
import { jsonLanguage } from '@codemirror/lang-json'
import { xmlLanguage } from '@codemirror/lang-xml'
import { htmlLanguage } from '@codemirror/lang-html'
import { cssLanguage } from '@codemirror/lang-css'
import { javascriptLanguage } from '@codemirror/lang-javascript'

/** 本地转义（不依赖 DOM，保持本模块纯函数可在 Node 环境测试）。 */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export interface SyntaxToken {
  from: number
  to: number
  className: string
}

export type BodyLanguage = 'json' | 'xml' | 'html' | 'css' | 'javascript'

/** 固定 token 类名；颜色映射在 styles/theme.css / theme-dark.css。 */
export const SYNTAX_TOKENS = {
  keyword: 'dd-tok-keyword',
  string: 'dd-tok-string',
  number: 'dd-tok-number',
  comment: 'dd-tok-comment',
  function: 'dd-tok-function',
  type: 'dd-tok-type',
  operator: 'dd-tok-operator',
  punctuation: 'dd-tok-punctuation',
  variable: 'dd-tok-variable',
  property: 'dd-tok-property',
  meta: 'dd-tok-meta',
  invalid: 'dd-tok-invalid'
} as const

/** 亮色（默认）调色板的 RGB 三元组；截图离屏节点内联覆盖同一组值防暗色串色。 */
export const TOKEN_VARS_LIGHT: Record<string, string> = {
  '--dd-tok-keyword': '29 78 216',
  '--dd-tok-string': '21 128 61',
  '--dd-tok-number': '180 83 9',
  '--dd-tok-comment': '100 116 139',
  '--dd-tok-function': '79 70 229',
  '--dd-tok-type': '4 120 87',
  '--dd-tok-operator': '71 85 105',
  '--dd-tok-punctuation': '100 116 139',
  '--dd-tok-variable': '31 41 55',
  '--dd-tok-property': '14 116 144',
  '--dd-tok-meta': '107 33 168',
  '--dd-tok-invalid': '220 38 38'
}

/** body 超过 512KB 跳过 body 高亮；全文超过 2MB 整体跳过。 */
export const BODY_SYNTAX_MAX_BYTES = 512 * 1024
export const FULL_SYNTAX_MAX_BYTES = 2 * 1024 * 1024

const BODY_LANGUAGES: Record<BodyLanguage, LRLanguage> = {
  json: jsonLanguage,
  xml: xmlLanguage,
  html: htmlLanguage,
  css: cssLanguage,
  javascript: javascriptLanguage
}

/** lezer tags → .dd-tok-* 类名映射（tagHighlighter 处理特化/继承优先级）。 */
const ddHighlighter = tagHighlighter([
  {
    tag: [
      tags.keyword,
      tags.controlKeyword,
      tags.moduleKeyword,
      tags.operatorKeyword,
      tags.tagName
    ],
    class: SYNTAX_TOKENS.keyword
  },
  { tag: [tags.string, tags.special(tags.string), tags.attributeValue], class: SYNTAX_TOKENS.string },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], class: SYNTAX_TOKENS.number },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment],
    class: SYNTAX_TOKENS.comment
  },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    class: SYNTAX_TOKENS.function
  },
  {
    tag: [tags.typeName, tags.className, tags.namespace],
    class: SYNTAX_TOKENS.type
  },
  {
    tag: [tags.operator, tags.arithmeticOperator, tags.logicOperator, tags.compareOperator],
    class: SYNTAX_TOKENS.operator
  },
  { tag: [tags.punctuation, tags.separator], class: SYNTAX_TOKENS.punctuation },
  { tag: [tags.variableName], class: SYNTAX_TOKENS.variable },
  { tag: [tags.propertyName, tags.attributeName], class: SYNTAX_TOKENS.property },
  {
    tag: [tags.meta, tags.annotation, tags.processingInstruction],
    class: SYNTAX_TOKENS.meta
  },
  { tag: tags.invalid, class: SYNTAX_TOKENS.invalid }
])

export interface MessageLayout {
  /** 首行是否像 HTTP 请求行/状态行。 */
  isHttp: boolean
  /** headers 区结束偏移（空行分隔符起点）；无分隔符为 null。 */
  headersEnd: number | null
  /** body 起始偏移；无分隔符为 null。 */
  bodyStart: number | null
  contentType: string | null
}

const HTTP_FIRST_LINE = /^(HTTP\/\d|[A-Z]+ \S+ HTTP\/\d)/
const BLANK_SEPARATOR = /\r?\n[ \t]*\r?\n/
const CONTENT_TYPE_RE = /^content-type\s*:\s*([^\r\n]+)/im

/**
 * 拆分报文 headers/body 并提取 Content-Type。
 * 兼容 \r\n 与 \n 行尾；找不到空行分隔时 headersEnd/bodyStart 为 null。
 */
export function parseMessageLayout(text: string): MessageLayout {
  const firstLineEnd = text.indexOf('\n')
  const firstLine = (firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text).replace(/\r$/, '')
  const isHttp = HTTP_FIRST_LINE.test(firstLine)

  const separator = BLANK_SEPARATOR.exec(text)
  let headersEnd: number | null = null
  let bodyStart: number | null = null
  if (separator) {
    headersEnd = separator.index
    bodyStart = separator.index + separator[0].length
  }

  const headersRegion = headersEnd === null ? text : text.slice(0, headersEnd)
  const contentTypeMatch = CONTENT_TYPE_RE.exec(headersRegion)

  return { isHttp, headersEnd, bodyStart, contentType: contentTypeMatch?.[1]?.trim() ?? null }
}

/** Content-Type → body 语言；form-urlencoded/二进制/未知类型返回 null。 */
export function detectBodyLanguage(contentType: string | null | undefined): BodyLanguage | null {
  if (!contentType) return null
  const base = contentType.split(';', 1)[0].trim().toLowerCase()
  if (!base) return null
  if (base === 'application/json' || base === 'text/json' || base.endsWith('+json')) return 'json'
  if (base === 'text/html' || base === 'application/xhtml+xml') return 'html'
  if (base === 'text/xml' || base === 'application/xml' || base.endsWith('+xml')) return 'xml'
  if (base === 'text/css') return 'css'
  if (base.includes('javascript') || base.includes('ecmascript')) return 'javascript'
  return null
}

/**
 * 无 HTTP 结构时的内容嗅探（WS 帧详情、body-only 文本）：
 * JSON.parse 成功 → json；以 < 开头 → html/xml；否则不高亮。
 */
export function sniffBodyLanguage(text: string): BodyLanguage | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > BODY_SYNTAX_MAX_BYTES) return null
  // JSON 首字符只可能是 { [ " 数字 - t(true) f(false) n(null)，先粗筛再 parse 验证
  if (/^[{["\d\-tfn]/.test(trimmed)) {
    try {
      JSON.parse(trimmed)
      return 'json'
    } catch {
      // 不是合法 JSON，继续嗅探
    }
  }
  if (trimmed.startsWith('<')) {
    return /^\s*<!doctype\s+html|^\s*<html[\s>]/i.test(trimmed) ? 'html' : 'xml'
  }
  return null
}

/**
 * HTTP headers 区 tokenizer：首行（请求行/状态行）→ meta，
 * 头名 → property，头值 → string；无冒号的行不高亮。
 */
export function tokenizeHeaders(text: string, headersEnd: number): SyntaxToken[] {
  const tokens: SyntaxToken[] = []
  let lineStart = 0
  let firstLine = true
  while (lineStart < headersEnd) {
    let lineEnd = text.indexOf('\n', lineStart)
    if (lineEnd < 0 || lineEnd > headersEnd) lineEnd = headersEnd
    // 剔除行尾 \r（编辑器 doc 已归一化，截图/Render 路径可能仍带 \r\n）
    const contentEnd = text[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd
    if (firstLine) {
      if (contentEnd > lineStart) {
        tokens.push({ from: lineStart, to: contentEnd, className: SYNTAX_TOKENS.meta })
      }
      firstLine = false
    } else {
      const colon = text.indexOf(':', lineStart)
      if (colon > lineStart && colon < contentEnd) {
        tokens.push({ from: lineStart, to: colon, className: SYNTAX_TOKENS.property })
        const valueStart = colon + 1 + /^[ \t]*/.exec(text.slice(colon + 1, contentEnd))![0].length
        if (valueStart < contentEnd) {
          tokens.push({ from: valueStart, to: contentEnd, className: SYNTAX_TOKENS.string })
        }
      }
    }
    lineStart = lineEnd + 1
  }
  return tokens
}

/** 用对应语言的 lezer parser 独立解析 body 文本并采集 token（偏移 offset 回原文档）。 */
export function tokenizeBody(bodyText: string, language: BodyLanguage, offset = 0): SyntaxToken[] {
  if (!bodyText) return []
  const tokens: SyntaxToken[] = []
  try {
    const tree = BODY_LANGUAGES[language].parser.parse(bodyText)
    highlightTree(tree, ddHighlighter, (from, to, classes) => {
      if (from < to) tokens.push({ from: from + offset, to: to + offset, className: classes })
    })
  } catch (error) {
    console.warn('⚠️ 报文语法高亮解析失败:', error)
  }
  return tokens
}

/**
 * 整报文 token 化：HTTP 报文走 headers tokenizer + Content-Type 路由的 body 高亮；
 * 非 HTTP 文本（WS 帧等）整文嗅探降级。结果按 from 升序且区间互不重叠。
 */
export function tokenizeMessage(text: string): SyntaxToken[] {
  if (!text || text.length > FULL_SYNTAX_MAX_BYTES) return []
  const layout = parseMessageLayout(text)

  if (layout.isHttp) {
    const tokens: SyntaxToken[] = []
    if (layout.bodyStart !== null && layout.headersEnd !== null) {
      tokens.push(...tokenizeHeaders(text, layout.headersEnd))
      const bodyLength = text.length - layout.bodyStart
      const language = detectBodyLanguage(layout.contentType)
      if (language && bodyLength > 0 && bodyLength <= BODY_SYNTAX_MAX_BYTES) {
        tokens.push(...tokenizeBody(text.slice(layout.bodyStart), language, layout.bodyStart))
      }
    } else {
      tokens.push(...tokenizeHeaders(text, text.length))
    }
    return tokens
  }

  if (text.length <= BODY_SYNTAX_MAX_BYTES) {
    const language = sniffBodyLanguage(text)
    if (language) return tokenizeBody(text, language, 0)
  }
  return []
}

/** 把 token 区间裁剪到 [from, to) 并重定坐标基为 0（截图按行渲染用）。 */
export function clipTokensToRange(
  tokens: readonly SyntaxToken[],
  from: number,
  to: number
): SyntaxToken[] {
  const clipped: SyntaxToken[] = []
  for (const token of tokens) {
    if (token.to <= from || token.from >= to) continue
    clipped.push({
      from: Math.max(token.from, from) - from,
      to: Math.min(token.to, to) - from,
      className: token.className
    })
  }
  return clipped
}

/** text + token（坐标基于 text、升序不重叠）→ 带 <span class> 的 HTML 字符串。 */
export function tokensToHtml(text: string, tokens: readonly SyntaxToken[]): string {
  let html = ''
  let pos = 0
  for (const token of tokens) {
    if (token.from > pos) html += escapeHtml(text.slice(pos, token.from))
    if (token.to > token.from) {
      html += `<span class="${token.className}">${escapeHtml(text.slice(token.from, token.to))}</span>`
    }
    pos = Math.max(pos, token.to)
  }
  html += escapeHtml(text.slice(pos))
  return html
}
