// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { httpSyntaxHighlight, programmaticDocSync } from './syntaxHighlight'
import { SYNTAX_TOKENS } from './httpSyntax'

const JSON_MESSAGE = [
  'POST /api HTTP/1.1',
  'Host: example.com',
  'Content-Type: application/json',
  '',
  '{"a":1,"b":"x"}'
].join('\n')

function mountEditor(doc: string, extensions = httpSyntaxHighlight()): EditorView {
  const parent = document.createElement('div')
  document.body.appendChild(parent)
  return new EditorView({ doc, parent, extensions })
}

function highlightedClasses(view: EditorView): string[] {
  const classes = new Set<string>()
  view.contentDOM.querySelectorAll('span[class^="dd-tok-"]').forEach(span => {
    classes.add(span.className)
  })
  return Array.from(classes)
}

describe('httpSyntaxHighlight CodeMirror 扩展', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('挂载后立即产出 dd-tok 高亮 span（headers + JSON body）', () => {
    const view = mountEditor(JSON_MESSAGE)
    const classes = highlightedClasses(view)
    expect(classes).toContain(SYNTAX_TOKENS.meta)
    expect(classes).toContain(SYNTAX_TOKENS.property)
    expect(classes).toContain(SYNTAX_TOKENS.string)
    expect(classes).toContain(SYNTAX_TOKENS.number)
    view.destroy()
  })

  it('编辑后防抖 150ms 重算装饰', () => {
    const view = mountEditor(JSON_MESSAGE)
    // JSON body 的 number token 是新旧装饰的差异标记
    expect(highlightedClasses(view)).toContain(SYNTAX_TOKENS.number)

    // 新文档更长：旧装饰区间全部落在文档内，便于断言「防抖窗口内仍是旧装饰」
    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: 'HTTP/1.1 200 OK\nContent-Type: text/plain; charset=utf-8\n\nplain body without any json tokens here'
      }
    })
    // 149ms 内仍是旧装饰
    vi.advanceTimersByTime(149)
    expect(highlightedClasses(view)).toContain(SYNTAX_TOKENS.number)
    // 150ms 后重算：text/plain body 不再产出 number
    vi.advanceTimersByTime(1)
    const classes = highlightedClasses(view)
    expect(classes).not.toContain(SYNTAX_TOKENS.number)
    expect(classes).toContain(SYNTAX_TOKENS.meta)
    view.destroy()
  })

  it('带程序化同步注解的整篇替换在同一次更新内立即重算装饰', () => {
    const view = mountEditor(JSON_MESSAGE)
    expect(highlightedClasses(view)).toContain(SYNTAX_TOKENS.number)

    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: 'HTTP/1.1 200 OK\nContent-Type: text/plain; charset=utf-8\n\nplain body without any json tokens here'
      },
      annotations: programmaticDocSync.of(true)
    })
    // 不推进定时器：带注解的整篇同步应立即产出新装饰
    const classes = highlightedClasses(view)
    expect(classes).not.toContain(SYNTAX_TOKENS.number)
    expect(classes).toContain(SYNTAX_TOKENS.meta)
    view.destroy()
  })

  it('销毁后清理防抖计时器，不再 dispatch', () => {
    const view = mountEditor(JSON_MESSAGE)
    view.dispatch({ changes: { from: 0, insert: '\n' } })
    view.destroy()
    // 不抛错即通过：计时器已清理，advance 不会触达已销毁的编辑器
    vi.advanceTimersByTime(300)
  })
})
