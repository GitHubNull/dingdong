import { beforeEach, describe, expect, it, vi } from 'vitest'

import { defaultNode, defaultPipelineConfig } from '@/services/api/pipelineTypes'
import type {
  PipelineDebugPayload,
  PipelineGraph,
  PipelineStep,
  PipelineTestRunResult
} from '@/services/api/pipelineTypes'

const mocks = vi.hoisted(() => ({
  onPipelineDebug: vi.fn()
}))

vi.mock('@/services/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services/api')>()
  return {
    ...original,
    apiService: { onPipelineDebug: mocks.onPipelineDebug }
  }
})

vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
}))

import { decodeDebugBody, pipelineDebugStore } from '@/stores/pipelineDebug'
import { pipelineStore } from '@/stores/pipeline'

function graph(): PipelineGraph {
  return {
    id: 'g1',
    name: '解密图',
    hook: 'preDisplay',
    direction: 'response',
    enabled: true,
    nodes: [],
    edges: []
  }
}

function step(overrides: Partial<PipelineStep> = {}): PipelineStep {
  return {
    nodeId: 'n1',
    nodeName: '解码',
    kind: 'decode',
    ok: true,
    skipped: false,
    error: null,
    durationMs: 3,
    direction: 'response',
    method: 'POST',
    url: 'http://example.test/api',
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    bodyBase64: btoa('{"secret":"x"}'),
    vars: { token: 'abc' },
    ...overrides
  }
}

function runResult(steps: PipelineStep[], overrides: Partial<PipelineTestRunResult> = {}): PipelineTestRunResult {
  return {
    applied: true,
    direction: 'response',
    method: 'POST',
    url: 'http://example.test/api',
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    bodyBase64: btoa('final-body'),
    vars: { token: 'abc' },
    outcomes: [],
    steps,
    ...overrides
  }
}

function livePayload(overrides: Partial<PipelineDebugPayload> = {}): PipelineDebugPayload {
  return {
    source: 'live',
    graphId: 'g1',
    graphName: '解密图',
    hook: 'preDisplay',
    nodeId: 'n9',
    nodeName: '探针',
    kind: 'debug',
    label: '线上响应',
    output: 'body',
    ok: true,
    skipped: false,
    error: null,
    durationMs: 1,
    applied: true,
    message: {
      direction: 'response',
      method: 'GET',
      url: 'https://live.example/x',
      statusCode: 201,
      headers: {},
      bodyBase64: btoa('live-body')
    },
    vars: {},
    timestamp: 1700000000000,
    ...overrides
  }
}

