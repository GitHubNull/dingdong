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

describe('GModal zIndex', () => {
  it('stacks an explicit-zIndex nested modal above a default parent modal', () => {
    const parent = mount(GModal, {
      attachTo: document.body,
      props: { modelValue: true, title: 'HTTP 报文详情' },
      global: { stubs: { teleport: true, transition: true } }
    })
    const child = mount(GModal, {
      attachTo: document.body,
      props: { modelValue: true, title: '使用流水线处理', zIndex: 10000 },
      global: { stubs: { teleport: true, transition: true } }
    })

    const parentOverlay = parent.get('.g-modal-overlay').element as HTMLElement
    const childOverlay = child.get('.g-modal-overlay').element as HTMLElement
    expect(parentOverlay.style.zIndex).toBe('')
    expect(childOverlay.style.zIndex).toBe('10000')
  })
})

function mountResizableMaximizable() {
  return mount(GModal, {
    attachTo: document.body,
    props: {
      modelValue: true,
      title: '使用教程',
      draggable: true,
      resizable: true,
      maximizable: true,
      size: 'medium' as const
    },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

describe('GModal resizable', () => {
  it('grows from the current rect via the corner handle', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 100, top: 50, width: 600, height: 400 })
    const handle = wrapper.get('.g-modal__resize-handle').element as HTMLElement

    handle.dispatchEvent(pointer('pointerdown', { clientX: 700, clientY: 450, button: 0 }))
    window.dispatchEvent(pointer('pointermove', { clientX: 740, clientY: 480 }))
    await wrapper.vm.$nextTick()

    const modal = wrapper.get('.g-modal').element as HTMLElement
    expect(modal.style.width).toBe('640px')
    expect(modal.style.height).toBe('430px')
    window.dispatchEvent(pointer('pointerup', { clientX: 740, clientY: 480 }))
  })

  it('drops the size class and keeps the max-width guard after manual resize', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 100, top: 50, width: 600, height: 400 })
    const handle = wrapper.get('.g-modal__resize-handle').element as HTMLElement

    handle.dispatchEvent(pointer('pointerdown', { clientX: 700, clientY: 450, button: 0 }))
    window.dispatchEvent(pointer('pointermove', { clientX: 900, clientY: 480 }))
    window.dispatchEvent(pointer('pointerup', { clientX: 900, clientY: 480 }))
    await wrapper.vm.$nextTick()

    const modal = wrapper.get('.g-modal').element as HTMLElement
    // size 类的 max-w-md 会钳住放大，必须随手动 resize 丢弃
    expect(modal.className).not.toContain('w-[32rem]')
    expect(modal.style.maxWidth).toBe('95vw')
    expect(modal.style.width).toBe('800px')
  })

  it('clamps to the minimum size', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 100, top: 50, width: 600, height: 400 })
    const handle = wrapper.get('.g-modal__resize-handle').element as HTMLElement

    handle.dispatchEvent(pointer('pointerdown', { clientX: 700, clientY: 450, button: 0 }))
    window.dispatchEvent(pointer('pointermove', { clientX: -5000, clientY: -5000 }))
    window.dispatchEvent(pointer('pointerup', { clientX: 0, clientY: 0 }))
    await wrapper.vm.$nextTick()

    const modal = wrapper.get('.g-modal').element as HTMLElement
    expect(modal.style.width).toBe('480px')
    expect(modal.style.height).toBe('320px')
  })

  it('renders no handle when resizable is not set', () => {
    const wrapper = mountDraggable()
    expect(wrapper.find('.g-modal__resize-handle').exists()).toBe(false)
  })

  it('resets manual size after close and reopen', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 100, top: 50, width: 600, height: 400 })
    const handle = wrapper.get('.g-modal__resize-handle').element as HTMLElement

    handle.dispatchEvent(pointer('pointerdown', { clientX: 700, clientY: 450, button: 0 }))
    window.dispatchEvent(pointer('pointermove', { clientX: 740, clientY: 480 }))
    window.dispatchEvent(pointer('pointerup', { clientX: 740, clientY: 480 }))
    await wrapper.vm.$nextTick()
    expect((wrapper.get('.g-modal').element as HTMLElement).style.width).toBe('640px')

    await wrapper.setProps({ modelValue: false })
    await wrapper.vm.$nextTick()
    await wrapper.setProps({ modelValue: true })
    await wrapper.vm.$nextTick()

    const modal = wrapper.get('.g-modal').element as HTMLElement
    expect(modal.style.width).toBe('')
    expect(modal.className).toContain('w-[32rem]')
  })
})

describe('GModal maximizable', () => {
  it('toggles fullscreen geometry and back', async () => {
    const wrapper = mountResizableMaximizable()

    await wrapper.get('.g-modal__maximize').trigger('click')
    expect(wrapper.get('.g-modal').classes()).toContain('g-modal--fullscreen')
    expect(wrapper.get('.g-modal-overlay').classes()).toContain('g-modal-overlay--fullscreen')

    await wrapper.get('.g-modal__maximize').trigger('click')
    expect(wrapper.get('.g-modal').classes()).not.toContain('g-modal--fullscreen')
    expect(wrapper.get('.g-modal-overlay').classes()).not.toContain('g-modal-overlay--fullscreen')
  })

  it('suppresses the drag transform while maximized and restores it after', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })
    const header = wrapper.get('.g-modal__header').element as HTMLElement

    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 350, clientY: 230 }))
    header.dispatchEvent(pointer('pointerup', { clientX: 350, clientY: 230 }))
    await wrapper.vm.$nextTick()
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(50px, 30px)'
    )

    await wrapper.get('.g-modal__maximize').trigger('click')
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe('none')

    await wrapper.get('.g-modal__maximize').trigger('click')
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe(
      'translate(50px, 30px)'
    )
  })

  it('disables drag and hides the resize handle while maximized', async () => {
    const wrapper = mountResizableMaximizable()
    mockModalRect(wrapper, { left: 200, top: 100, width: 400, height: 300 })

    await wrapper.get('.g-modal__maximize').trigger('click')

    expect(wrapper.find('.g-modal__resize-handle').exists()).toBe(false)
    const header = wrapper.get('.g-modal__header').element as HTMLElement
    expect(wrapper.get('.g-modal__header').classes()).not.toContain('g-modal__header--draggable')
    header.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 200, button: 0 }))
    header.dispatchEvent(pointer('pointermove', { clientX: 350, clientY: 230 }))
    await wrapper.vm.$nextTick()
    // 最大化时 transform 固定为 none，拖动不产生位移
    expect((wrapper.get('.g-modal').element as HTMLElement).style.transform).toBe('none')
  })

  it('renders no maximize button when maximizable is not set', () => {
    const wrapper = mountDraggable()
    expect(wrapper.find('.g-modal__maximize').exists()).toBe(false)
  })

  it('resets the maximized state after close and reopen', async () => {
    const wrapper = mountResizableMaximizable()

    await wrapper.get('.g-modal__maximize').trigger('click')
    expect(wrapper.get('.g-modal').classes()).toContain('g-modal--fullscreen')

    await wrapper.setProps({ modelValue: false })
    await wrapper.vm.$nextTick()
    await wrapper.setProps({ modelValue: true })
    await wrapper.vm.$nextTick()

    expect(wrapper.get('.g-modal').classes()).not.toContain('g-modal--fullscreen')
  })
})
