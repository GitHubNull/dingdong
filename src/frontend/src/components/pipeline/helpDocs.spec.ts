import { describe, expect, it } from 'vitest'

import { HELP_CATEGORIES, helpDocsFor, parseHelpBody } from '@/components/pipeline/helpDocs'
import { NODE_KINDS } from '@/services/api/pipelineTypes'

describe('pipeline helpDocs', () => {
  it('parseHelpBody 解析标题、列表、代码与正文段落', () => {
    const blocks = parseHelpBody(
      ['## 小节', '- 条目一', '- 条目二', '```', 'a = 1', '```', '正文段落'].join('\n')
    )
    expect(blocks[0]).toEqual({ type: 'heading', text: '小节' })
    expect(blocks[1]).toEqual({ type: 'list', items: ['条目一', '条目二'] })
    expect(blocks[2]).toEqual({ type: 'code', text: 'a = 1' })
    expect(blocks[3]).toEqual({ type: 'text', text: '正文段落' })
  })

  it('中英文文档均覆盖全部节点与核心概念条目', () => {
    for (const locale of ['zh-CN', 'en-US']) {
      const docs = helpDocsFor(locale)
      const ids = docs.map((doc) => doc.id)
      for (const kind of NODE_KINDS) {
        expect(ids).toContain(`node-${kind}`)
      }
      expect(ids).toContain('concept-shortcuts')
      expect(ids).toContain('concept-hooks')
      expect(docs.every((doc) => doc.title && doc.summary && doc.body)).toBe(true)
      expect(docs.every((doc) => HELP_CATEGORIES.includes(doc.category))).toBe(true)
    }
  })

  it('英文 locale 返回英文文档，未知 locale 回退中文', () => {
    const en = helpDocsFor('en-US')
    const zh = helpDocsFor('zh-CN')
    const enInject = en.find((doc) => doc.id === 'node-inject')
    const zhInject = zh.find((doc) => doc.id === 'node-inject')
    expect(enInject?.title).not.toBe(zhInject?.title)
    expect(helpDocsFor('fr-FR')).toBe(zh)
  })
})
