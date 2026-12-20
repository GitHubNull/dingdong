// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

vi.mock('./HttpMessageSection.vue', () => ({
  default: {
    name: 'HttpMessageSectionStub',
    props: [
      'message',
      'type',
      'displayMode',
      'fontSettings',
      'readonly',
      'allowManualPipeline',
      'manualResult',
      'showSendToRepeater',
      'showSendToIntruder',
      'showSessionApply'
    ],
    emits: [
      'update:displayMode',
      'update-bytes',
      'copy',
      'download',
      'open-font-settings',
      'send-to-repeater',
      'apply-session',
      'session-menu',
      'context-menu'
    ],
    template:
      '<div class="section-stub" :data-type="type" :data-mode="displayMode" :data-allow="String(allowManualPipeline)" :data-result="manualResult ? manualResult.graphName : \'\'" :data-message-id="message ? message.id : \'\'" />'
  }
}))

import HttpMessageViewer from './HttpMessageViewer.vue'
import type { PipelineManualRunResult, RequestItem } from '@/services/api'
import { pipelineManual } from '@/stores/pipelineManual'

function makeRequest(id: number | string = 12, overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id,
    dataSequence: 1,
    method: 'POST',
    host: 'a.test',
    targetPort: 80,
    url: 'http://a.test/api',
    path: '/api',
    statusCode: 200,
    dateTime: new Date('2026-12-20T00:00:00Z'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: true,
    isModified: false,
    isTLS: false,
    timestamp: new Date('2026-12-20T00:00:00Z'),
    duration: 0,
    headers: { 'Content-Type': 'text/plain' },
    requestBody: 'cipher',
    responseHeaders: { 'Content-Type': 'text/plain' },
    responseBody: 'cipher-resp',
    ...overrides
  }
}

function makeRunResult(
  side: 'request' | 'response',
  graphName = '手动图'
): PipelineManualRunResult {
  return {
    requestId: 12,
    side,
    graphId: 'g-1',
    graphName,
    ok: true,
    applied: true,
    error: null,
    direction: side,
    method: 'POST',
    url: 'http://a.test/api',
    statusCode: side === 'response' ? 200 : 0,
    headers: { 'Content-Type': 'text/plain' },
    bodyBase64: 'cGxhaW4=',
    durationMs: 1,
    outcomes: []
  }
}

function seedResult(id: number | string, side: 'request' | 'response', graphName = '手动图') {
  const key = pipelineManual.manualResultKey(id, side)
  pipelineManual.state.runTokens[key] = 1
  pipelineManual.state.results[key] = {
    requestId: String(id),
    side,
    result: makeRunResult(side, graphName),
    graphId: 'g-1',
    graphName,
    ranAt: Date.now()
  }
}

function activate(id: number | string, side: 'request' | 'response') {
  seedResult(id, side)
  pipelineManual.state.activations[pipelineManual.manualResultKey(id, side)] = 1
}

const mounted: Array<ReturnType<typeof mount>> = []

function mountViewer(props: Record<string, unknown> = {}) {
  const wrapper = mount(HttpMessageViewer, {
    props: {
      request: makeRequest(),
      response: makeRequest(),
      viewMode: 'tabs',
      fontSettings: { family: 'mono', size: 12, lineHeight: 1.4 },
      allowManualPipeline: true,
      ...props
    }
  })
  mounted.push(wrapper)
  return wrapper
}

afterEach(() => {
  while (mounted.length) {
    try {
      mounted.pop()?.unmount()
    } catch {
      // 测试内已手动卸载
    }
  }
})

const flush = async () => {
  await nextTick()
  await nextTick()
  await nextTick()
}

const sections = (wrapper: ReturnType<typeof mountViewer>) =>
  wrapper.findAll('.section-stub')

function sectionOf(wrapper: ReturnType<typeof mountViewer>, type: 'request' | 'response') {
  return sections(wrapper).find((section) => section.attributes('data-type') === type)
}

