/**
 * 流水线通信层类型：与后端 pipeline/model.rs 的 serde camelCase 形状对齐。
 * 配置整份经泛型 get/save_scoped_settings（kind=pipeline）读写；
 * 校验/试算/脚本编译/Go 探测走 4 个专用命令。
 */

export type HookPoint = 'preSend' | 'postSend' | 'postReceive' | 'preDisplay' | 'postDisplay' | 'manual'
export type LifecycleHook = Exclude<HookPoint, 'manual'>
export type PipelineDirection = 'request' | 'response' | 'both'
import type { PipelineNodeKind } from './pipelineNodeKinds'

export type { PipelineNodeKind } from './pipelineNodeKinds'
export { NODE_KINDS } from './pipelineNodeKinds'
export {
  newId,
  defaultNode,
  defaultGraph,
  defaultScript,
  DEFAULT_SCRIPT_SOURCE,
  DEFAULT_FUNCTION_SOURCE
} from './pipelineNodeDefaults'

export interface PipelineNodePosition {
  x: number
  y: number
}

export interface PipelineNode {
  id: string
  kind: PipelineNodeKind
  name: string
  enabled: boolean
  params: Record<string, unknown>
  position?: PipelineNodePosition | null
  /** 节点备注（随图导出；画布悬浮可见、检视面板可编辑）。 */
  comment?: string
}

export interface PipelineEdge {
  from: string
  to: string
  /** 来源节点输出端口（缺省 0；0 不序列化，旧图逐字节兼容）。 */
  fromPort?: number
}

export interface PipelineGraph {
  id: string
  name: string
  hook: HookPoint
  direction: PipelineDirection
  enabled: boolean
  nodes: PipelineNode[]
  edges: PipelineEdge[]
}

export interface PipelineScriptFile {
  name: string
  content: string
}

export interface PipelineScript {
  id: string
  name: string
  source: string
  files: PipelineScriptFile[]
  description: string
  enabled: boolean
  order: number
  createdAt: string
  updatedAt: string
}

/** 手动流水线图激活模式：互斥激活（同一时间至多一张启用）或多选激活（可同时启用多张）。 */
export type ManualActivationMode = 'exclusive' | 'multi'

export interface PipelineConfig {
  version: number
  enabled: boolean
  /** 手动流水线图激活模式（缺省 multi，兼容旧配置）。 */
  manualActivation?: ManualActivationMode
  graphs: PipelineGraph[]
  scripts: PipelineScript[]
}

export interface PipelineNodeOutcome {
  nodeId: string
  nodeName: string
  ok: boolean
  skipped: boolean
  error: string | null
  durationMs: number
  /** 是否有激活包到达（false = 整枝未激活跳过）。 */
  active?: boolean
  /** 实际发出数据的端口。 */
  ports?: number[]
  framesIn?: number
  framesOut?: number
  dropped?: number
  /** 相对运行起点的毫秒时间（流动画排序用）。 */
  atMs?: number
}

export interface PipelineStep {
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind
  ok: boolean
  skipped: boolean
  error: string | null
  durationMs: number
  active?: boolean
  ports?: number[]
  atMs?: number
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
  vars: Record<string, string>
}

export interface PipelineEdgeTrace {
  from: string
  to: string
  fromPort: number
  frames: number
}

export interface PipelineTestRunResult {
  applied: boolean
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
  vars: Record<string, string>
  outcomes: PipelineNodeOutcome[]
  steps: PipelineStep[]
  /** 实际有数据流过的边（流动画用）。 */
  edges?: PipelineEdgeTrace[]
  durationMs?: number
  traceVersion?: number
}

export interface PipelineImportOutcome {
  kind: 'graph' | 'config'
  config: PipelineConfig
  importedGraphs: number
  skippedGraphs: number
  importedScripts: number
  skippedScripts: number
  /** 钩子启用互斥自动停用的图数量。 */
  disabledGraphs?: number
}

