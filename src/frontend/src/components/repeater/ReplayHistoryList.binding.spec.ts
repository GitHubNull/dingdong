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

vi.mock('@/stores/mock', () => ({ mockStore: { prefillFromRequests: vi.fn() } }))
vi.mock('@/components/hammer/sendToHammer', () => ({ sendRequestToHammer: vi.fn() }))
vi.mock('@/stores/comparer', () => ({
  comparerStore: { sendToComparer: vi.fn() }
}))

import ReplayHistoryList from './ReplayHistoryList.vue'

const stubs = {
  BaseRequestTable: {
    props: ['data'],
    template:
      '<div class="table-stub"><div v-for="record in data" :key="record.id" class="row-stub"><slot name="actions" :record="record" /></div></div>'
  },
  FilterComponent: true,
  GEmpty: true,
  RowContextMenu: true,
  GButton: {
    inheritAttrs: true,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click.stop="$emit(\'click\')"><slot /></button>'
  },
  DdIcon: { template: '<span class="dd-icon-stub" />' }
}

function record(id: string, binding?: Record<string, unknown>, nested = false) {
  const request = {
    id,
    method: 'POST',
    url: 'http://a.test/api',
    headers: {},
    ...(binding ? { manualPipeline: binding } : {})
  }
  return {
    id,
    method: 'POST',
    url: 'http://a.test/api',
    statusCode: 200,
    replayTime: '2026-12-20T00:00:00Z',
    request: nested ? { id, method: 'POST', url: 'http://a.test/api' } : request,
    originalRequest: nested && binding ? { id, manualPipeline: binding } : undefined,
    ...(nested ? {} : binding ? { manualPipeline: binding } : {})
  }
}

function mountList(history: any[]) {
  return mount(ReplayHistoryList, {
    props: { history, selectedId: null, filtersCollapsed: true },
    global: { stubs }
  })
}

describe('ReplayHistoryList 绑定行禁用外送入口', () => {
  it('绑定条目/本地历史（含嵌套绑定）隐藏 Mock 与并发测试按钮；普通行保留', () => {
    const wrapper = mountList([
      record('plain'),
      record('bound-top', { encryptGraphId: 'g-top' }),
      record('bound-nested-request', { encryptGraphId: 'g-req' }, false),
      record('bound-nested-original', { encryptGraphId: 'g-orig' }, true)
    ])
    const rows = wrapper.findAll('.row-stub')
    expect(rows).toHaveLength(4)

    const mockButton = 'button[title="request.contextMenu.sendToMock"]'
    const hammerButton = 'button[title="request.contextMenu.sendToHammer"]'
    expect(rows[0].find(mockButton).exists()).toBe(true)
    expect(rows[0].find(hammerButton).exists()).toBe(true)

    for (const index of [1, 2, 3]) {
      expect(rows[index].find(mockButton).exists()).toBe(false)
      expect(rows[index].find(hammerButton).exists()).toBe(false)
    }
  })
})
