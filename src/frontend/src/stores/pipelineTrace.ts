/**
 * 流水线连线流动画状态机：试算/注入按步骤时序（0ms 步骤至少间隔 160ms）逐跳点亮节点与出边；
 * 实时轨迹整体脉冲（350ms 限流，持续流量复用同一动画仅续期）；切图/卸载清空；新运行抢占旧播放。
 */

import { reactive } from 'vue'

import { apiService } from '@/services/api'
import type { PipelineTestRunResult } from '@/services/api/pipelineTypes'
import type { PipelineTracePayload } from '@/services/api/pipelineTraceTypes'

export type TraceSource = 'test' | 'inject' | 'live'

export interface Pulse {
  seq: number
  source: TraceSource
  error: boolean
}

export const TRACE_PULSE_MS: Record<TraceSource, number> = {
  test: 1400,
  inject: 1400,
  live: 1200
}
const PULSE_TEST_MS = TRACE_PULSE_MS.test
const PULSE_LIVE_MS = TRACE_PULSE_MS.live
const LIVE_RATE_LIMIT_MS = 350
const MIN_STEP_STAGGER_MS = 160
const MAX_SEQUENTIAL_STEPS = 30
const MAX_SEQUENTIAL_MS = 3000

const edgePulses = reactive(new Map<string, Pulse>())
const nodePulses = reactive(new Map<string, Pulse>())
const state = reactive({ liveEnabled: false, liveUpdating: false })
const edgeExpiry = new Map<string, ReturnType<typeof setTimeout>>()
const nodeExpiry = new Map<string, ReturnType<typeof setTimeout>>()
let pulseSeq = 0
let playToken = 0
let lastLiveAt = 0
let subscribed = false
const timers = new Set<ReturnType<typeof setTimeout>>()

export function edgePulseKey(from: string, fromPort: number, to: string): string {
  return `${from}|${fromPort}|${to}`
}

function schedule(fn: () => void, delay: number): void {
  const timer = setTimeout(() => {
    timers.delete(timer)
    fn()
  }, delay)
  timers.add(timer)
}

function upsertPulse(
  map: Map<string, Pulse>,
  expiry: Map<string, ReturnType<typeof setTimeout>>,
  key: string,
  source: TraceSource,
  error: boolean,
  durationMs: number
): void {
  const existing = map.get(key)
  if (!existing || existing.source !== source || existing.error !== error) {
    pulseSeq += 1
    map.set(key, { seq: pulseSeq, source, error })
  }
  const seq = map.get(key)!.seq
  const previous = expiry.get(key)
  if (previous) {
    clearTimeout(previous)
    timers.delete(previous)
  }
  const timer = setTimeout(() => {
    timers.delete(timer)
    expiry.delete(key)
    if (map.get(key)?.seq === seq) map.delete(key)
  }, durationMs)
  expiry.set(key, timer)
  timers.add(timer)
}

function pulseEdge(key: string, source: TraceSource, error: boolean, durationMs: number): void {
  upsertPulse(edgePulses, edgeExpiry, key, source, error, durationMs)
}

function pulseNode(id: string, source: TraceSource, error: boolean, durationMs: number): void {
  upsertPulse(nodePulses, nodeExpiry, id, source, error, durationMs)
}

function clearAll(): void {
  playToken += 1
  lastLiveAt = 0
  for (const timer of timers) clearTimeout(timer)
  timers.clear()
  edgeExpiry.clear()
  nodeExpiry.clear()
  edgePulses.clear()
  nodePulses.clear()
}

/** 试算/注入回放：按 atMs 依次点亮（同步完成的步骤按最小间隔逐跳推进）；超限时整体点亮。 */
function playTestOrInject(source: TraceSource, _graphId: string, result: PipelineTestRunResult): void {
  clearAll()
  const token = playToken
  const edges = result.edges ?? []
  const steps = result.steps.filter((step) => step.active !== false)
  const pulseAll = (): void => {
    for (const step of steps) {
      pulseNode(step.nodeId, source, !step.ok, PULSE_TEST_MS)
    }
    for (const edge of edges) {
      const failed = steps.some((step) => step.nodeId === edge.from && !step.ok)
      pulseEdge(edgePulseKey(edge.from, edge.fromPort, edge.to), source, failed, PULSE_TEST_MS)
    }
  }
  const total = steps.length
  const span = steps.length ? (steps[steps.length - 1].atMs ?? 0) : 0
  if (total > MAX_SEQUENTIAL_STEPS || span + total * MIN_STEP_STAGGER_MS > MAX_SEQUENTIAL_MS) {
    pulseAll()
    return
  }
  let cursor = -MIN_STEP_STAGGER_MS
  for (const step of steps) {
    const at = Math.max(0, step.atMs ?? 0, cursor + MIN_STEP_STAGGER_MS)
    cursor = at
    const fire = (): void => {
      if (token !== playToken) return
      const failed = !step.ok
      pulseNode(step.nodeId, source, failed, PULSE_TEST_MS)
      for (const edge of edges) {
        if (edge.from !== step.nodeId) continue
        pulseEdge(edgePulseKey(edge.from, edge.fromPort, edge.to), source, failed, PULSE_TEST_MS)
      }
    }
    if (at <= 0) fire()
    else schedule(fire, at)
  }
}

/** 实时轨迹：350ms 限流，全部激活边同时脉冲，失败节点标红。 */
function pushLive(payload: PipelineTracePayload): void {
  const now = Date.now()
  if (now - lastLiveAt < LIVE_RATE_LIMIT_MS) return
  lastLiveAt = now
  for (const edge of payload.edges) {
    if (edge.frames <= 0) continue
    pulseEdge(
      edgePulseKey(edge.from, edge.fromPort, edge.to),
      'live',
      payload.failedNodeId === edge.from,
      PULSE_LIVE_MS
    )
  }
  for (const node of payload.nodes) {
    if (!node.active) continue
    pulseNode(node.nodeId, 'live', !node.ok, PULSE_LIVE_MS)
  }
}

async function setLiveEnabled(enabled: boolean): Promise<boolean> {
  if (state.liveUpdating) return state.liveEnabled
  state.liveUpdating = true
  try {
    state.liveEnabled = await apiService.pipelineSetTrace(enabled)
  } catch {
    // 保持原状态
  } finally {
    state.liveUpdating = false
  }
  return state.liveEnabled
}

function start(): void {
  if (subscribed) return
  subscribed = true
  apiService.onPipelineTrace((payload) => pushLive(payload))
}

export const pipelineTrace = {
  edgePulses,
  nodePulses,
  state,
  playTestOrInject,
  pushLive,
  clear: clearAll,
  setLiveEnabled,
  start
}