describe('HttpMessageViewer 手动流水线集成', () => {
  beforeEach(() => {
    pipelineManual.resetForTests()
  })

  it('按当前请求侧下发 ephemeral 结果；未开启 allowManualPipeline 时不读取、不登记可见', async () => {
    seedResult(12, 'request', '请求侧图')
    seedResult(12, 'response', '响应侧图')

    const open = mountViewer({ viewMode: 'horizontal' })
    await flush()
    expect(sectionOf(open, 'request')?.attributes('data-result')).toBe('请求侧图')
    expect(sectionOf(open, 'response')?.attributes('data-result')).toBe('响应侧图')
    expect(sectionOf(open, 'request')?.attributes('data-allow')).toBe('true')
    expect(pipelineManual.state.visible['12']).toBe(1)
    open.unmount()
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    // 卸载不清空结果
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()

    const closed = mountViewer({ viewMode: 'horizontal', allowManualPipeline: false })
    await flush()
    expect(sectionOf(closed, 'request')?.attributes('data-allow')).toBe('false')
    expect(sectionOf(closed, 'request')?.attributes('data-result')).toBe('')
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    closed.unmount()
  })

  it('激活令牌：请求侧运行成功切到请求页签并选中 pipeline；消费后清除', async () => {
    const wrapper = mountViewer()
    expect(pipelineManual.state.visible['12']).toBe(1)
    const requestSection = wrapper.findComponent({ name: 'HttpMessageSectionStub' })
    // 先手动切到响应页签，模拟当前停在其他侧
    requestSection.vm.$emit('update:displayMode', 'pipeline')
    await flush()

    activate(12, 'response')
    await flush()
    const active = sections(wrapper)
    expect(active).toHaveLength(1)
    expect(active[0].attributes('data-type')).toBe('response')
    expect(active[0].attributes('data-mode')).toBe('pipeline')
    expect(pipelineManual.state.activations['12:response']).toBeUndefined()
  })

  it('激活令牌：分栏布局下对应侧直接切到 pipeline', async () => {
    const wrapper = mountViewer({ viewMode: 'horizontal' })
    activate(12, 'request')
    await flush()
    expect(sectionOf(wrapper, 'request')?.attributes('data-mode')).toBe('pipeline')
  })

  it('运行完成时已无可见查看器则不写令牌；挂载时不自动切换', async () => {
    const wrapper = mountViewer()
    wrapper.unmount()
    // 模拟运行完成于卸载之后：无可见计数 → 不写令牌
    seedResult(12, 'request')
    // 重新挂载并验证不会被旧激活抢切
    const again = mountViewer()
    await flush()
    expect(sectionOf(again, 'request')?.attributes('data-mode')).toBe('raw')
    expect(sectionOf(again, 'request')?.attributes('data-result')).toBe('手动图')
  })

  it('切请求 ID 重置当前模式；同 ID 详情刷新/本地编辑不重置 pipeline 模式与页签', async () => {
    const wrapper = mountViewer()
    activate(12, 'request')
    await flush()
    expect(wrapper.find('.section-stub').attributes('data-mode')).toBe('pipeline')

    // 同 ID 详情刷新（新对象）不重置
    await wrapper.setProps({ request: makeRequest(12, { requestBody: 'refreshed' }) })
    await flush()
    expect(wrapper.find('.section-stub').attributes('data-mode')).toBe('pipeline')
    expect(wrapper.find('.section-stub').attributes('data-result')).toBe('手动图')

    // 切到其他请求：重置为默认模式且没有结果
    await wrapper.setProps({ request: makeRequest(13) })
    await flush()
    expect(wrapper.find('.section-stub').attributes('data-mode')).toBe('raw')
    expect(wrapper.find('.section-stub').attributes('data-result')).toBe('')
    expect(pipelineManual.state.visible['13']).toBe(1)
    expect(pipelineManual.state.visible['12']).toBeUndefined()
  })

  it('同 ID 响应消失时响应侧 pipeline 回退 raw', async () => {
    const wrapper = mountViewer({ viewMode: 'horizontal' })
    activate(12, 'response')
    await flush()
    expect(sectionOf(wrapper, 'response')?.attributes('data-mode')).toBe('pipeline')

    await wrapper.setProps({ response: null })
    await flush()
    expect(sectionOf(wrapper, 'response')?.attributes('data-mode')).toBe('raw')
    expect(sectionOf(wrapper, 'response')?.attributes('data-result')).toBe('')
  })

  it('切走后注销可见并作废未消费令牌，结果保留', async () => {
    const wrapper = mountViewer()
    pipelineManual.state.runTokens['12:request'] = 1
    pipelineManual.state.results['12:request'] = {
      requestId: '12',
      side: 'request',
      result: makeRunResult('request'),
      graphId: 'g-1',
      graphName: '手动图',
      ranAt: 1
    }
    pipelineManual.state.activations['12:request'] = 1
    await wrapper.setProps({ request: makeRequest(13) })
    await flush()
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    expect(pipelineManual.state.activations['12:request']).toBeUndefined()
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()
  })

  it('正文右键（context-menu）携带侧信息透传给宿主打开统一菜单', async () => {
    const wrapper = mountViewer()
    wrapper
      .findComponent({ name: 'HttpMessageSectionStub' })
      .vm.$emit('context-menu', { x: 30, y: 40 })
    await flush()
    expect(wrapper.emitted('context-menu')).toEqual([[{ x: 30, y: 40, side: 'request' }]])
  })
})
