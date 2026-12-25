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

const ViewerStub = {
  name: 'GHttpMessageViewer',
  props: [
    'request', 'response', 'requestMeta', 'responseMeta', 'layout',
    'requestView', 'responseView', 'activeTab',
    'editableRequest', 'editableResponse', 'extraViewsByKind',
    'fontSettings', 'sendTargetsByKind', 'contextMenu',
    'emptyRequest', 'emptyResponse', 'renderServices',
    'keepAlive', 'exportDownload', 'maxUndoSteps'
  ],
  emits: [
    'update:requestView', 'update:responseView', 'update:activeTab',
    'update:request', 'update:response', 'send-to', 'export',
    'context-menu', 'open-font-settings'
  ],
  computed: {
    extraReq(): string {
      const kind = (this as any).extraViewsByKind
      return kind && kind.request ? kind.request.map((v: any) => v.id).join(',') : ''
    },
    extraResp(): string {
      const kind = (this as any).extraViewsByKind
      return kind && kind.response ? kind.response.map((v: any) => v.id).join(',') : ''
    },
    targetsReq(): string {
      const byKind = (this as any).sendTargetsByKind
      return byKind && byKind.request ? byKind.request.map((t: any) => t.id).join(',') : ''
    },
    targetsResp(): string {
      const byKind = (this as any).sendTargetsByKind
      return byKind && byKind.response ? byKind.response.map((t: any) => t.id).join(',') : ''
    },
    requestContent(): string {
      const req = (this as any).request
      return req ? String(req.content) : ''
    },
    responseContent(): string {
      const resp = (this as any).response
      return resp ? String(resp.content) : ''
    },
    reqBytes(): number {
      const req = (this as any).request
      return req && req.bytes ? req.bytes.length : 0
    },
    badges(): string {
      const meta = (this as any).requestMeta
      return meta && meta.badges ? meta.badges.join(',') : ''
    },
    status(): string {
      const meta = (this as any).responseMeta
      return meta ? String(meta.status ?? '') : ''
    }
  },
  template:
    '<div class="viewer-stub" :data-layout="layout" :data-active="activeTab" :data-rv="requestView" :data-resp-v="responseView" :data-req="requestContent" :data-resp="responseContent" :data-req-bytes="reqBytes" :data-extra-req="extraReq" :data-extra-resp="extraResp" :data-targets-req="targetsReq" :data-targets-resp="targetsResp" :data-context="contextMenu" :data-editable-req="String(editableRequest)" :data-editable-resp="String(editableResponse)" :data-badges="badges" :data-status="status" :data-keep-alive="String(keepAlive)"><slot name="banner-request" /><slot name="banner-response" /></div>'
}

const stubs = { teleport: true, GHttpMessageViewer: ViewerStub }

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
    global: { stubs },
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

type W = ReturnType<typeof mountViewer>
const viewer = (wrapper: W) => wrapper.get('.viewer-stub')
const viewerVm = (wrapper: W) => wrapper.findComponent({ name: 'GHttpMessageViewer' })

describe('HttpMessageViewer 手动流水线集成与适配', () => {
  beforeEach(() => {
    pipelineManual.resetForTests()
  })

  it('按当前请求侧下发 ephemeral 结果；未开启 allowManualPipeline 时不读取、不登记可见', async () => {
    seedResult(12, 'request', '请求侧图')
    seedResult(12, 'response', '响应侧图')

    const open = mountViewer({ viewMode: 'horizontal' })
    await flush()
    expect(viewer(open).attributes('data-extra-req')).toContain('pipeline')
    expect(viewer(open).attributes('data-extra-resp')).toContain('pipeline')
    expect(viewer(open).attributes('data-targets-req')).toContain('decoder')
    expect(pipelineManual.state.visible['12']).toBe(1)
    open.unmount()
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()

    const closed = mountViewer({ viewMode: 'horizontal', allowManualPipeline: false })
    await flush()
    expect(viewer(closed).attributes('data-extra-req')).toBe('')
    expect(viewer(closed).attributes('data-extra-resp')).toBe('')
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    closed.unmount()
  })

  it('激活令牌：响应侧运行成功切到响应页签并选中 pipeline；消费后清除', async () => {
    const wrapper = mountViewer()
    expect(pipelineManual.state.visible['12']).toBe(1)
    viewerVm(wrapper).vm.$emit('update:requestView', 'pipeline')
    await flush()

    activate(12, 'response')
    await flush()
    expect(viewer(wrapper).attributes('data-active')).toBe('response')
    expect(viewer(wrapper).attributes('data-resp-v')).toBe('pipeline')
    expect(viewer(wrapper).attributes('data-resp')).toContain('plain')
    expect(pipelineManual.state.activations['12:response']).toBeUndefined()
  })

  it('激活令牌：分栏布局下对应侧直接切到 pipeline', async () => {
    const wrapper = mountViewer({ viewMode: 'horizontal' })
    activate(12, 'request')
    await flush()
    expect(viewer(wrapper).attributes('data-layout')).toBe('horizontal')
    expect(viewer(wrapper).attributes('data-rv')).toBe('pipeline')
    expect(viewer(wrapper).attributes('data-req')).toContain('plain')
  })

  it('运行完成时已无可见查看器则不写令牌；挂载时不自动切换', async () => {
    const wrapper = mountViewer()
    wrapper.unmount()
    seedResult(12, 'request')
    const again = mountViewer()
    await flush()
    expect(viewer(again).attributes('data-rv')).toBe('raw')
    expect(viewer(again).attributes('data-extra-req')).toContain('pipeline')
  })

  it('切请求 ID 重置当前模式；同 ID 详情刷新不重置 pipeline 模式与额外页签', async () => {
    const wrapper = mountViewer()
    activate(12, 'request')
    await flush()
    expect(viewer(wrapper).attributes('data-rv')).toBe('pipeline')

    await wrapper.setProps({ request: makeRequest(12, { requestBody: 'refreshed' }) })
    await flush()
    expect(viewer(wrapper).attributes('data-rv')).toBe('pipeline')
    expect(viewer(wrapper).attributes('data-extra-req')).toContain('pipeline')

    await wrapper.setProps({ request: makeRequest(13) })
    await flush()
    expect(viewer(wrapper).attributes('data-rv')).toBe('raw')
    expect(viewer(wrapper).attributes('data-extra-req')).toBe('')
    expect(pipelineManual.state.visible['13']).toBe(1)
    expect(pipelineManual.state.visible['12']).toBeUndefined()
  })

  it('同 ID 响应消失时响应侧 pipeline 回退 raw', async () => {
    const wrapper = mountViewer({ viewMode: 'horizontal' })
    activate(12, 'response')
    await flush()
    expect(viewer(wrapper).attributes('data-resp-v')).toBe('pipeline')

    await wrapper.setProps({ response: null })
    await flush()
    expect(viewer(wrapper).attributes('data-resp-v')).toBe('raw')
    expect(viewer(wrapper).attributes('data-extra-resp')).toBe('')
  })

  it('切走后注销可见并作废未消费令牌，结果保留', async () => {
    const wrapper = mountViewer()
    seedResult(12, 'request')
    pipelineManual.state.activations['12:request'] = 1
    await wrapper.setProps({ request: makeRequest(13) })
    await flush()
    expect(pipelineManual.state.visible['12']).toBeUndefined()
    expect(pipelineManual.state.activations['12:request']).toBeUndefined()
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()
  })
})
