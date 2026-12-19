// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import type { PipelineTestRunResult, PipelineStep } from '@/services/api/pipelineTypes'
import type { PipelineTracePayload } from '@/services/api/pipelineTraceTypes'
import { apiService } from '@/services/api'
import { edgePulseKey, pipelineTrace } from './pipelineTrace'

function step(nodeId: string, atMs: number, ok = true): PipelineStep {
  return {
    nodeId,
    nodeName: nodeId,
    kind: 'encode',
    ok,
    skipped: false,
    error: ok ? null : 'boom',
    durationMs: 1,
    active: true,
    ports: [0],
    atMs,
    direction: 'request',
    method: 'GET',
    url: 'http://a.test/',
    statusCode: 0,
    headers: {},
    bodyBase64: '',
    vars: {}
  }
}

function result(steps: PipelineStep[]): PipelineTestRunResult {
  return {
    applied: true,
    direction: 'request',
    method: 'GET',
    url: 'http://a.test/',
    statusCode: 0,
    headers: {},
    bodyBase64: '',
    vars: {},
    outcomes: [],
    steps,
    edges: [
      { from: 'n1', to: 'n2', fromPort: 0, frames: 1 },
      { from: 'n2', to: 'n3', fromPort: 0, frames: 1 }
    ],
    durationMs: 10,
    traceVersion: 1
  }
}

describe('pipelineTrace', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    pipelineTrace.clear()
  })

  afterEach(() => {
    pipelineTrace.clear()
    vi.useRealTimers()
  })

  it('试算回放按 atMs 依次点亮节点与出边', () => {
    pipelineTrace.playTestOrInject('test', 'g1', result([step('n1', 0), step('n2', 100)]))
    expect(pipelineTrace.nodePulses.has('n1')).toBe(true)
    expect(pipelineTrace.edgePulses.has(edgePulseKey('n1', 0, 'n2'))).toBe(true)
    expect(pipelineTrace.nodePulses.has('n2')).toBe(false)
    vi.advanceTimersByTime(170)
    expect(pipelineTrace.nodePulses.has('n2')).toBe(true)
    expect(pipelineTrace.edgePulses.has(edgePulseKey('n2', 0, 'n3'))).toBe(true)
    // 脉冲 1400ms 后清除
    vi.advanceTimersByTime(1600)
    expect(pipelineTrace.nodePulses.size).toBe(0)
    expect(pipelineTrace.edgePulses.size).toBe(0)
  })

  it('0ms 完成的链路按 160ms 间隔逐跳推进', () => {
    pipelineTrace.playTestOrInject('test', 'g1', result([step('n1', 0), step('n2', 0), step('n3', 0)]))
    expect(pipelineTrace.nodePulses.has('n1')).toBe(true)
    expect(pipelineTrace.nodePulses.has('n2')).toBe(false)
    expect(pipelineTrace.nodePulses.has('n3')).toBe(false)
    vi.advanceTimersByTime(160)
    expect(pipelineTrace.nodePulses.has('n2')).toBe(true)
    expect(pipelineTrace.edgePulses.has(edgePulseKey('n2', 0, 'n3'))).toBe(true)
    expect(pipelineTrace.nodePulses.has('n3')).toBe(false)
    vi.advanceTimersByTime(160)
    expect(pipelineTrace.nodePulses.has('n3')).toBe(true)
  })

  it('超 30 步一次性整体点亮', () => {
    const steps = Array.from({ length: 31 }, (_, index) => step(`n${index}`, index * 100))
    pipelineTrace.playTestOrInject('test', 'g1', result(steps))
    expect(pipelineTrace.nodePulses.size).toBe(31)
  })

  it('新运行抢占旧播放', () => {
    pipelineTrace.playTestOrInject('test', 'g1', result([step('n1', 0), step('n2', 100)]))
    pipelineTrace.playTestOrInject('test', 'g1', result([step('n9', 50)]))
    vi.advanceTimersByTime(120)
    expect(pipelineTrace.nodePulses.has('n2')).toBe(false)
    expect(pipelineTrace.nodePulses.has('n9')).toBe(true)
  })

  it('实时轨迹 350ms 限流且失败节点标红', () => {
    const payload: PipelineTracePayload = {
      source: 'live',
      runSeq: 1,
      at: Date.now(),
      graphId: 'g1',
      graphName: 'g',
      hook: 'preSend',
      direction: 'request',
      applied: true,
      durationMs: 5,
      droppedRuns: 0,
      truncated: false,
      nodes: [
        {
          nodeId: 'n1',
          nodeName: 'n1',
          kind: 'encode',
          active: true,
          ok: false,
          skipped: false,
          error: 'x',
          ports: [0],
          framesIn: 1,
          framesOut: 1,
          dropped: 0,
          durationMs: 1,
          atMs: 0
        }
      ],
      edges: [{ from: 'n1', to: 'n2', fromPort: 0, frames: 1 }],
      failedNodeId: 'n1'
    }
    pipelineTrace.pushLive(payload)
    expect(pipelineTrace.edgePulses.get(edgePulseKey('n1', 0, 'n2'))?.error).toBe(true)
    expect(pipelineTrace.nodePulses.get('n1')?.error).toBe(true)
    const edgeSeq = pipelineTrace.edgePulses.get(edgePulseKey('n1', 0, 'n2'))?.seq
    // 限流：立即第二次推送被忽略
    pipelineTrace.pushLive({ ...payload, runSeq: 2 })
    expect(pipelineTrace.edgePulses.get(edgePulseKey('n1', 0, 'n2'))?.seq).toBe(edgeSeq)
  })

  it('持续实时流量复用同一 seq 并延长存活时间', () => {
    vi.setSystemTime(Date.now() + 10_000)
    const payload: PipelineTracePayload = {
      source: 'live',
      runSeq: 1,
      at: Date.now(),
      graphId: 'g1',
      graphName: 'g',
      hook: 'preSend',
      direction: 'request',
      applied: true,
      durationMs: 1,
      droppedRuns: 0,
      truncated: false,
      nodes: [],
      edges: [{ from: 'n1', to: 'n2', fromPort: 0, frames: 1 }],
      failedNodeId: null
    }
    const key = edgePulseKey('n1', 0, 'n2')
    pipelineTrace.pushLive(payload)
    const seq = pipelineTrace.edgePulses.get(key)?.seq
    vi.advanceTimersByTime(400)
    pipelineTrace.pushLive({ ...payload, runSeq: 2 })
    expect(pipelineTrace.edgePulses.get(key)?.seq).toBe(seq)
    vi.advanceTimersByTime(900)
    expect(pipelineTrace.edgePulses.has(key)).toBe(true)
    vi.advanceTimersByTime(400)
    expect(pipelineTrace.edgePulses.has(key)).toBe(false)
  })

  it('实时轨迹开关状态写入 store，失败时保持原状态', async () => {
    const spy = vi.spyOn(apiService, 'pipelineSetTrace').mockResolvedValueOnce(true)
    expect(await pipelineTrace.setLiveEnabled(true)).toBe(true)
    expect(pipelineTrace.state.liveEnabled).toBe(true)
    spy.mockRejectedValueOnce(new Error('ipc down'))
    expect(await pipelineTrace.setLiveEnabled(false)).toBe(true)
    expect(pipelineTrace.state.liveEnabled).toBe(true)
    spy.mockResolvedValueOnce(false)
    await pipelineTrace.setLiveEnabled(false)
    expect(pipelineTrace.state.liveEnabled).toBe(false)
    spy.mockRestore()
  })
})
