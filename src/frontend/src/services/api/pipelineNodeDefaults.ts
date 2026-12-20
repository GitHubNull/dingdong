/**
 * 流水线节点/图/脚本默认构造：与后端节点参数语义对齐。
 * 从 pipelineTypes.ts 拆出控制文件行数；既有 import 路径经 re-export 保持不变。
 */

import type { HookPoint, PipelineGraph, PipelineNode, PipelineScript } from './pipelineTypes'
import type { PipelineNodeKind } from './pipelineNodeKinds'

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
  } else if (kind === 'extract') {
    Object.assign(params, { source: 'header', selector: '', saveAs: '', target: { location: 'body' } })
  } else if (kind === 'template') {
    Object.assign(params, { saveAs: '', template: '', target: { location: 'body' } })
  } else if (kind === 'decode' || kind === 'encode') {
    Object.assign(params, { codec: 'base64', target: { location: 'body' } })
  } else if (kind === 'decrypt' || kind === 'encrypt') {
    Object.assign(params, {
      algorithm: 'aes-128-cbc',
      key: '',
      keyEncoding: 'utf8',
      iv: '',
      ivEncoding: 'utf8',
      target: { location: 'body' }
    })
  } else if (kind === 'hash') {
    Object.assign(params, { hash: 'sha256', outputEncoding: 'hex', target: { location: 'body' } })
  } else if (kind === 'goScript') {
    params.scriptId = ''
  } else if (kind === 'function') {
    Object.assign(params, { code: DEFAULT_FUNCTION_SOURCE, timeoutMs: '10000', topic: '' })
  } else if (kind === 'switch') {
    Object.assign(params, {
      property: { source: 'body', selector: '' },
      rules: [{ op: 'always', value: '', value2: '' }],
      stopAfterFirst: true,
      otherwise: true
    })
  } else if (kind === 'change') {
    Object.assign(params, {
      rules: [{ op: 'set', to: { var: '' }, value: '', valueType: 'text' }]
    })
  } else if (kind === 'range') {
    Object.assign(params, {
      property: { source: 'body', selector: '' },
      minIn: '0',
      maxIn: '10',
      minOut: '0',
      maxOut: '100',
      mode: 'scaleClamp',
      output: { location: 'body' },
      asNumber: false
    })
  } else if (kind === 'textTemplate') {
    Object.assign(params, { template: '', output: { var: 'text' } })
  } else if (kind === 'delay') {
    params.ms = '0'
  } else if (kind === 'trigger') {
    Object.assign(params, { count: '2', intervalMs: '0', initialDelayMs: '0' })
  } else if (kind === 'exec') {
    Object.assign(params, {
      program: '',
      args: '',
      timeoutMs: '10000',
      stdin: 'none',
      stdoutTo: 'none',
      saveAs: '',
      saveExitCodeAs: '',
      saveStderrAs: ''
    })
  } else if (kind === 'filter') {
    Object.assign(params, {
      mode: 'condition',
      property: { source: 'body', selector: '' },
      rule: { op: 'notEmpty', value: '', value2: '' }
    })
  } else if (kind === 'timeRange') {
    Object.assign(params, { windows: [{ days: '', start: '09:00', end: '18:00' }] })
  } else if (kind === 'httpIn') {
    Object.assign(params, {
      direction: '',
      methods: '',
      urlMatch: 'any',
      urlPattern: '',
      statusMatch: ''
    })
  } else if (kind === 'httpResponse') {
    Object.assign(params, { statusCode: '', headers: '', body: '', bodyMode: 'replace' })
  } else if (kind === 'httpRequest') {
    Object.assign(params, {
      method: '',
      url: '',
      headers: '',
      bodySource: 'none',
      bodyTemplate: '',
      timeoutMs: '10000',
      maxResponseBytes: '4194304',
      saveAs: '',
      extractPointer: '',
      statusSaveAs: '',
      writeBack: 'none'
    })
  } else if (kind === 'split') {
    Object.assign(params, { mode: 'array', delimiter: '', chunkSize: '1024', maxItems: '200' })
  } else if (kind === 'join') {
    Object.assign(params, {
      mode: 'array',
      separator: '',
      property: { source: 'jsonPointer', selector: '' },
      output: { location: 'body' }
    })
  } else if (kind === 'sort') {
    Object.assign(params, { property: { source: 'body', selector: '' }, order: 'asc', as: 'auto' })
  } else if (kind === 'batch') {
    Object.assign(params, { size: '10', mode: 'group' })
  } else if (kind === 'json') {
    Object.assign(params, {
      action: 'pretty',
      selector: '',
      many: false,
      output: { location: 'body' }
    })
  } else if (kind === 'xml') {
    params.action = 'toJson'
  } else if (kind === 'yaml') {
    Object.assign(params, { action: 'toJson', many: false })
  } else if (kind === 'csv') {
    Object.assign(params, {
      action: 'parse',
      delimiter: ',',
      hasHeader: true,
      trim: false,
      many: false
    })
  } else if (kind === 'html') {
    Object.assign(params, {
      selector: '',
      extract: 'text',
      attr: '',
      all: false,
      trim: true,
      output: { location: 'body' }
    })
  } else if (kind === 'fileWrite') {
    Object.assign(params, {
      path: '',
      contentSource: 'body',
      varName: '',
      template: '',
      encoding: 'text',
      append: false,
      createParent: false
    })
  } else if (kind === 'fileRead') {
    Object.assign(params, { path: '', encoding: 'text', output: { var: 'fileContent' } })
  }
  return { id: newId(), kind, name: '', enabled: true, params, position: null, comment: '' }
}

export function defaultGraph(hook: HookPoint): PipelineGraph {
  return { id: newId(), name: '', hook, direction: 'both', enabled: true, nodes: [], edges: [] }
}

export function defaultScript(): PipelineScript {
  const now = new Date().toISOString()
  return {
    id: newId(),
    name: '',
    source: DEFAULT_SCRIPT_SOURCE,
    files: [],
    description: '',
    enabled: true,
    order: 0,
    createdAt: now,
    updatedAt: now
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

export const DEFAULT_FUNCTION_SOURCE = `// handle 是函数节点入口：读取 msg（报文 + 变量），返回输出数组。
// FnOutput{Port, Drop, PayloadBase64, Headers, SetVars}；Port 决定输出端口（0..7）。
func handle(msg *FnMessage) ([]FnOutput, error) {
	body, err := msg.Payload()
	if err != nil {
		return nil, err
	}
	out := FnOutput{Port: 0}
	out.SetPayload(body)
	return []FnOutput{out}, nil
}
`
