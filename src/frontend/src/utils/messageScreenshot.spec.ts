// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  buildHexShotNode,
  buildTextShotNode,
  FULL_SHOT_MAX_LINES,
  FullShotTooLargeError,
  scrollOffsetStyle
} from './messageScreenshot'

describe('scrollOffsetStyle', () => {
  it('offsets frozen content by the current scroll position', () => {
    expect(scrollOffsetStyle(120, 4)).toBe('position:relative;top:-120px;left:-4px;')
  })

  it('keeps zero offsets at the origin', () => {
    expect(scrollOffsetStyle(0, 0)).toBe('position:relative;top:0px;left:0px;')
  })
})

describe('buildTextShotNode', () => {
  const base = { kind: 'text' as const, text: 'GET / HTTP/1.1\nHost: a\n\nbody', width: 600 }

  it('rebuilds every logical line including empty ones', () => {
    const { node, lines } = buildTextShotNode(base)
    expect(lines).toBe(4)
    expect(node.children).toHaveLength(4)
    expect(node.textContent).toContain('body')
  })

  it('renders gutter cells when line numbers are enabled', () => {
    const { node } = buildTextShotNode({ ...base, showLineNumbers: true })
    expect(node.firstElementChild?.children[0]?.textContent).toBe('1')
    const noGutter = buildTextShotNode({ ...base, showLineNumbers: false })
    expect(noGutter.node.firstElementChild?.children).toHaveLength(1)
  })

  it('marks every terminated line with an EOL glyph except the last', () => {
    const { node } = buildTextShotNode({ ...base, showEol: true })
    expect(node.textContent?.match(/¶/g)).toHaveLength(3)
    const hidden = buildTextShotNode({ ...base, showEol: false })
    expect(hidden.node.textContent).not.toContain('¶')
  })

  it('uses pre-wrap for soft wrap and pre + max-content otherwise', () => {
    const wrap = buildTextShotNode({ ...base, softWrap: true })
    expect(wrap.node.style.width).toBe('600px')
    const noWrap = buildTextShotNode({ ...base, softWrap: false })
    expect(noWrap.node.style.width).toBe('max-content')
    expect(noWrap.node.style.minWidth).toBe('600px')
  })

  it('rejects documents beyond the line limit', () => {
    const text = Array.from({ length: FULL_SHOT_MAX_LINES + 1 }, () => 'x').join('\n')
    expect(() => buildTextShotNode({ ...base, text })).toThrow(FullShotTooLargeError)
  })

  it('JSON 报文生成 dd-tok 高亮 span 且强制浅色调色板变量', () => {
    const text = 'POST /a HTTP/1.1\nContent-Type: application/json\n\n{"k":"v","n":1}'
    const { node } = buildTextShotNode({ ...base, text })
    const classes = Array.from(node.querySelectorAll('span[class^="dd-tok-"]')).map(el => el.className)
    expect(classes).toContain('dd-tok-property')
    expect(classes).toContain('dd-tok-string')
    expect(classes).toContain('dd-tok-number')
    // shot root 内联覆盖 token 变量，暗色主题下截图仍为白底浅色调色板
    expect(node.style.getPropertyValue('--dd-tok-keyword')).toBeTruthy()
    expect(node.style.getPropertyValue('--dd-tok-string')).toBeTruthy()
  })

  it('跨行 token 按行裁剪渲染', () => {
    // JS 多行注释 token 跨两行，截图按行裁剪后每个 span 都不含换行
    const text = 'HTTP/1.1 200 OK\nContent-Type: application/javascript\n\n/* first\nsecond */\nvar x = 1'
    const { node } = buildTextShotNode({ ...base, text })
    const spans = node.querySelectorAll('span[class^="dd-tok-"]')
    expect(spans.length).toBeGreaterThan(0)
    spans.forEach(span => {
      expect(span.textContent).not.toContain('\n')
    })
    // 两行都分到 comment 高亮片段
    expect(node.querySelectorAll('.dd-tok-comment').length).toBe(2)
  })

  it('无 token 的纯文本仍按原样逐行输出', () => {
    const { node } = buildTextShotNode({ ...base, text: 'plain\ntext' })
    expect(node.querySelectorAll('span[class^="dd-tok-"]')).toHaveLength(0)
    expect(node.textContent).toBe('1plain2text')
  })
})

describe('buildHexShotNode', () => {
  function makeHexView(rows: number): HTMLElement {
    const root = document.createElement('div')
    root.className = 'http-hex-view'
    const scroll = document.createElement('div')
    scroll.className = 'hex-scroll'
    for (let i = 0; i < rows; i++) {
      const row = document.createElement('div')
      row.className = 'hex-row hex-data-row'
      scroll.appendChild(row)
    }
    const minimap = document.createElement('div')
    minimap.className = 'hex-minimap'
    root.append(scroll, minimap)
    return root
  }

  it('drops the minimap and unlocks the scroll container', () => {
    const { node, lines } = buildHexShotNode(makeHexView(3))
    expect(lines).toBe(3)
    expect(node.querySelector('.hex-minimap')).toBeNull()
    expect(node.querySelectorAll('.hex-data-row')).toHaveLength(3)
    const scroll = node.querySelector<HTMLElement>('.hex-scroll')
    expect(scroll?.style.overflow).toBe('visible')
    expect(node.style.height).toBe('auto')
  })

  it('rejects dumps beyond the line limit', () => {
    expect(() => buildHexShotNode(makeHexView(FULL_SHOT_MAX_LINES + 1))).toThrow(FullShotTooLargeError)
  })
})
