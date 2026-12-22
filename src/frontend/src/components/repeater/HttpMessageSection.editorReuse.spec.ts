// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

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
  GHttpMessagePanel: {
    name: 'GHttpMessagePanel',
    props: [
      'kind', 'message', 'meta', 'view', 'editable', 'extraViews', 'contextMenu',
      'fontSettings', 'emptyTitle', 'emptyHint', 'renderServices', 'wordWrap',
      'showWhitespace', 'showLineNumbers', 'maxUndoSteps'
    ],
    emits: ['view-change', 'update:message', 'context-menu'],
    template:
      '<div class="panel-stub" :data-kind="kind" :data-view="view" :data-editable="String(editable)" :data-context="contextMenu" :data-extra="(extraViews || []).map(v => v.id).join(\',\')" :data-content="message ? message.content : \'\'" :data-bytes="message && message.bytes ? message.bytes.length : 0"><slot name="toolbar" /><slot name="banner" /></div>'
  },
  GHttpMessageToolbar: {
    name: 'GHttpMessageToolbar',
    props: ['sendTargets', 'fontSettings'],
    emits: ['send-to', 'export', 'open-font-settings'],
    template:
      '<div class="toolbar-stub" :data-targets="(sendTargets || []).map(t => t.id).join(\',\')" :data-has-font="String(!!fontSettings)" />'
  }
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

describe('HttpMessageSection 适配层：视图与内容透传', () => {
  it('raw/pretty 切换透传视图并保持可编辑与完整报文载荷', async () => {
    const wrapper = mountSection('raw')
    const panel = () => wrapper.get('.panel-stub')
    expect(panel().attributes('data-kind')).toBe('request')
    expect(panel().attributes('data-view')).toBe('raw')
    expect(panel().attributes('data-editable')).toBe('true')
    expect(panel().attributes('data-content')).toContain('{"a":1}')
    expect(Number(panel().attributes('data-bytes'))).toBeGreaterThan(0)
    expect(panel().attributes('data-context')).toBe('library')

    await wrapper.setProps({ displayMode: 'pretty' })
    await nextTick()
    expect(panel().attributes('data-view')).toBe('pretty')
    expect(panel().attributes('data-editable')).toBe('true')

    wrapper.findComponent({ name: 'GHttpMessagePanel' }).vm.$emit('view-change', 'hex', 'request')
    expect(wrapper.emitted('update:displayMode')?.slice(-1)[0]).toEqual(['hex'])
  })
})
