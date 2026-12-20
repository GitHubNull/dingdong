// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import GNumberInput from './GNumberInput.vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

describe('GNumberInput', () => {
  it('keeps legacy absolute layout when no affix slots are provided', () => {
    const wrapper = mount(GNumberInput, {
      props: { modelValue: 5, size: 'small' }
    })

    expect(wrapper.classes()).not.toContain('g-number-input--framed')
    expect(wrapper.find('.g-number-input__suffix').exists()).toBe(false)
    expect(wrapper.find('.g-number-input__controls').exists()).toBe(true)
  })

  it('uses framed flex layout so suffix and stepper controls do not overlap', async () => {
    const wrapper = mount(GNumberInput, {
      props: { modelValue: 5, size: 'small', min: 1.5, max: 15, step: 0.5, precision: 1 },
      slots: { suffix: '秒' }
    })

    expect(wrapper.classes()).toContain('g-number-input--framed')
    const children = Array.from(wrapper.element.children as HTMLCollectionOf<HTMLElement>)
    const inputIndex = children.findIndex((el) => el.tagName === 'INPUT')
    const suffixIndex = children.findIndex((el) => el.classList.contains('g-number-input__suffix'))
    const controlsIndex = children.findIndex((el) => el.classList.contains('g-number-input__controls'))

    expect(inputIndex).toBeGreaterThanOrEqual(0)
    expect(suffixIndex).toBeGreaterThan(inputIndex)
    expect(controlsIndex).toBeGreaterThan(suffixIndex)
    expect(wrapper.get('.g-number-input__suffix').text()).toBe('秒')

    await wrapper.get('.g-number-input__control--up').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([5.5])
  })

  it('supports framed suffix without stepper controls', () => {
    const wrapper = mount(GNumberInput, {
      props: { modelValue: 2500, controls: false },
      slots: { suffix: 'ms' }
    })

    expect(wrapper.classes()).toContain('g-number-input--framed')
    expect(wrapper.find('.g-number-input__suffix').text()).toBe('ms')
    expect(wrapper.find('.g-number-input__controls').exists()).toBe(false)
  })

  it('stepOnly blocks typing/paste/change while keeping 0.5 step buttons and arrow keys active', async () => {
    const wrapper = mount(GNumberInput, {
      props: { modelValue: 5, size: 'small', min: 1.5, max: 15, step: 0.5, precision: 1, stepOnly: true },
      slots: { suffix: '秒' }
    })
    const input = wrapper.get('input')
    const up = wrapper.get('.g-number-input__control--up')
    const down = wrapper.get('.g-number-input__control--down')

    expect(input.attributes('readonly')).toBeDefined()
    expect(up.attributes('disabled')).toBeUndefined()
    expect(down.attributes('disabled')).toBeUndefined()

    await input.setValue('12.5')
    await input.trigger('change')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(Number((input.element as HTMLInputElement).value)).toBe(5)

    for (const eventInit of [
      { key: '5' },
      { key: '.' },
      { key: 'Backspace' },
      { key: 'Delete' },
      { key: 'v', ctrlKey: true },
      { key: 'V', metaKey: true }
    ]) {
      const event = new KeyboardEvent('keydown', { ...eventInit, cancelable: true })
      input.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true })
    input.element.dispatchEvent(tabEvent)
    expect(tabEvent.defaultPrevented).toBe(false)

    const pasteEvent = new Event('paste', { cancelable: true })
    input.element.dispatchEvent(pasteEvent)
    expect(pasteEvent.defaultPrevented).toBe(true)

    await up.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([5.5])
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([5])
  })

  it('readonly still disables both text editing and stepper buttons', () => {
    const wrapper = mount(GNumberInput, {
      props: { modelValue: 5, readonly: true }
    })

    expect(wrapper.get('input').attributes('readonly')).toBeDefined()
    expect(wrapper.get('.g-number-input__control--up').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.g-number-input__control--down').attributes('disabled')).toBeDefined()
  })
})
