// 极简 Markdown 解析：只覆盖仓库免责声明用到的语法（标题/引用/列表/分隔线/
// 加粗/链接）。输出结构化数据供模板渲染，不使用 v-html，未知标记按字面输出。

export interface LegalInline {
  type: 'text' | 'bold' | 'link'
  text: string
  href?: string
}

export interface LegalRenderBlock {
  type: 'h1' | 'h2' | 'h3' | 'p' | 'quote' | 'list' | 'hr'
  text?: string
  inlines?: LegalInline[]
  lines?: LegalInline[][]
  items?: LegalInline[][]
}

const INLINE_RE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
const CJK_RE = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/

export function parseInlines(text: string): LegalInline[] {
  const result: LegalInline[] = []
  let last = 0
  for (const match of text.matchAll(INLINE_RE)) {
    const index = match.index ?? 0
    if (index > last) result.push({ type: 'text', text: text.slice(last, index) })
    if (match[1] !== undefined) result.push({ type: 'bold', text: match[1] })
    else result.push({ type: 'link', text: match[2], href: match[3] })
    last = index + match[0].length
  }
  if (last < text.length) result.push({ type: 'text', text: text.slice(last) })
  return result
}

/** 换行续写的段落：中文两侧直接拼接，西文之间补一个空格。 */
function joinWrapped(prev: string, next: string): string {
  const cjk = CJK_RE.test(prev.slice(-1)) || CJK_RE.test(next.charAt(0))
  return cjk ? prev + next : `${prev} ${next}`
}

export function parseMarkdownLite(source: string): LegalRenderBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: LegalRenderBlock[] = []
  let paragraph: string[] = []
  let quote: string[] = []
  let list: string[] = []

  const flushParagraph = (): void => {
    if (!paragraph.length) return
    blocks.push({ type: 'p', inlines: parseInlines(paragraph.reduce(joinWrapped)) })
    paragraph = []
  }
  const flushQuote = (): void => {
    if (!quote.length) return
    blocks.push({ type: 'quote', lines: quote.map(parseInlines) })
    quote = []
  }
  const flushList = (): void => {
    if (!list.length) return
    blocks.push({ type: 'list', items: list.map(parseInlines) })
    list = []
  }
  const flushAll = (): void => {
    flushParagraph()
    flushQuote()
    flushList()
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()
    if (line.trim() === '') {
      flushAll()
      continue
    }
    if (/^-{3,}\s*$/.test(line)) {
      flushAll()
      blocks.push({ type: 'hr' })
      continue
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    if (heading) {
      flushAll()
      const level = (['h1', 'h2', 'h3'] as const)[heading[1].length - 1]
      blocks.push({ type: level, text: heading[2] })
      continue
    }
    const quoteMatch = /^>\s?(.*)$/.exec(line)
    if (quoteMatch) {
      flushParagraph()
      flushList()
      if (quoteMatch[1] !== '') quote.push(quoteMatch[1])
      continue
    }
    if (line.startsWith('- ')) {
      flushParagraph()
      flushQuote()
      list.push(line.slice(2))
      continue
    }
    flushQuote()
    flushList()
    paragraph.push(line)
  }
  flushAll()
  return blocks
}
