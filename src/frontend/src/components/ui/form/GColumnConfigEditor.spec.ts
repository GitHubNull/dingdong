// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import { i18n } from '@/i18n'
import GColumnConfigEditor from './GColumnConfigEditor.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const columns = [
  { key: 'url', label: 'URL', description: '请求地址' },
  { key: 'status', label: '状态码' }
]

const mountEditor = () => mount(GColumnConfigEditor, {
  global: { plugins: [i18n] },
  props: {
    columns,
    visibleColumns: { url: true, status: true },
    requiredColumns: ['url']
  }
})

describe('GColumnConfigEditor', () => {
  it('按顺序渲染字段标签、键和描述，空描述不渲染', () => {
    const wrapper = mountEditor()
    const items = wrapper.findAll('.column-item')

    expect(items).toHaveLength(2)
    expect(items[0].find('.column-name').text()).toContain('URL')
    expect(items[0].find('.column-key').text()).toBe('url')
    expect(items[0].find('.column-description').text()).toBe('请求地址')
    expect(items[1].find('.column-name').text()).toContain('状态码')
    expect(items[1].find('.column-key').text()).toBe('status')
    expect(items[1].find('.column-description').exists()).toBe(false)
  })

  it('必选字段显示徽标和必选文案，并禁用复选框', () => {
    const wrapper = mountEditor()
    const items = wrapper.findAll('.column-item')
    const requiredInput = items[0].find('input[type="checkbox"]')
    const optionalInput = items[1].find('input[type="checkbox"]')

    expect(items[0].find('.required-badge').text()).toBe('必选')
    expect(items[0].find('.visibility-toggle').classes()).toContain('disabled')
    expect(items[0].find('.toggle-text').text()).toBe('必选')
    expect(requiredInput.attributes('disabled')).toBeDefined()
    expect(optionalInput.attributes('disabled')).toBeUndefined()
    expect(items[1].find('.toggle-text').text()).toBe('显示')
  })

  it('切换字段时发出字段键和原始事件', async () => {
    const wrapper = mountEditor()
    const input = wrapper.findAll('input[type="checkbox"]')[1]

    await input.setValue(false)

    const events = wrapper.emitted('toggle')
    expect(events).toHaveLength(1)
    expect(events?.[0][0]).toBe('status')
    expect(events?.[0][1]).toBeInstanceOf(Event)
    expect(((events?.[0][1] as Event).target as HTMLInputElement).checked).toBe(false)
  })
})