describe('pipelineDebugStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pipelineDebugStore.clear()
    pipelineDebugStore.filterScope.value = 'all'
    pipelineDebugStore.search.value = ''
    pipelineStore.config.value = defaultPipelineConfig()
    pipelineStore.selectedGraphId.value = ''
    pipelineStore.selectedNodeId.value = ''
  })

  it('pushRun 为每个节点步骤与最终输出生成编号条目', () => {
    pipelineDebugStore.pushRun('test', graph(), runResult([step(), step({ nodeId: 'n2', nodeName: '', durationMs: 5 })]))
    const entries = pipelineDebugStore.entries.value
    expect(entries.map((entry) => entry.id)).toEqual([1, 2, 3])
    expect(entries[0]).toMatchObject({ source: 'test', nodeName: '解码', final: false, ok: true })
    expect(entries[1].nodeName).toBe('解码')
    expect(entries[2]).toMatchObject({
      source: 'test',
      final: true,
      nodeId: '',
      nodeName: '解密图',
      durationMs: 8,
      ok: true
    })
    expect(decodeDebugBody(entries[2].message.bodyBase64)).toBe('final-body')
  })

  it('pushRun 在图无名称时回退 graphId', () => {
    const g = graph()
    g.name = ''
    pipelineDebugStore.pushRun('inject', g, runResult([step()]))
    expect(pipelineDebugStore.entries.value[1].nodeName).toBe('g1')
  })

  it('pushLive 追加真实流量调试条目', () => {
    pipelineDebugStore.pushLive(livePayload())
    const entry = pipelineDebugStore.entries.value[0]
    expect(entry).toMatchObject({
      id: 1,
      source: 'live',
      label: '线上响应',
      output: 'body',
      final: false,
      nodeId: 'n9'
    })
  })

  it('filteredEntries 按作用域与搜索过滤', () => {
    pipelineStore.config.value.graphs.push(...[graph()])
    pipelineStore.selectedGraphId.value = 'g1'
    pipelineStore.selectedNodeId.value = 'n1'
    pipelineDebugStore.pushRun('test', graph(), runResult([step()]))
    pipelineDebugStore.pushRun('test', graph(), runResult([
      step({ nodeId: 'n2', nodeName: '加密', url: 'http://example.test/other' })
    ]))
    pipelineDebugStore.filterScope.value = 'selected'
    expect(pipelineDebugStore.filteredEntries.value.every((entry) => entry.nodeId === 'n1')).toBe(true)
    pipelineDebugStore.filterScope.value = 'all'
    pipelineDebugStore.search.value = 'other'
    const matched = pipelineDebugStore.filteredEntries.value
    expect(matched).toHaveLength(1)
    expect(matched[0].nodeId).toBe('n2')
    pipelineDebugStore.search.value = '不存在的关键词'
    expect(pipelineDebugStore.filteredEntries.value).toHaveLength(0)
  })

  it('activate 切换展开并联动选中图与节点', () => {
    const g = graph()
    g.nodes.push({ ...defaultNode('debug'), id: 'n9', name: '探针' })
    pipelineStore.config.value.graphs.push(g)
    pipelineStore.selectedGraphId.value = 'g1'
    pipelineDebugStore.pushLive(livePayload())
    const entry = pipelineDebugStore.entries.value[0]
    pipelineDebugStore.activate(entry)
    expect(pipelineDebugStore.expandedId.value).toBe(entry.id)
    expect(pipelineStore.selectedNodeId.value).toBe('n9')
    pipelineDebugStore.activate(entry)
    expect(pipelineDebugStore.expandedId.value).toBeNull()
  })

  it('条目数超过上限时裁剪最早记录', () => {
    for (let i = 0; i < 305; i += 1) {
      pipelineDebugStore.pushLive(livePayload({ timestamp: 1700000000000 + i }))
    }
    const entries = pipelineDebugStore.entries.value
    expect(entries).toHaveLength(300)
    expect(entries[0].id).toBe(6)
    expect(entries[299].id).toBe(305)
  })

  it('clear 清空条目并将编号归零', () => {
    pipelineDebugStore.pushLive(livePayload())
    pipelineDebugStore.toggleExpand(pipelineDebugStore.entries.value[0])
    pipelineDebugStore.clear()
    expect(pipelineDebugStore.entries.value).toHaveLength(0)
    expect(pipelineDebugStore.expandedId.value).toBeNull()
    pipelineDebugStore.pushLive(livePayload())
    expect(pipelineDebugStore.entries.value[0].id).toBe(1)
  })

  it('start 只订阅一次 pipeline:debug 事件', () => {
    const handlers: Array<(_payload: PipelineDebugPayload) => void> = []
    mocks.onPipelineDebug.mockImplementation((cb: (payload: PipelineDebugPayload) => void) => {
      handlers.push(cb)
      return () => {}
    })
    pipelineDebugStore.start()
    pipelineDebugStore.start()
    expect(mocks.onPipelineDebug).toHaveBeenCalledTimes(1)
    expect(handlers).toHaveLength(1)
    handlers[0](livePayload())
    expect(pipelineDebugStore.entries.value).toHaveLength(1)
    expect(pipelineDebugStore.entries.value[0].source).toBe('live')
  })

  it('decodeDebugBody 解码 base64 且空值返回空串', () => {
    expect(decodeDebugBody('')).toBe('')
    expect(decodeDebugBody(btoa('hello'))).toBe('hello')
  })
})
