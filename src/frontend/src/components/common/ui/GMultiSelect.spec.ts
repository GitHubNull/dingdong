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

import GMultiSelect from './GMultiSelect.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

const options = [
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'PUT', value: 'PUT', disabled: true }
]

function panel(): HTMLElement | null {
  return document.body.querySelector('.g-multi-select__panel')
}

function checkboxes(): HTMLInputElement[] {
  return Array.from(document.body.querySelectorAll('.g-multi-select__panel input[type="checkbox"]'))
}

enableAutoUnmount(afterEach)

describe('GMultiSelect', () => {
  it('shows placeholder or joined labels in the trigger summary', () => {
    const empty = mount(GMultiSelect, { props: { options, placeholder: '全部方法' } })
    expect(empty.get('.g-multi-select__summary').text()).toBe('全部方法')
    expect(empty.get('.g-multi-select__summary').classes()).toContain('g-multi-select__summary--placeholder')

    const selected = mount(GMultiSelect, {
      props: { options, modelValue: ['GET', 'POST'], placeholder: '全部方法' }
    })
    expect(selected.get('.g-multi-select__summary').text()).toBe('GET, POST')
    expect(selected.get('.g-multi-select__summary').classes()).not.toContain('g-multi-select__summary--placeholder')
  })

  it('opens a teleported panel and emits ordered multi-selection updates', async () => {
    const wrapper = mount(GMultiSelect, { props: { options, modelValue: ['GET'] } })
    expect(panel()).toBeNull()

    await wrapper.get('.g-multi-select__trigger').trigger('click')
    await nextTick()
    expect(panel()).not.toBeNull()
    expect(wrapper.get('.g-multi-select__trigger').attributes('aria-expanded')).toBe('true')

    const boxes = checkboxes()
    expect(boxes.map(box => box.checked)).toEqual([true, false, false])
    expect(boxes[2].disabled).toBe(true)

    boxes[1].dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['GET', 'POST']])
    expect(wrapper.emitted('change')?.at(-1)).toEqual([['GET', 'POST']])

    await wrapper.setProps({ modelValue: ['GET', 'POST'] })
    await nextTick()
    const refreshed = checkboxes()
    refreshed[0].dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['POST']])
  })

  it('closes on Escape, Tab and outside pointer interactions', async () => {
    const wrapper = mount(GMultiSelect, { props: { options, modelValue: [] } })
    const trigger = wrapper.get('.g-multi-select__trigger')

    await trigger.trigger('click')
    await nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(panel()).toBeNull()

    await trigger.trigger('click')
    await nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    await nextTick()
    expect(panel()).toBeNull()

    await trigger.trigger('click')
    await nextTick()
    const outside = document.createElement('div')
    document.body.appendChild(outside)
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(panel()).toBeNull()
  })

  it('does not open when disabled', async () => {
    const wrapper = mount(GMultiSelect, { props: { options, modelValue: [], disabled: true } })
    const trigger = wrapper.get('.g-multi-select__trigger')
    expect(trigger.attributes('disabled')).toBeDefined()
    await trigger.trigger('click')
    await nextTick()
    expect(panel()).toBeNull()
  })

  it('closes only the panel on Escape or Tab when nested inside a GModal', async () => {
    const Harness = defineComponent({
      components: { GModal, GMultiSelect },
      setup() {
        return { open: ref(true), value: ref<string[]>([]), options }
      },
      template: '<GModal v-model="open" title="Filter"><GMultiSelect v-model="value" :options="options" /></GModal>'
    })
    const wrapper = mount(Harness, { attachTo: document.body })
    await nextTick()

    const trigger = document.body.querySelector('.g-multi-select__trigger') as HTMLElement
    trigger.click()
    await nextTick()
    const firstPanel = panel()
    expect(firstPanel).not.toBeNull()
    const checkbox = firstPanel!.querySelector('input') as HTMLElement
    checkbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    expect(panel()).toBeNull()
    expect(document.body.querySelector('.g-modal-overlay')).not.toBeNull()
    expect((wrapper.vm as unknown as { open: boolean }).open).toBe(true)

    trigger.click()
    await nextTick()
    const secondPanel = panel()
    expect(secondPanel).not.toBeNull()
    const secondCheckbox = secondPanel!.querySelector('input') as HTMLElement
    secondCheckbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    await nextTick()
    expect(panel()).toBeNull()
    expect(document.body.querySelector('.g-modal-overlay')).not.toBeNull()
    expect((wrapper.vm as unknown as { open: boolean }).open).toBe(true)
  })
})
