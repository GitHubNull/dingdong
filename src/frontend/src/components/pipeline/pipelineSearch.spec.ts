import { describe, expect, it } from 'vitest'

import type { PipelineGraph, PipelineNodeKind } from '@/services/api/pipelineTypes'
import { PIPELINE_SEARCH_LIMIT, searchPipelineNodes } from './pipelineSearch'

const LABELS: Record<PipelineNodeKind, string> = {
  inject: '注入',
  extract: '提取',
  template: '模板',
  decode: '解码',
  encode: '编码',
  decrypt: '解密',
  encrypt: '加密',
  hash: '哈希',
  goScript: 'Go 脚本',
  debug: '调试',
  comment: '注释',
  hookIn: '接收钩子',
  hookOut: '返回钩子',
  function: '函数',
  switch: '分支',
  change: '改写',
  range: '范围映射',
  textTemplate: '文本模板',
  delay: '延迟',
  trigger: '触发',
  exec: '执行命令',
  filter: '过滤',
  timeRange: '时间窗口',
  httpIn: 'HTTP 入口',
  httpResponse: 'HTTP 响应',
  httpRequest: 'HTTP 请求',
  split: '拆分',
  join: '合并',
  sort: '排序',
  batch: '批处理',
  csv: 'CSV',
  html: 'HTML',
  json: 'JSON',
  xml: 'XML',
  yaml: 'YAML',
  fileWrite: '写入文件',
  fileRead: '读取文件'
}

function kindLabel(kind: PipelineNodeKind): string {
  return LABELS[kind]
}

function graph(overrides: Partial<PipelineGraph> = {}): PipelineGraph {
  return {
    id: 'g1',
    name: '解密展示',
    hook: 'preDisplay',
    direction: 'response',
    enabled: true,
    nodes: [
      {
        id: 'n1',
        name: '提取密钥',
        kind: 'extract',
        enabled: true,
        position: { x: 0, y: 0 },
        params: {},
        comment: ''
      },
      {
        id: 'n2',
        name: 'AES 解密',
        kind: 'decrypt',
        enabled: true,
        position: { x: 10, y: 0 },
        params: {},
        comment: '响应体解密'
      }
    ],
    edges: [],
    ...overrides
  }
}

describe('searchPipelineNodes', () => {
  it('空查询返回空列表', () => {
    expect(searchPipelineNodes([graph()], '', kindLabel)).toEqual([])
    expect(searchPipelineNodes([graph()], '   ', kindLabel)).toEqual([])
  })

  it('按节点名匹配且大小写不敏感', () => {
    const hit = searchPipelineNodes([graph()], 'aes', kindLabel)
    expect(hit).toHaveLength(1)
    expect(hit[0]).toMatchObject({
      graphId: 'g1',
      graphName: '解密展示',
      nodeId: 'n2',
      nodeName: 'AES 解密',
      kind: 'decrypt'
    })
  })

  it('按备注、类别标签、类别 id 与图名匹配', () => {
    expect(searchPipelineNodes([graph()], '响应体', kindLabel).map((h) => h.nodeId)).toEqual(['n2'])
    expect(searchPipelineNodes([graph()], '提取', kindLabel).map((h) => h.nodeId)).toEqual(['n1'])
    expect(searchPipelineNodes([graph()], 'hash', kindLabel)).toEqual([])
    const byGraph = searchPipelineNodes([graph()], '展示', kindLabel)
    expect(byGraph.map((h) => h.nodeId)).toEqual(['n1', 'n2'])
  })

  it('节点名空白时回退类别标签', () => {
    const g = graph()
    g.nodes[0].name = ''
    const hit = searchPipelineNodes([g], '提取', kindLabel)
    expect(hit[0].nodeName).toBe('提取')
  })

  it('跨图匹配并限制结果数量', () => {
    const many: PipelineGraph = {
      ...graph({ id: 'g2', name: '批量' }),
      nodes: Array.from({ length: 40 }, (_, index) => ({
        id: `n${index}`,
        name: `测试节点-${index}`,
        kind: 'extract' as PipelineNodeKind,
        enabled: true,
        position: { x: index, y: 0 },
        params: {}
      }))
    }
    const hits = searchPipelineNodes([graph(), many], '测试节点', kindLabel)
    expect(hits).toHaveLength(PIPELINE_SEARCH_LIMIT)
    expect(hits[0].graphId).toBe('g2')
  })
})
