/**
 * 流水线调试记录：试算/注入触发/真实流量 listenLive 节点的编号输出条目（#1、#2…）。
 * 仅保留内存，上限 300 条；支持作用域过滤、搜索、清空与点击联动画布节点。
 */

import { computed, ref } from 'vue'

import { apiService } from '@/services/api'
import { i18n } from '@/i18n'
import {
  newId,
  type HookPoint,
  type PipelineDebugMessage,
  type PipelineDebugPayload,
  type PipelineDebugSource,
  type PipelineGraph,
  type PipelineNodeKind,
  type PipelineTestRunResult
} from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'

export const PIPELINE_DEBUG_LIMIT = 300

export type PipelineDebugScope = 'all' | 'selected' | 'currentGraph'

export interface PipelineDebugEntry {
  id: number
  runId: string
  source: PipelineDebugSource
  graphId: string
  graphName: string
  hook: HookPoint
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind | null
  label: string
  output: string
  ok: boolean
  skipped: boolean
  error: string | null
  durationMs: number
  timestamp: number
  final: boolean
  message: PipelineDebugMessage
  vars: Record<string, string>
}

const entries = ref<PipelineDebugEntry[]>([])
const filterScope = ref<PipelineDebugScope>('all')
const search = ref('')
const expandedId = ref<number | null>(null)
let seq = 0
let subscribed = false

function append(entry: Omit<PipelineDebugEntry, 'id'>): PipelineDebugEntry {
  seq += 1
  const full: PipelineDebugEntry = { ...entry, id: seq }
  entries.value.push(full)
  if (entries.value.length > PIPELINE_DEBUG_LIMIT) {
    entries.value.splice(0, entries.value.length - PIPELINE_DEBUG_LIMIT)
  }
  return full
}

function displayName(name: string, kind: PipelineNodeKind | null, fallback: string): string {
  if (name) return name
  if (kind) return i18n.global.t(`pipeline.node.kinds.${kind}`)
  return fallback
}

function pushRun(source: 'test' | 'inject', graph: PipelineGraph, result: PipelineTestRunResult): void {
  const runId = newId()
  const timestamp = Date.now()
  const graphName = graph.name || graph.id
  for (const step of result.steps) {
    append({
      runId,
      source,
      graphId: graph.id,
      graphName,
      hook: graph.hook,
      nodeId: step.nodeId,
      nodeName: displayName(step.nodeName, step.kind, step.nodeId),
      kind: step.kind,
      label: '',
      output: 'all',
      ok: step.ok,
      skipped: step.skipped,
      error: step.error,
      durationMs: step.durationMs,
      timestamp,
      final: false,
      message: {
        direction: step.direction,
        method: step.method,
        url: step.url,
        statusCode: step.statusCode,
        headers: step.headers,
        bodyBase64: step.bodyBase64
      },
      vars: step.vars
    })
  }
  const totalMs = result.steps.reduce((sum, step) => sum + step.durationMs, 0)
  append({
    runId,
    source,
    graphId: graph.id,
    graphName,
    hook: graph.hook,
    nodeId: '',
    nodeName: graphName,
    kind: null,
    label: '',
    output: 'all',
    ok: result.applied,
    skipped: false,
    error: null,
    durationMs: totalMs,
    timestamp,
    final: true,
    message: {
      direction: result.direction,
      method: result.method,
      url: result.url,
      statusCode: result.statusCode,
      headers: result.headers,
      bodyBase64: result.bodyBase64
    },
    vars: result.vars
  })
}

function pushLive(payload: PipelineDebugPayload): void {
  append({
    runId: `live-${payload.graphId}-${payload.timestamp}`,
    source: 'live',
    graphId: payload.graphId,
    graphName: payload.graphName,
    hook: payload.hook,
    nodeId: payload.nodeId,
    nodeName: displayName(payload.nodeName, payload.kind, payload.nodeId),
    kind: payload.kind,
    label: payload.label,
    output: payload.output || 'all',
    ok: payload.ok,
    skipped: payload.skipped,
    error: payload.error,
    durationMs: payload.durationMs,
    timestamp: payload.timestamp,
    final: false,
    message: payload.message,
    vars: payload.vars
  })
}

function start(): void {
  if (subscribed) return
  subscribed = true
  apiService.onPipelineDebug((payload) => pushLive(payload))
}

function clear(): void {
  entries.value = []
  expandedId.value = null
  seq = 0
}

function toggleExpand(entry: PipelineDebugEntry): void {
  expandedId.value = expandedId.value === entry.id ? null : entry.id
}

function activate(entry: PipelineDebugEntry): void {
  if (entry.graphId && pipelineStore.config.value.graphs.some((graph) => graph.id === entry.graphId)) {
    if (pipelineStore.selectedGraphId.value !== entry.graphId) pipelineStore.selectGraph(entry.graphId)
  }
  if (entry.nodeId) pipelineStore.selectNode(entry.nodeId)
  toggleExpand(entry)
}

export function decodeDebugBody(base64: string): string {
  if (!base64) return ''
  try {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  } catch {
    return base64
  }
}

function matchesQuery(entry: PipelineDebugEntry, query: string): boolean {
  const fields = [
    entry.nodeName,
    entry.label,
    entry.kind ?? '',
    entry.graphName,
    entry.error ?? '',
    entry.message.method,
    entry.message.url,
    String(entry.message.statusCode),
    ...Object.keys(entry.vars),
    ...Object.values(entry.vars),
    decodeDebugBody(entry.message.bodyBase64).slice(0, 4000)
  ]
  return fields.some((field) => field.toLowerCase().includes(query))
}

const filteredEntries = computed(() => {
  const scope = filterScope.value
  const selectedNode = pipelineStore.selectedNodeId.value
  const currentGraph = pipelineStore.selectedGraphId.value
  const query = search.value.trim().toLowerCase()
  return entries.value.filter((entry) => {
    if (scope === 'selected' && (!selectedNode || entry.nodeId !== selectedNode)) return false
    if (scope === 'currentGraph' && entry.graphId !== currentGraph) return false
    if (!query) return true
    return matchesQuery(entry, query)
  })
})

export const pipelineDebugStore = {
  entries,
  filterScope,
  search,
  expandedId,
  filteredEntries,
  start,
  pushRun,
  pushLive,
  clear,
  toggleExpand,
  activate
}
