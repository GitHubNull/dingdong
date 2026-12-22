// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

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

const GTableStub = defineComponent({
  name: 'GTable',
  props: {
    columns: { type: Array, default: () => [] },
    dataSource: { type: Array, default: () => [] }
  },
  setup(props, { slots }) {
    return () => h(
      'div',
      { class: 'g-table-stub' },
      (props.dataSource as any[]).flatMap((record, rowIndex) =>
        (props.columns as any[]).map(col => {
          const slot = slots[`cell-${col.key}`]
          return h(
            'div',
            {
              key: `${rowIndex}-${col.key}`,
              class: `cell cell-${col.key}`,
              'data-row': rowIndex
            },
            slot ? slot({ record }) : String(record[col.key] ?? '')
          )
        })
      )
    )
  }
})

const stubs = {
  GTable: GTableStub,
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

function record(id: string, overrides: Record<string, unknown> = {}) {
  const request = { id, method: 'POST', url: 'http://a.test/api', headers: {} }
  return {
    id,
    method: 'POST',
    url: 'http://a.test/api',
    statusCode: 200,
    replayTime: '2026-12-20T00:00:00Z',
    success: true,
    responseSize: 110,
    errorMessage: '',
    request,
    ...overrides
  }
}

describe('ReplayHistoryList custom cells', () => {
  it('renders formatted replay cells through BaseRequestTable slots', () => {
    const replayTime = '2026-12-20T00:00:00Z'
    const wrapper = mount(ReplayHistoryList, {
      props: {
        history: [
          record('ok', { index: 1, replayTime }),
          record('fail', { index: 2, success: false, responseSize: 0, errorMessage: 'timeout' })
        ],
        selectedId: null,
        filtersCollapsed: true
      },
      global: { stubs }
    })

    const cell = (selector: string) => wrapper.get(`.g-table-stub ${selector}`)

    const expectedTime = new Date(replayTime).toLocaleTimeString()
    expect(cell('.cell-replayTime[data-row="0"]').text()).toBe(expectedTime)
    expect(cell('.cell-replayTime[data-row="0"]').text()).not.toBe(replayTime)

    expect(cell('.cell-success[data-row="0"] .status-flag').classes()).toContain('is-ok')
    expect(cell('.cell-success[data-row="0"]').text()).toBe('repeater.history.resultOk')
    expect(cell('.cell-success[data-row="1"] .status-flag').classes()).toContain('is-fail')
    expect(cell('.cell-success[data-row="1"]').text()).toBe('repeater.history.resultFail')

    expect(cell('.cell-responseSize[data-row="0"]').text()).toBe('110 B')
    expect(cell('.cell-responseSize[data-row="1"]').text()).toBe('-')
    expect(cell('.cell-errorMessage[data-row="0"]').text()).toBe('-')
    expect(cell('.cell-errorMessage[data-row="1"]').text()).toBe('timeout')
    expect(cell('.cell-actions[data-row="0"]').find('button').exists()).toBe(true)
  })
})
