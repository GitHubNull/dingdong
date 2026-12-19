/**
 * 流水线实时轨迹类型：后端 `pipeline:trace` 事件载荷（轻量，不含 body/vars/headers）。
 */

import type { HookPoint, PipelineEdgeTrace, PipelineNodeKind } from './pipelineTypes'

export interface PipelineTraceNode {
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind | ''
  active: boolean
  ok: boolean
  skipped: boolean
  error: string | null
  ports: number[]
  framesIn: number
  framesOut: number
  dropped: number
  durationMs: number
  atMs: number
}

export interface PipelineTracePayload {
  source: 'live'
  runSeq: number
  at: number
  graphId: string
  graphName: string
  hook: HookPoint
  direction: 'request' | 'response'
  applied: boolean
  durationMs: number
  droppedRuns: number
  truncated: boolean
  nodes: PipelineTraceNode[]
  edges: PipelineEdgeTrace[]
  failedNodeId: string | null
}
