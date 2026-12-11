// @vitest-environment happy-dom
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { useHttpMessageEditor } from './useHttpMessageEditor'
import { applySyntaxHighlight } from '@/stores/syntaxHighlight'

interface Harness {
  content: Ref<string>
  updates: string[]
  view: () => EditorView
}

function mountEditor(initial: string): { harness: Harness; unmount: () => void } {
  const harness: Harness = {
    content: ref(initial),
    updates: [],
    view: () => {
      const found = EditorView.findFromDOM(document.querySelector('.cm-content') as HTMLElement)
      if (!found) throw new Error('editor not mounted')
      return found
    }
  }
  const host = ref<HTMLElement | null>(null)
  const Comp = defineComponent({
    setup() {
      useHttpMessageEditor({
        host,
        content: () => harness.content.value,
        editable: () => true,
        showLineNumbers: () => false,
        softWrap: () => true,
        showEol: () => false,
        searchQuery: () => '',
        searchOptions: () => undefined,
        copyLineLabel: () => 'copy',
        onSearchResults: () => {},
        onUpdateText: text => harness.updates.push(text)
      })
      return () => h('div', { ref: host })
    }
  })
  const wrapper = mount(Comp, { attachTo: document.body })
  return { harness, unmount: () => wrapper.unmount() }
}

function typeText(view: EditorView, text: string) {
  view.dispatch({ changes: { from: view.state.doc.length, insert: text } })
}

describe('useHttpMessageEditor 外部内容同步', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('防抖提交后复位本地编辑标记，聚焦时外部更新仍可同步进编辑器', async () => {
    const { harness, unmount } = mountEditor('alpha')
    const view = harness.view()
    view.focus()
    typeText(view, '-typed')

    vi.advanceTimersByTime(300)
    expect(harness.updates).toEqual(['alpha-typed'])

    // 模拟会话替换：父级内容被外部改写，编辑器仍持有焦点
    harness.content.value = 'replaced-by-session'
    await nextTick()
    expect(view.state.doc.toString()).toBe('replaced-by-session')
    unmount()
  })

  it('防抖窗口内（未到 300ms）外部更新被守卫拦截，不打断输入', async () => {
    const { harness, unmount } = mountEditor('alpha')
    const view = harness.view()
    view.focus()
    typeText(view, '-x')

    harness.content.value = 'external'
    await nextTick()
    expect(view.state.doc.toString()).toBe('alpha-x')
    unmount()
  })

  it('编辑器内右键先提交待定编辑并解除标记，后续外部更新可同步', async () => {
    const { harness, unmount } = mountEditor('alpha')
    const view = harness.view()
    view.focus()
    typeText(view, '-ctx')

    view.contentDOM.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    expect(harness.updates).toEqual(['alpha-ctx'])

    harness.content.value = 'replaced-after-menu'
    await nextTick()
    expect(view.state.doc.toString()).toBe('replaced-after-menu')
    unmount()
  })

  it('失焦提交行为保持：blur 时冲刷待定编辑', () => {
    const { harness, unmount } = mountEditor('alpha')
    const view = harness.view()
    view.focus()
    typeText(view, '-blur')
    view.contentDOM.dispatchEvent(new FocusEvent('blur'))
    expect(harness.updates).toEqual(['alpha-blur'])
    unmount()
  })
})

describe('useHttpMessageEditor 语法高亮开关', () => {
  const JSON_MESSAGE = 'POST /a HTTP/1.1\nContent-Type: application/json\n\n{"a":1}'

  function tokenSpanCount(view: EditorView): number {
    return view.contentDOM.querySelectorAll('span[class^="dd-tok-"]').length
  }

  beforeEach(() => {
    applySyntaxHighlight(true)
  })

  afterEach(() => {
    applySyntaxHighlight(true)
    document.body.innerHTML = ''
  })

  it('开关开启时挂载即高亮，关闭后 reconfigure 清空，重开恢复', async () => {
    const { harness, unmount } = mountEditor(JSON_MESSAGE)
    const view = harness.view()
    expect(tokenSpanCount(view)).toBeGreaterThan(0)

    applySyntaxHighlight(false)
    await nextTick()
    expect(tokenSpanCount(view)).toBe(0)

    applySyntaxHighlight(true)
    await nextTick()
    expect(tokenSpanCount(view)).toBeGreaterThan(0)
    unmount()
  })
})
