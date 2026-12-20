// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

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

vi.mock('@/stores/session', () => ({
  sessionStore: {
    config: ref({ sessions: [] }),
    ensureLoaded: vi.fn()
  }
}))

import RequestContextMenu from './RequestContextMenu.vue'
import type { RequestItem } from '@/services/api'

const stubs = {
  PluginSendMenu: true,
  SessionSendMenu: true,
  ContextColorSubmenu: true,
  SendToComparerSubmenu: true,
  DdIcon: { template: '<span class="dd-icon-stub" />' }
}

const request = {
  id: 12,
  method: 'POST',
  url: 'http://a.test/api',
  statusCode: 200,
  headers: {}
} as RequestItem

function mountMenu(props: Record<string, unknown> = {}) {
  return mount(RequestContextMenu, {
    props: {
      show: true,
      x: 10,
      y: 10,
      request,
      ...props
    },
    global: { stubs }
  })
}

describe('RequestContextMenu 手动流水线入口', () => {
  it('单选菜单包含「使用流水线处理…」并携带当前请求发事件后关闭菜单', async () => {
    const wrapper = mountMenu()
    const item = wrapper
      .findAll('div')
      .find((node) => node.text() === 'request.contextMenu.manualPipeline')
    expect(item).toBeTruthy()
    await item!.trigger('click')
    expect(wrapper.emitted('manual-pipeline')?.[0]).toEqual([request])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('多选批量操作区不新增批量手动流水线项', () => {
    const wrapper = mountMenu({ isMultiSelection: true, selectedCount: 2 })
    const batchTitle = wrapper.text()
    expect(batchTitle).toContain('request.contextMenu.batchTitle')
    // 右侧菜单只渲染一次「使用流水线处理…」（单选通用项），不存在批量项
    const matches = wrapper
      .findAll('div')
      .filter((node) => node.text() === 'request.contextMenu.manualPipeline')
    expect(matches).toHaveLength(1)
  })
})
