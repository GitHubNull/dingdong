// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return {
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
    createI18n: () => ({ global: { t, locale: { value: 'zh-CN' } }, install: () => {} })
  }
})

import RepeaterBindingBar from './RepeaterBindingBar.vue'

const stubs = {
  GButton: {
    emits: ['click'],
    template: '<button class="btn-stub" @click="$emit(\'click\')"><slot /></button>'
  },
  GConfirm: {
    props: ['modelValue', 'title', 'content'],
    emits: ['confirm', 'update:modelValue'],
    template: '<button v-if="modelValue" class="confirm-stub" @click="$emit(\'confirm\')" />'
  }
}

function mountBar(binding: { encryptGraphId: string; encryptGraphName?: string }) {
  return mount(RepeaterBindingBar, {
    props: { binding },
    global: { stubs }
  })
}

describe('RepeaterBindingBar', () => {
  it('显示加密图名称与更换/解除入口；解除需二次确认', async () => {
    const wrapper = mountBar({ encryptGraphId: 'g-enc', encryptGraphName: '手动加密' })
    expect(wrapper.find('.repeater-binding-bar__text').text()).toContain('repeater.binding.bar')
    expect(wrapper.find('.repeater-binding-bar__text').text()).toContain('手动加密')
    expect(wrapper.find('.confirm-stub').exists()).toBe(false)

    const buttons = wrapper.findAll('.btn-stub')
    expect(buttons[0].text()).toBe('repeater.binding.change')
    expect(buttons[1].text()).toBe('repeater.binding.unbind')

    await buttons[0].trigger('click')
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.emitted('unbind')).toBeUndefined()

    await buttons[1].trigger('click')
    expect(wrapper.emitted('unbind')).toBeUndefined()
    expect(wrapper.find('.confirm-stub').exists()).toBe(true)

    await wrapper.find('.confirm-stub').trigger('click')
    expect(wrapper.emitted('unbind')).toHaveLength(1)
  })

  it('无名称快照时回退显示加密图 ID', () => {
    const wrapper = mountBar({ encryptGraphId: 'g-plain-id' })
    expect(wrapper.find('.repeater-binding-bar__text').text()).toContain('repeater.binding.barNoName')
    expect(wrapper.find('.repeater-binding-bar__text').text()).toContain('g-plain-id')
  })
})
