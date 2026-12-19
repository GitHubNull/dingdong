import { HELP_DOCS_EN_CONCEPTS } from './helpDocsEnConcepts'
import { HELP_DOCS_EN_NODES } from './helpDocsEnNodes'
import { HELP_DOCS_EN_NODES_FUNCTION } from './helpDocsEnNodesFunction'
import {
  HELP_DOCS_EN_NODES_NETWORK,
  HELP_DOCS_EN_NODES_PARSE,
  HELP_DOCS_EN_NODES_SEQUENCE,
  HELP_DOCS_EN_NODES_STORAGE
} from './helpDocsEnNodesNew'
import { HELP_DOCS_ZH_CONCEPTS } from './helpDocsZhConcepts'
import { HELP_DOCS_ZH_NODES } from './helpDocsZhNodes'
import { HELP_DOCS_ZH_NODES_FUNCTION } from './helpDocsZhNodesFunction'
import {
  HELP_DOCS_ZH_NODES_NETWORK,
  HELP_DOCS_ZH_NODES_PARSE,
  HELP_DOCS_ZH_NODES_SEQUENCE,
  HELP_DOCS_ZH_NODES_STORAGE
} from './helpDocsZhNodesNew'

export type HelpCategory = 'node' | 'concept' | 'shortcut'

export interface HelpDoc {
  id: string
  category: HelpCategory
  title: string
  summary: string
  body: string
}

export const HELP_CATEGORIES: HelpCategory[] = ['node', 'concept', 'shortcut']

export const HELP_DOCS_ZH: HelpDoc[] = [
  ...HELP_DOCS_ZH_NODES,
  ...HELP_DOCS_ZH_NODES_FUNCTION,
  ...HELP_DOCS_ZH_NODES_NETWORK,
  ...HELP_DOCS_ZH_NODES_SEQUENCE,
  ...HELP_DOCS_ZH_NODES_PARSE,
  ...HELP_DOCS_ZH_NODES_STORAGE,
  ...HELP_DOCS_ZH_CONCEPTS
]
export const HELP_DOCS_EN: HelpDoc[] = [
  ...HELP_DOCS_EN_NODES,
  ...HELP_DOCS_EN_NODES_FUNCTION,
  ...HELP_DOCS_EN_NODES_NETWORK,
  ...HELP_DOCS_EN_NODES_SEQUENCE,
  ...HELP_DOCS_EN_NODES_PARSE,
  ...HELP_DOCS_EN_NODES_STORAGE,
  ...HELP_DOCS_EN_CONCEPTS
]

export function helpDocsFor(locale: string): HelpDoc[] {
  return locale.toLowerCase().startsWith('en') ? HELP_DOCS_EN : HELP_DOCS_ZH
}

export interface HelpBlock {
  type: 'heading' | 'text' | 'list' | 'code'
  text?: string
  items?: string[]
}

/** 轻量 Markdown 块解析：## 标题、- 列表、``` 代码块与段落。 */
export function parseHelpBody(body: string): HelpBlock[] {
  const blocks: HelpBlock[] = []
  const lines = body.split('\n')
  let paragraph: string[] = []
  let list: string[] = []
  let code: string[] | null = null

  const flushParagraph = (): void => {
    if (paragraph.length) {
      blocks.push({ type: 'text', text: paragraph.join(' ') })
      paragraph = []
    }
  }
  const flushList = (): void => {
    if (list.length) {
      blocks.push({ type: 'list', items: list })
      list = []
    }
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    if (line.trim().startsWith('```')) {
      if (code === null) {
        flushParagraph()
        flushList()
        code = []
      } else {
        blocks.push({ type: 'code', text: code.join('\n') })
        code = null
      }
      continue
    }
    if (code !== null) {
      code.push(line)
      continue
    }
    if (line.startsWith('## ')) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'heading', text: line.slice(3).trim() })
    } else if (line.startsWith('- ')) {
      flushParagraph()
      list.push(line.slice(2).trim())
    } else if (line.trim() === '') {
      flushParagraph()
      flushList()
    } else {
      flushList()
      paragraph.push(line.trim())
    }
  }
  flushParagraph()
  flushList()
  if (code !== null) blocks.push({ type: 'code', text: code.join('\n') })
  return blocks
}
