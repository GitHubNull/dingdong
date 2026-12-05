// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { useModalResize, type ModalResizeLimits } from './useModalResize'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

function pointer(type: string, x: number, y: number): PointerEvent {
  return new window.PointerEvent(type, { button: 0, clientX: x, clientY: y, bubbles: true })
}

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

function setupHarness(rect: Rect, limits?: Partial<ModalResizeLimits>) {
  let state!: ReturnType<typeof useModalResize>
  const Harness = defineComponent({
    setup() {
      const el = ref<HTMLElement | null>(null)
      state = useModalResize(el, limits)
      return () => h('div', { ref: el, class: 'box', onPointerdown: state.onResizeStart })
    }
  })
  const wrapper = mount(Harness, { attachTo: document.body })
  const box = wrapper.get('.box').element as HTMLElement
  box.getBoundingClientRect = () =>
    ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }) as DOMRect
  return { wrapper, box, state: () => state }
}

describe('useModalResize', () => {
  it('resizes from the press baseline by pointer delta', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 600, height: 400 })
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    expect(state().isResizing.value).toBe(true)

    window.dispatchEvent(pointer('pointermove', 560, 330))
    expect(state().resizeWidth.value).toBe(660)
    expect(state().resizeHeight.value).toBe(430)
    window.dispatchEvent(pointer('pointerup', 560, 330))
    expect(state().isResizing.value).toBe(false)
  })

  it('does not accumulate delta on repeated moves', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 600, height: 400 })
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    window.dispatchEvent(pointer('pointermove', 510, 310))
    window.dispatchEvent(pointer('pointermove', 520, 320))
    window.dispatchEvent(pointer('pointermove', 530, 330))
    expect(state().resizeWidth.value).toBe(630)
    expect(state().resizeHeight.value).toBe(430)
    window.dispatchEvent(pointer('pointerup', 530, 330))
  })

  it('clamps to the minimum size', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 600, height: 400 })
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    window.dispatchEvent(pointer('pointermove', -5000, -5000))
    expect(state().resizeWidth.value).toBe(480)
    expect(state().resizeHeight.value).toBe(320)
    window.dispatchEvent(pointer('pointerup', 0, 0))
  })

  it('clamps to 95vw / 90vh of the viewport', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 600, height: 400 })
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    window.dispatchEvent(pointer('pointermove', 99999, 99999))
    expect(state().resizeWidth.value).toBe(Math.round(window.innerWidth * 0.95))
    expect(state().resizeHeight.value).toBe(Math.round(window.innerHeight * 0.9))
    window.dispatchEvent(pointer('pointerup', 0, 0))
  })

  it('honours custom limits', () => {
    const { box, state } = setupHarness(
      { left: 200, top: 100, width: 600, height: 400 },
      { minWidth: 200, minHeight: 150 }
    )
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    window.dispatchEvent(pointer('pointermove', -5000, -5000))
    expect(state().resizeWidth.value).toBe(200)
    expect(state().resizeHeight.value).toBe(150)
    window.dispatchEvent(pointer('pointerup', 0, 0))
  })

  it('resetResize clears manual size and stops listening', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 600, height: 400 })
    box.dispatchEvent(pointer('pointerdown', 500, 300))
    window.dispatchEvent(pointer('pointermove', 560, 330))
    expect(state().resizeWidth.value).toBe(660)

    state().resetResize()
    expect(state().resizeWidth.value).toBeNull()
    expect(state().resizeHeight.value).toBeNull()
    expect(state().isResizing.value).toBe(false)

    window.dispatchEvent(pointer('pointermove', 800, 600))
    expect(state().resizeWidth.value).toBeNull()
  })

  it('ignores non-left-button presses', () => {
    const { box, state } = setupHarness({ left: 200, top: 100, width: 400, height: 300 })
    const event = new window.PointerEvent('pointerdown', {
      button: 2,
      clientX: 500,
      clientY: 300,
      bubbles: true
    })
    box.dispatchEvent(event)
    window.dispatchEvent(pointer('pointermove', 560, 330))
    expect(state().resizeWidth.value).toBeNull()
    expect(state().isResizing.value).toBe(false)
  })
})
