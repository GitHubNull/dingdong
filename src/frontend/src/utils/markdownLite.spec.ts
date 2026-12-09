import { describe, expect, it } from 'vitest'

import { parseInlines, parseMarkdownLite } from './markdownLite'

describe('parseInlines', () => {
  it('splits text, bold and links', () => {
    const inlines = parseInlines('前 **加粗** [链接](https://example.com/a) 后')
    expect(inlines).toEqual([
      { type: 'text', text: '前 ' },
      { type: 'bold', text: '加粗' },
      { type: 'text', text: ' ' },
      { type: 'link', text: '链接', href: 'https://example.com/a' },
      { type: 'text', text: ' 后' }
    ])
  })

  it('keeps unpaired markers and angle brackets as literals', () => {
    const inlines = parseInlines('未闭合 ** 与 <script>alert(1)</script>')
    expect(inlines).toEqual([
      { type: 'text', text: '未闭合 ** 与 <script>alert(1)</script>' }
    ])
  })

  it('returns a single text segment for plain input', () => {
    expect(parseInlines('普通文本')).toEqual([{ type: 'text', text: '普通文本' }])
  })
})

describe('parseMarkdownLite', () => {
  it('parses headings, paragraphs and rules', () => {
    const blocks = parseMarkdownLite('# 标题\n\n正文\n\n## 小节\n\n---')
    expect(blocks).toEqual([
      { type: 'h1', text: '标题' },
      { type: 'p', inlines: [{ type: 'text', text: '正文' }] },
      { type: 'h2', text: '小节' },
      { type: 'hr' }
    ])
  })

  it('merges consecutive quote lines and skips bare > separators', () => {
    const blocks = parseMarkdownLite('> 第一行\n>\n> 第二行')
    expect(blocks).toEqual([
      {
        type: 'quote',
        lines: [
          [{ type: 'text', text: '第一行' }],
          [{ type: 'text', text: '第二行' }]
        ]
      }
    ])
  })

  it('merges consecutive list items', () => {
    const blocks = parseMarkdownLite('- 甲\n- 乙 **加粗**')
    expect(blocks).toEqual([
      {
        type: 'list',
        items: [
          [{ type: 'text', text: '甲' }],
          [
            { type: 'text', text: '乙 ' },
            { type: 'bold', text: '加粗' }
          ]
        ]
      }
    ])
  })

  it('joins wrapped CJK lines without spaces and latin lines with a space', () => {
    expect(parseMarkdownLite('中文一\n中文二')[0].inlines).toEqual([
      { type: 'text', text: '中文一中文二' }
    ])
    expect(parseMarkdownLite('hello\nworld')[0].inlines).toEqual([
      { type: 'text', text: 'hello world' }
    ])
  })

  it('treats unknown markers as literal text', () => {
    const blocks = parseMarkdownLite('| a | b |\n*斜体*')
    expect(blocks).toHaveLength(1)
    expect(blocks[0].inlines).toEqual([
      { type: 'text', text: '| a | b | *斜体*' }
    ])
  })

  it('handles CRLF input and empty source', () => {
    expect(parseMarkdownLite('## 标题\r\n\r\n正文')[0]).toEqual({
      type: 'h2',
      text: '标题'
    })
    expect(parseMarkdownLite('')).toEqual([])
  })
})
