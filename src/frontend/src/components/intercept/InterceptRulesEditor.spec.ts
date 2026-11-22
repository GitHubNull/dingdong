// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import type { InterceptConfig } from '@/services/api'
import InterceptRulesEditor from './InterceptRulesEditor.vue'

const makeConfig = (): InterceptConfig => ({
  version: 2,
  request: {
    enabled: true,
    rules: [
      { id: 'r1', enabled: true, operator: 'and', matchType: 'url', relationship: 'matches', condition: 'example' },
      { id: 'r2', enabled: true, operator: 'or', matchType: 'httpMethod', relationship: 'matches', condition: 'POST' }
    ]
  },
  response: { enabled: false, rules: [] },
  websocket: {
    interceptClientToServer: true,
    interceptServerToClient: false,
    onlyInScope: false
  },
  editing: {
    updateContentLengthOnRequest: true,
    updateContentLengthOnResponse: true
  },
  startup: 'disable' as const
})

interface EditorExposed {
  validate: () => string
  snapshot: () => InterceptConfig
}

const mountEditor = (options: {
  config?: InterceptConfig
  interceptEnabled?: boolean
  showGlobalOff?: boolean
} = {}) =>
  mount(InterceptRulesEditor, {
    props: {
      config: options.config ?? makeConfig(),
      interceptEnabled: options.interceptEnabled ?? true,
      showGlobalOff: options.showGlobalOff ?? true
    },
    global: { plugins: [i18n] }
  })

const exposed = (wrapper: ReturnType<typeof mountEditor>): EditorExposed =>
  wrapper.vm as unknown as EditorExposed

describe('InterceptRulesEditor', () => {
  it('渲染请求/响应/WebSocket 三个页签与规则数', () => {
    const wrapper = mountEditor()

    const tabs = wrapper.findAll('.rules-tab')
    expect(tabs).toHaveLength(3)
    expect(tabs.map(tab => tab.text())).toEqual([
      i18n.global.t('proxy.intercept.rules.tabs.request'),
      i18n.global.t('proxy.intercept.rules.tabs.response'),
      i18n.global.t('proxy.intercept.rules.tabs.websocket')
    ])
    expect(wrapper.find('.rules-count').text()).toBe('2')
    expect(wrapper.findAll('.rule-row')).toHaveLength(2)
  })

  it('切换到 WebSocket 页签后显示 WS 开关而非规则表', async () => {
    const wrapper = mountEditor()

    await wrapper.findAll('.rules-tab')[2].trigger('click')

    expect(wrapper.find('.rule-table').exists()).toBe(false)
    expect(wrapper.find('.ws-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain(i18n.global.t('proxy.intercept.rules.ws.note'))
  })

  it('snapshot 返回与草稿解耦的独立副本', () => {
    const wrapper = mountEditor()
    const first = exposed(wrapper).snapshot()

    expect(first).toEqual(makeConfig())

    first.request.rules[0].condition = 'mutated'
    expect(exposed(wrapper).snapshot().request.rules[0].condition).toBe('example')
  })

  it('validate 对非法正则返回错误', () => {
    const config = makeConfig()
    config.request.rules[0].condition = '('

    const wrapper = mountEditor({ config })

    expect(exposed(wrapper).validate()).not.toBe('')
  })

  it('validate 对全部合法规则返回空串', () => {
    const wrapper = mountEditor()

    expect(exposed(wrapper).validate()).toBe('')
  })

  it('showGlobalOff=false 时隐藏总拦截提示条', () => {
    const hidden = mountEditor({ interceptEnabled: false, showGlobalOff: false })
    expect(hidden.find('.global-off').exists()).toBe(false)

    const shown = mountEditor({ interceptEnabled: false })
    expect(shown.find('.global-off').exists()).toBe(true)
  })
})
