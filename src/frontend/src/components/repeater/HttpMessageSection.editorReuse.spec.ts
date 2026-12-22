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
    createI18n: () => ({
      global: { t, locale: { value: 'zh-CN' } },
      install: () => {}
    })
  }
})

import HttpMessageSection from './HttpMessageSection.vue'
import type { RequestItem } from '@/services/api'

const stubs = {
  teleport: true,
  HttpRawView: {
    props: ['content', 'editable'],
    template: '<div class="raw-stub" :data-editable="String(editable)">{{ content }}</div>'
  },
  HttpPrettyView: {
    props: ['rawContent', 'editable'],
    template: '<div class="pretty-stub" :data-editable="String(editable)">{{ rawContent }}</div>'
  },
  HttpHexView: { props: ['content', 'bytes', 'editable'], template: '<div class="hex-stub" />' },
  HttpRenderView: { props: ['content'], template: '<div class="render-stub">{{ content }}</div>' },
  HttpMessageFindBar: { props: ['modelValue'], template: '<div class="find-stub" />' },
  HttpMessageSectionHeader: { template: '<div class="header-stub" />' }
}

function jsonMessage(): RequestItem {
  return {
    id: 1,
    method: 'POST',
    url: 'http://example.test/api',
    host: 'example.test',
    path: '/api',
    headers: { 'Content-Type': 'application/json' },
    requestBody: '{"a":1}',
    statusCode: 200,
    responseHeaders: {},
    responseBody: ''
  } as unknown as RequestItem
}

function mountSection(displayMode: 'raw' | 'pretty') {
  return mount(HttpMessageSection, {
    props: {
      message: jsonMessage(),
      type: 'request',
      displayMode,
      fontSettings: { family: 'mono', size: 12, lineHeight: 1.4 }
    },
    global: { stubs }
  })
}

describe('HttpMessageSection 文本模式编辑器复用', () => {
  it('原始与美化模式复用同一个文本编辑器并切换为格式化内容', async () => {
    const wrapper = mountSection('raw')
    expect(wrapper.find('.raw-stub').exists()).toBe(true)
    expect(wrapper.find('.pretty-stub').exists()).toBe(false)
    expect(wrapper.find('.raw-stub').text()).toContain('{"a":1}')

    await wrapper.setProps({ displayMode: 'pretty' })

    expect(wrapper.find('.raw-stub').exists()).toBe(true)
    expect(wrapper.find('.pretty-stub').exists()).toBe(false)
    expect(wrapper.find('.raw-stub').text()).toContain('"a": 1')
    expect(wrapper.find('.raw-stub').attributes('data-editable')).toBe('true')
  })
})
