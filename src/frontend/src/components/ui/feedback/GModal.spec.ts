// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import GModal from './GModal.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

function mockModalRect(wrapper: ReturnType<typeof mount>, rect: Rect): void {
  const modal = wrapper.get('.g-modal').element as HTMLElement
  modal.getBoundingClientRect = () =>
    ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }) as DOMRect
}

function pointer(
  type: string,
  init: { clientX: number; clientY: number; button?: number }
): Event {
  return new MouseEvent(type, { bubbles: true, cancelable: true, ...init })
}

function mountDraggable() {
  return mount(GModal, {
    attachTo: document.body,
    props: {
      modelValue: true,
      title: '配置扫描',
      draggable: true,
      width: '400px',
      height: '300px'
    },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

describe('GModal draggable', () => {
  it('moves the modal by baseline + delta in one shot', async () => {
    const wrapper = mountDraggable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const header = wrapper.get('.g-modal__header').element as HTMLElement

    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 350, clientY: 230 }))
    await wrapper.vm.$nextTick()

    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(50px, 30px)'
    )
  })

  it('does not accumulate delta on repeated moves', async () => {
    const wrapper = mountDraggable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const header = wrapper.get('.g-modal__header').element as HTMLElement

    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 310, clientY: 210 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 320, clientY: 220 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 330, clientY: 230 }))
    await wrapper.vm.$nextTick()

    // 基线 + 30，而不是每次叠加
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(30px, 30px)'
    )
  })

  it('clamps the drag so the header stays reachable', async () => {
    const wrapper = mountDraggable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const header = wrapper.get('.g-modal__header').element as HTMLElement

    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    // 向右拖 2000px：maxX = innerWidth(1024) - 200 - 80 = 744
    header.dispatchEvent(pointer('pointermove', { clientX: 2300, clientY: 200 }))
    // 向上拖出屏幕：minY = -(100 + 300 - 80) = -320
    header.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: -2000 }))
    await wrapper.vm.$nextTick()

    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(0px, -320px)'
    )
  })

  it('ignores drags started on the close button', async () => {
    const wrapper = mountDraggable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const close = wrapper.get('.g-modal__close').element as HTMLElement

    close.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, button: 0 }))
    await wrapper.vm.$nextTick()

    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe('')
  })

  it('resets position after close and reopen', async () => {
    const wrapper = mountDraggable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const header = wrapper.get('.g-modal__header').element as HTMLElement

    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 350, clientY: 230 }))
    header.dispatchEvent(pointer('pointerup', { clientX: 350, clientY: 230 }))
    await wrapper.vm.$nextTick()
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(50px, 30px)'
    )

    await wrapper.setProps({ modelValue: false })
    await wrapper.vm.$nextTick()
    await wrapper.setProps({ modelValue: true })
    await wrapper.vm.$nextTick()

    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe('')
  })
})

describe('GModal non-draggable regression', () => {
  it('does not move when draggable is not set', async () => {
    const wrapper = mount(GModal, {
      attachTo: document.body,
      props: { modelValue: true, title: '普通弹窗' },
      global: { stubs: { teleport: true, transition: true } }
    })
    const header = wrapper.get('.g-modal__header')

    expect(header.classes()).not.toContain('g-modal__header--draggable')

    header.element.dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 100, button: 0 }))
    header.element.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 300 }))
    await wrapper.vm.$nextTick()

    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe('')
  })
})
