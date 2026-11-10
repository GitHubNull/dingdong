// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/i18n'
import ShortcutRecorder from './ShortcutRecorder.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  recordingActive: { value: false },
}))

vi.mock('@/stores/shortcuts', () => ({
  shortcutsStore: {
    recordingActive: mocks.recordingActive,
  },
}))

const capturedListeners: EventListener[] = []
const originalAdd = document.addEventListener.bind(document)
const originalRemove = document.removeEventListener.bind(document)

beforeEach(() => {
  capturedListeners.length = 0
  mocks.recordingActive.value = false
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    if (type === 'keydown' && options === true && typeof listener === 'function') {
      capturedListeners.push(listener as EventListener)
    }
    return originalAdd(type, listener, options)
  }) as typeof document.addEventListener
  document.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
    if (type === 'keydown' && typeof listener === 'function') {
      const index = capturedListeners.indexOf(listener as EventListener)
      if (index > -1) capturedListeners.splice(index, 1)
    }
    return originalRemove(type, listener, options)
  }) as typeof document.removeEventListener
})

/** 直接调用组件注册的捕获监听器（绕过 happy-dom 事件字段限制）。 */
function fireKeydown(init: {
  code: string
  key?: string
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  metaKey?: boolean
}): void {
  const event = {
    code: init.code,
    key: init.key ?? init.code,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    shiftKey: init.shiftKey ?? false,
    metaKey: init.metaKey ?? false,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  }
  for (const listener of [...capturedListeners]) {
    listener(event as unknown as Event)
  }
}

function mountRecorder(combo = '') {
  return mount(ShortcutRecorder, {
    global: { plugins: [i18n] },
    props: { combo },
  })
}

describe('ShortcutRecorder', () => {
  it('shows unbound placeholder and enters recording on click', async () => {
    const wrapper = mountRecorder('')
    expect(wrapper.text()).toContain('未绑定')
    await wrapper.find('button').trigger('click')
    expect(wrapper.text()).toContain('按下组合键')
    expect(mocks.recordingActive.value).toBe(true)
    expect(capturedListeners).toHaveLength(1)
  })

  it('records a valid combo and leaves recording state', async () => {
    const wrapper = mountRecorder('')
    await wrapper.find('button').trigger('click')
    fireKeydown({ code: 'KeyT', altKey: true })
    expect(wrapper.emitted('record')).toEqual([['Alt+T']])
    expect(mocks.recordingActive.value).toBe(false)
    expect(capturedListeners).toHaveLength(0)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('按下组合键')
  })

  it('cancels on Escape without emitting', async () => {
    const wrapper = mountRecorder('')
    await wrapper.find('button').trigger('click')
    fireKeydown({ code: 'Escape', key: 'Escape' })
    expect(wrapper.emitted('record')).toBeUndefined()
    expect(mocks.recordingActive.value).toBe(false)
    expect(capturedListeners).toHaveLength(0)
  })

  it('keeps listening on invalid combos and clears on bare Backspace', async () => {
    const wrapper = mountRecorder('Alt+T')
    await wrapper.find('button').trigger('click')
    fireKeydown({ code: 'Minus' })
    expect(wrapper.emitted('record')).toBeUndefined()
    expect(mocks.recordingActive.value).toBe(true)
    fireKeydown({ code: 'Backspace' })
    expect(wrapper.emitted('record')).toEqual([['']])
    expect(mocks.recordingActive.value).toBe(false)
  })

  it('clears via the × button with a bound combo', async () => {
    const wrapper = mountRecorder('Ctrl+1')
    const clearButton = wrapper.findAll('button')[1]
    await clearButton.trigger('click')
    expect(wrapper.emitted('record')).toEqual([['']])
  })

  it('shows the current combo text', () => {
    const wrapper = mountRecorder('Ctrl+Shift+I')
    expect(wrapper.text()).toContain('Ctrl+Shift+I')
  })
})