export type PipelineDebugSource = 'test' | 'inject' | 'live'

export interface PipelineDebugMessage {
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
}

/** 后端 `pipeline:debug` 事件载荷（真实流量中 listenLive 的 debug 节点）。 */
export interface PipelineDebugPayload {
  source: 'live'
  graphId: string
  graphName: string
  hook: HookPoint
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind
  label: string
  output: string
  ok: boolean
  skipped: boolean
  error: string | null
  durationMs: number
  applied: boolean
  message: PipelineDebugMessage
  vars: Record<string, string>
  timestamp: number
}

export type PipelineManualSide = 'request' | 'response'

export interface PipelineManualRunInput {
  /** 请求 ID：接受 number 或纯数字字符串。 */
  requestId: number | string
  side: PipelineManualSide
  graphId: string
}

export interface PipelineManualRunResult {
  requestId: number
  side: PipelineManualSide
  graphId: string
  graphName: string
  ok: boolean
  applied: boolean
  error: string | null
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
  durationMs: number
  outcomes: PipelineNodeOutcome[]
}

export const HOOK_POINTS: HookPoint[] = ['preSend', 'postSend', 'postReceive', 'preDisplay', 'postDisplay', 'manual']

export const LIVE_HOOKS: HookPoint[] = ['preSend', 'postReceive', 'preDisplay']

/** 自动生命周期钩子（不含 manual；钩子地图只画这 5 个）。 */
export const LIFECYCLE_HOOKS: LifecycleHook[] = ['preSend', 'postSend', 'postReceive', 'preDisplay', 'postDisplay']

export function isManualHook(hook: HookPoint): boolean {
  return hook === 'manual'
}

export const CODEC_OPTIONS = [
  'base64',
  'base64url',
  'hex',
  'url',
  'html',
  'unicode',
  'gzip',
  'zlib',
  'deflate',
  'brotli',
  'zstd'
] as const

export const CIPHER_OPTIONS = [
  'aes-128-cbc',
  'aes-192-cbc',
  'aes-256-cbc',
  'aes-128-gcm',
  'aes-256-gcm',
  'sm4-ecb',
  'sm4-cbc',
  'rsa',
  'rsa-oaep-sha1',
  'rsa-oaep-sha256',
  'sm2'
] as const

export const HASH_OPTIONS = ['md5', 'sha1', 'sha256', 'sm3'] as const

export function defaultPipelineConfig(): PipelineConfig {
  return { version: 2, enabled: false, manualActivation: 'multi', graphs: [], scripts: [] }
}

export function normalizePipelineConfig(config: PipelineConfig): PipelineConfig {
  const now = new Date().toISOString()
  const scripts = (Array.isArray(config?.scripts) ? config.scripts : []).map((script, index) => ({
    ...script,
    enabled: script.enabled !== false,
    order: typeof script.order === 'number' && script.order > 0 ? script.order : index + 1,
    createdAt: script.createdAt || script.updatedAt || now,
    updatedAt: script.updatedAt || script.createdAt || now
  }))
  const manualActivation: ManualActivationMode =
    config?.manualActivation === 'exclusive' ? 'exclusive' : 'multi'
  const normalized: PipelineConfig = {
    version: 2,
    enabled: !!config?.enabled,
    manualActivation,
    graphs: Array.isArray(config?.graphs) ? config.graphs : [],
    scripts
  }
  // 钩子启用互斥：每钩子保留第一张启用图（旧草稿防御）；手动执行图默认不互斥，
  // 互斥激活模式下同样只保留第一张启用手动图。
  const seen = new Set<HookPoint>()
  for (const graph of normalized.graphs) {
    const exclusiveHook = graph.hook !== 'manual' || manualActivation === 'exclusive'
    if (!graph.enabled || !exclusiveHook) continue
    if (seen.has(graph.hook)) graph.enabled = false
    else seen.add(graph.hook)
  }
  return normalized
}
