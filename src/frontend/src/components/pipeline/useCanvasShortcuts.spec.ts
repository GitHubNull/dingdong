// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'

import { useCanvasShortcuts, type CanvasShortcutHandlers } from './useCanvasShortcuts'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

function makeHandlers(overrides: Partial<CanvasShortcutHandlers> = {}) {
  return {
    deleteSelection: vi.fn(),
    copySelection: vi.fn(),
    cutSelection: vi.fn(),
    pasteClipboard: vi.fn(),
    duplicateSelection: vi.fn(),
    selectAll: vi.fn(),
    clearSelection: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    resetZoom: vi.fn(),
    fitView: vi.fn(),
    ...overrides
  }
}

function mountShortcuts(handlers: CanvasShortcutHandlers) {
  const Host = defineComponent({
    setup() {
      useCanvasShortcuts(handlers)
      return () => h('div', { class: 'host' })
    }
  })
  return mount(Host, { attachTo: document.body })
}

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = window) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

describe('useCanvasShortcuts', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('Ctrl+0 与裸 0 均重设缩放，Ctrl/Cmd 加减号缩放', () => {
    const handlers = makeHandlers()
    const wrapper = mountShortcuts(handlers)
    const ctrlZero = press('0', { ctrlKey: true })
    expect(ctrlZero.defaultPrevented).toBe(true)
    expect(handlers.resetZoom).toHaveBeenCalledTimes(1)
    press('0')
    expect(handlers.resetZoom).toHaveBeenCalledTimes(2)
    press('=', { ctrlKey: true })
    expect(handlers.zoomIn).toHaveBeenCalledTimes(1)
    press('+', { metaKey: true, shiftKey: true })
    expect(handlers.zoomIn).toHaveBeenCalledTimes(2)
    press('-', { ctrlKey: true })
    expect(handlers.zoomOut).toHaveBeenCalledTimes(1)
    press('+')
    expect(handlers.zoomIn).toHaveBeenCalledTimes(3)
    press('-')
    expect(handlers.zoomOut).toHaveBeenCalledTimes(2)
    expect(handlers.fitView).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('编辑、撤销、删除与 Esc', () => {
    const handlers = makeHandlers()
    const wrapper = mountShortcuts(handlers)
    press('Delete')
    expect(handlers.deleteSelection).toHaveBeenCalledTimes(1)
    press('Escape')
    expect(handlers.clearSelection).toHaveBeenCalledTimes(1)
    press('z', { ctrlKey: true })
    expect(handlers.undo).toHaveBeenCalledTimes(1)
    press('z', { ctrlKey: true, shiftKey: true })
    expect(handlers.redo).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('输入框聚焦时忽略快捷键', () => {
    const handlers = makeHandlers()
    const wrapper = mountShortcuts(handlers)
    const input = document.createElement('input')
    document.body.appendChild(input)
    press('0', { ctrlKey: true }, input)
    press('Delete', {}, input)
    expect(handlers.resetZoom).not.toHaveBeenCalled()
    expect(handlers.deleteSelection).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('模态框打开时全部忽略', () => {
    const handlers = makeHandlers()
    const wrapper = mountShortcuts(handlers)
    const overlay = document.createElement('div')
    overlay.className = 'g-modal-overlay'
    document.body.appendChild(overlay)
    press('z', { ctrlKey: true })
    press('Escape')
    expect(handlers.undo).not.toHaveBeenCalled()
    expect(handlers.clearSelection).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('菜单打开（isBlocked）时只响应 Esc', () => {
    const handlers = makeHandlers({ isBlocked: () => true })
    const wrapper = mountShortcuts(handlers)
    press('z', { ctrlKey: true })
    press('Escape')
    expect(handlers.undo).not.toHaveBeenCalled()
    expect(handlers.clearSelection).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
