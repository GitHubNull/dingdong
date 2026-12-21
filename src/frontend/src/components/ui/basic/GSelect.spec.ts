// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

import GSelect from './GSelect.vue'
import GModal from '@/components/ui/feedback/GModal.vue'

const options = [
  { label: '10 条/页', value: 10 },
  { label: '50 条/页', value: 50 },
  { label: '100 条/页', value: 100 },
  { label: '500 条/页', value: 500 }
]

function panel(): HTMLElement | null {
  return document.body.querySelector('.g-select__panel')
}

function optionEls(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll('.g-select__option'))
}

function clickEl(el: Element): void {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

function hasClass(el: Element, name: string): boolean {
  return el.classList.contains(name)
}

enableAutoUnmount(afterEach)

describe('GSelect', () => {
  it('shows placeholder or the selected label and keeps attrs on the wrapper', () => {
    const empty = mount(GSelect, { props: { options, placeholder: '请选择' }, attrs: { class: 'flex-1' } })
    expect(empty.classes()).toContain('g-select-wrapper')
    expect(empty.classes()).toContain('flex-1')
    expect(empty.get('.g-select__value').text()).toBe('请选择')
    expect(empty.get('.g-select__value').classes()).toContain('g-select__value--placeholder')

    const selected = mount(GSelect, { props: { options, modelValue: 50 } })
    expect(selected.get('.g-select__value').text()).toBe('50 条/页')
    expect(selected.get('.g-select__value').classes()).not.toContain('g-select__value--placeholder')
  })

  it('renders label, size, error and disabled states', () => {
    const wrapper = mount(GSelect, {
      props: { options, label: '每页条数', size: 'small', error: '必填', disabled: true }
    })
    const trigger = wrapper.get('.g-select')
    expect(wrapper.get('.g-select__label').attributes('for')).toBe(trigger.attributes('id'))
    expect(trigger.classes()).toEqual(expect.arrayContaining(['g-select--small', 'g-select--error', 'g-select--disabled']))
    expect(trigger.attributes('disabled')).toBeDefined()
    expect(wrapper.get('.g-select__error-message').text()).toBe('必填')
  })

  it('opens a teleported listbox and emits string values on selection', async () => {
    const wrapper = mount(GSelect, { props: { options, modelValue: 50 } })
    const trigger = wrapper.get('.g-select')
    expect(panel()).toBeNull()
    expect(trigger.attributes('role')).toBe('combobox')
    expect(trigger.attributes('aria-expanded')).toBe('false')

    await trigger.trigger('click')
    await nextTick()
    expect(panel()).not.toBeNull()
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(panel()!.getAttribute('role')).toBe('listbox')
    const items = optionEls()
    expect(items).toHaveLength(4)
    expect(items[1].getAttribute('aria-selected')).toBe('true')
    expect(hasClass(items[1], 'g-select__option--selected')).toBe(true)

    clickEl(items[3])
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['500'])
    expect(wrapper.emitted('change')?.at(-1)).toEqual(['500'])
    expect(panel()).toBeNull()
  })

  it('closes without emitting when the current option is picked again', async () => {
    const wrapper = mount(GSelect, { props: { options, modelValue: 50 } })
    await wrapper.get('.g-select').trigger('click')
    await nextTick()
    clickEl(optionEls()[1])
    await nextTick()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(panel()).toBeNull()
  })

  it('does not open when disabled and skips disabled options', async () => {
    const disabled = mount(GSelect, { props: { options, disabled: true } })
    await disabled.get('.g-select').trigger('click')
    await nextTick()
    expect(panel()).toBeNull()

    const mixed = mount(GSelect, {
      props: {
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b', disabled: true }
        ]
      }
    })
    await mixed.get('.g-select').trigger('click')
    await nextTick()
    const items = optionEls()
    expect(hasClass(items[1], 'g-select__option--disabled')).toBe(true)
    expect(items[1].getAttribute('aria-disabled')).toBe('true')
    clickEl(items[1])
    await nextTick()
    expect(mixed.emitted('update:modelValue')).toBeUndefined()
    expect(panel()).not.toBeNull()
  })

  it('closes on outside pointerdown, Escape and Tab', async () => {
    const wrapper = mount(GSelect, { props: { options, modelValue: 50 } })
    const trigger = wrapper.get('.g-select')

    await trigger.trigger('click')
    await nextTick()
    panel()!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(panel()).not.toBeNull()

    const outside = document.createElement('div')
    document.body.appendChild(outside)
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(panel()).toBeNull()

    await trigger.trigger('click')
    await nextTick()
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    trigger.element.dispatchEvent(escape)
    await nextTick()
    expect(panel()).toBeNull()
    expect(escape.defaultPrevented).toBe(true)

    await trigger.trigger('click')
    await nextTick()
    await trigger.trigger('keydown', { key: 'Tab' })
    await nextTick()
    expect(panel()).toBeNull()
  })

  it('closes only the select on Escape when nested inside a GModal', async () => {
    const Harness = defineComponent({
      components: { GModal, GSelect },
      setup() {
        return {
          open: ref(true),
          value: ref('a'),
          modalOptions: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]
        }
      },
      template: '<GModal v-model="open" title="Filter"><GSelect v-model="value" :options="modalOptions" /></GModal>'
    })
    const wrapper = mount(Harness, { attachTo: document.body })
    await nextTick()

    const trigger = document.body.querySelector('.g-select') as HTMLElement
    trigger.click()
    await nextTick()
    expect(panel()).not.toBeNull()

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    trigger.dispatchEvent(escape)
    await nextTick()
    expect(panel()).toBeNull()
    expect(escape.defaultPrevented).toBe(true)
    expect(document.body.querySelector('.g-modal-overlay')).not.toBeNull()
    expect((wrapper.vm as unknown as { open: boolean }).open).toBe(true)
  })

  it('supports keyboard navigation that skips disabled options and wraps', async () => {
    const kbOptions = [
      { label: 'A', value: 'a' },
      { label: 'B', value: 'b', disabled: true },
      { label: 'C', value: 'c' }
    ]
    const wrapper = mount(GSelect, { props: { options: kbOptions } })
    const trigger = wrapper.get('.g-select')

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(panel()).not.toBeNull()
    expect(hasClass(optionEls()[0], 'g-select__option--active')).toBe(true)
    expect(trigger.attributes('aria-activedescendant')).toBe(optionEls()[0].id)

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    expect(hasClass(optionEls()[2], 'g-select__option--active')).toBe(true)
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    expect(hasClass(optionEls()[0], 'g-select__option--active')).toBe(true)

    await trigger.trigger('keydown', { key: 'End' })
    expect(hasClass(optionEls()[2], 'g-select__option--active')).toBe(true)
    await trigger.trigger('keydown', { key: 'Home' })
    expect(hasClass(optionEls()[0], 'g-select__option--active')).toBe(true)

    await trigger.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['a'])
    expect(panel()).toBeNull()

    await trigger.trigger('keydown', { key: 'ArrowUp', altKey: true })
    await nextTick()
    expect(panel()).not.toBeNull()
  })

  it('handles option updates while open', async () => {
    const wrapper = mount(GSelect, {
      props: { options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], modelValue: 'a', placeholder: '请选择' }
    })
    await wrapper.get('.g-select').trigger('click')
    await nextTick()
    expect(panel()).not.toBeNull()

    await wrapper.setProps({ options: [{ label: 'B', value: 'b' }] })
    await nextTick()
    expect(panel()).not.toBeNull()
    expect(optionEls()).toHaveLength(1)
    expect(wrapper.get('.g-select__value').text()).toBe('请选择')
    expect(wrapper.get('.g-select__value').classes()).toContain('g-select__value--placeholder')

    await wrapper.setProps({ options: [] })
    await nextTick()
    expect(panel()).toBeNull()
  })

  it('flips the panel upward when there is no room below', async () => {
    const originalInnerHeight = window.innerHeight
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true, writable: true })
    Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true, writable: true })
    try {
      const wrapper = mount(GSelect, { props: { options, modelValue: 50 } })
      const trigger = wrapper.get('.g-select')
      vi.spyOn(trigger.element as HTMLElement, 'getBoundingClientRect').mockReturnValue({
        left: 100, right: 200, top: 860, bottom: 884, width: 100, height: 24, x: 100, y: 860, toJSON: () => ({})
      } as DOMRect)

      await trigger.trigger('click')
      await nextTick()
      const el = panel()!
      Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 350 })
      Object.defineProperty(el, 'offsetWidth', { configurable: true, value: 120 })
      window.dispatchEvent(new Event('resize'))
      await nextTick()

      expect(el.style.bottom).toBe('44px')
      expect(el.style.top).toBe('')
      expect(el.style.maxHeight).toBe('320px')
      expect(el.style.width).toBe('120px')
      expect(el.style.left).toBe('100px')
    } finally {
      Object.defineProperty(window, 'innerHeight', { value: originalInnerHeight, configurable: true, writable: true })
      Object.defineProperty(window, 'innerWidth', { value: originalInnerWidth, configurable: true, writable: true })
    }
  })

  it('opens downward when there is room below', async () => {
    const originalInnerHeight = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true, writable: true })
    try {
      const wrapper = mount(GSelect, { props: { options, modelValue: 50 } })
      const trigger = wrapper.get('.g-select')
      vi.spyOn(trigger.element as HTMLElement, 'getBoundingClientRect').mockReturnValue({
        left: 100, right: 200, top: 100, bottom: 124, width: 100, height: 24, x: 100, y: 100, toJSON: () => ({})
      } as DOMRect)

      await trigger.trigger('click')
      await nextTick()
      const el = panel()!
      Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 350 })
      window.dispatchEvent(new Event('resize'))
      await nextTick()

      expect(el.style.top).toBe('128px')
      expect(el.style.bottom).toBe('')
      expect(el.style.maxHeight).toBe('320px')
    } finally {
      Object.defineProperty(window, 'innerHeight', { value: originalInnerHeight, configurable: true, writable: true })
    }
  })

  it('forwards focus/blur and exposes focus()', async () => {
    const wrapper = mount(GSelect, { props: { options }, attachTo: document.body })
    const trigger = wrapper.get('.g-select')
    await trigger.trigger('focus')
    expect(wrapper.emitted('focus')).toHaveLength(1)
    await trigger.trigger('blur')
    expect(wrapper.emitted('blur')).toHaveLength(1)
    ;(wrapper.vm as unknown as { focus: () => void }).focus()
    expect(document.activeElement).toBe(trigger.element)
  })
})
