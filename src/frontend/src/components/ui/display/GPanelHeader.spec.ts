// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import GPanelHeader from './GPanelHeader.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

describe('GPanelHeader', () => {
  it('renders title and stats props in panel order', () => {
    const wrapper = mount(GPanelHeader, {
      props: { title: '输入', stats: '4 字符 · 4 字节' }
    })

    expect(wrapper.classes()).toContain('panel-header')
    expect(wrapper.find('.panel-title').text()).toBe('输入')
    expect(wrapper.find('.panel-stats').text()).toBe('4 字符 · 4 字节')
    expect(wrapper.find('.panel-actions').exists()).toBe(true)
    expect(wrapper.element.children[1].classList.contains('panel-stats')).toBe(true)
  })

  it('renders icon, title, stats, and actions slots', async () => {
    const wrapper = mount(GPanelHeader, {
      slots: {
        icon: '<svg data-test="icon" />',
        title: '<strong>攻击记录</strong>',
        stats: '<span data-test="stats">2 次</span>',
        actions: '<button type="button" aria-label="清空">清空</button>'
      }
    })

    expect(wrapper.find('[data-test="icon"]').exists()).toBe(true)
    expect(wrapper.find('.panel-title strong').text()).toBe('攻击记录')
    expect(wrapper.find('[data-test="stats"]').text()).toBe('2 次')
    const button = wrapper.get('button[aria-label="清空"]')
    await button.trigger('click')
    expect(button.text()).toBe('清空')
  })

  it('omits stats when neither the prop nor slot is provided', () => {
    const wrapper = mount(GPanelHeader, { props: { title: '攻击记录' } })

    expect(wrapper.find('.panel-stats').exists()).toBe(false)
  })

  it('retains an empty stats prop and applies layout options', () => {
    const wrapper = mount(GPanelHeader, {
      props: { title: '输出', stats: '', compact: true, truncateStats: true }
    })

    expect(wrapper.classes()).toContain('compact')
    expect(wrapper.find('.panel-stats').exists()).toBe(true)
    expect(wrapper.find('.panel-stats').classes()).toContain('truncate')
  })
})
