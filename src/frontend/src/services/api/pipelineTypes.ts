/**
 * 流水线通信层类型：与后端 pipeline/model.rs 的 serde camelCase 形状对齐。
 * 配置整份经泛型 get/save_scoped_settings（kind=pipeline）读写；
 * 校验/试算/脚本编译/Go 探测走 4 个专用命令。
 */

export type HookPoint = 'preSend' | 'postSend' | 'postReceive' | 'preDisplay' | 'postDisplay'
export type PipelineDirection = 'request' | 'response' | 'both'
export type PipelineNodeKind =
  | 'inject'
  | 'extract'
  | 'template'
  | 'decode'
  | 'encode'
  | 'decrypt'
  | 'encrypt'
  | 'hash'
  | 'goScript'
  | 'debug'
  | 'comment'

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
}

export interface PipelineConfig {
  version: number
  enabled: boolean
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
}

export interface PipelineStep {
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind
  ok: boolean
  skipped: boolean
  error: string | null
  durationMs: number
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
  vars: Record<string, string>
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
}

export interface PipelineImportOutcome {
  kind: 'graph' | 'config'
  config: PipelineConfig
  importedGraphs: number
  skippedGraphs: number
  importedScripts: number
  skippedScripts: number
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

export const HOOK_POINTS: HookPoint[] = ['preSend', 'postSend', 'postReceive', 'preDisplay', 'postDisplay']

export const LIVE_HOOKS: HookPoint[] = ['preSend', 'postReceive', 'preDisplay']

export const NODE_KINDS: PipelineNodeKind[] = [
  'inject',
  'extract',
  'template',
  'decode',
  'encode',
  'decrypt',
  'encrypt',
  'hash',
  'goScript',
  'debug',
  'comment'
]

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

export function newId(): string {
  return crypto.randomUUID()
}

export function defaultNode(kind: PipelineNodeKind): PipelineNode {
  const params: Record<string, unknown> = {}
  if (kind === 'inject') {
    Object.assign(params, {
      method: 'GET',
      url: 'http://example.test/',
      statusCode: '200',
      headers: '',
      body: '',
      vars: '',
      direction: ''
    })
  } else if (kind === 'debug') {
    Object.assign(params, { output: 'all', label: '', listenLive: false })
  } else if (kind === 'comment') {
    params.text = ''
  } else {
    params.target = { location: 'body' }
    switch (kind) {
      case 'extract':
        Object.assign(params, { source: 'header', selector: '', saveAs: '' })
        break
      case 'template':
        Object.assign(params, { saveAs: '', template: '' })
        break
      case 'decode':
      case 'encode':
        params.codec = 'base64'
        break
      case 'decrypt':
      case 'encrypt':
        Object.assign(params, {
          algorithm: 'aes-128-cbc',
          key: '',
          keyEncoding: 'utf8',
          iv: '',
          ivEncoding: 'utf8'
        })
        break
      case 'hash':
        Object.assign(params, { hash: 'sha256', outputEncoding: 'hex' })
        break
      case 'goScript':
        params.scriptId = ''
        break
    }
  }
  return { id: newId(), kind, name: '', enabled: true, params, position: null, comment: '' }
}

export function defaultGraph(hook: HookPoint): PipelineGraph {
  return { id: newId(), name: '', hook, direction: 'both', enabled: true, nodes: [], edges: [] }
}

export function defaultScript(): PipelineScript {
  return { id: newId(), name: '', source: DEFAULT_SCRIPT_SOURCE, files: [], description: '' }
}

export function defaultPipelineConfig(): PipelineConfig {
  return { version: 1, enabled: false, graphs: [], scripts: [] }
}

export function normalizePipelineConfig(config: PipelineConfig): PipelineConfig {
  return {
    version: 1,
    enabled: !!config?.enabled,
    graphs: Array.isArray(config?.graphs) ? config.graphs : [],
    scripts: Array.isArray(config?.scripts) ? config.scripts : []
  }
}

export const DEFAULT_SCRIPT_SOURCE = `// transform 是节点入口：读取 in（报文 + 变量），返回 out（改动）。
// 置空字段表示不改动；setVars 写入的变量可供下游节点用 {{name}} 引用。
func transform(in *NodeInput) (*NodeOutput, error) {
	body, err := in.Body()
	if err != nil {
		return nil, err
	}
	out := &NodeOutput{}
	out.SetBody(body)
	return out, nil
}
`
