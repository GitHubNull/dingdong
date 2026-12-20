import { describe, expect, it } from 'vitest'

import {
  defaultGraph,
  defaultNode,
  type PipelineGraph,
  type PipelineNode
} from '@/services/api/pipelineTypes'
import {
  debugDefaultName,
  migrateConfig,
  migrateGraph,
  nextDebugSeq,
  retitleDebugNodes
} from './graphBoundary'
import { isBoundaryKind, nodeHasSource, nodeHasTarget } from './nodeCatalog'
import {
  addNode,
  copyNodes,
  duplicateNodes,
  removeNodes,
  resetClipboard
} from './pipelineCanvasOps'

function legacyGraph(): PipelineGraph {
  const graph = defaultGraph('preSend')
  const a: PipelineNode = { ...defaultNode('encode'), id: 'a' }
  const b: PipelineNode = { ...defaultNode('decode'), id: 'b' }
  const probe: PipelineNode = { ...defaultNode('debug'), id: 'd1' }
  graph.nodes = [a, b, probe]
  graph.edges = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'd1' }
  ]
  return graph
}

describe('graphBoundary.migrateGraph', () => {
  it('旧图补齐钩子输入/输出并按隐式语义等价接线', () => {
    const graph = legacyGraph()
    const result = migrateGraph(graph)
    expect(result.addedNodes).toBe(2)
    const hookIn = graph.nodes.find((node) => node.kind === 'hookIn')!
    const hookOut = graph.nodes.find((node) => node.kind === 'hookOut')!
    expect(hookIn).toBeTruthy()
    expect(hookOut).toBeTruthy()
    // 起点 a 接到钩子输入；b 是事实终点（出边只到 debug），接到钩子输出。
    expect(graph.edges).toContainEqual({ from: hookIn.id, to: 'a' })
    expect(graph.edges).toContainEqual({ from: 'b', to: hookOut.id })
    // 钩子输出本身不被当作终点接线，钩子输入不被当作起点接线。
    expect(graph.edges.filter((edge) => edge.to === hookOut.id)).toHaveLength(1)
    expect(graph.edges.filter((edge) => edge.from === hookIn.id)).toHaveLength(1)
  })

  it('幂等：重复迁移不再改动', () => {
    const graph = legacyGraph()
    migrateGraph(graph)
    const snapshot = JSON.stringify(graph)
    const again = migrateGraph(graph)
    expect(again).toEqual({ addedNodes: 0, addedEdges: 0, removedEdges: 0, retitledDebug: 0 })
    expect(JSON.stringify(graph)).toBe(snapshot)
  })

  it('清理终点节点非法连线：debug 出边与指向注释/钩子输入的连线', () => {
    const graph = legacyGraph()
    graph.edges.push({ from: 'd1', to: 'a' })
    const result = migrateGraph(graph)
    expect(result.removedEdges).toBe(1)
    expect(graph.edges.some((edge) => edge.from === 'd1')).toBe(false)
  })

  it('只含注入链的旧图：钩子输入不连线（与旧语义等价，线上不执行任何节点）', () => {
    const graph = defaultGraph('preDisplay')
    graph.nodes = [
      { ...defaultNode('inject'), id: 'n1' },
      { ...defaultNode('encode'), id: 'n2' }
    ]
    graph.edges = [{ from: 'n1', to: 'n2' }]
    migrateGraph(graph)
    const hookIn = graph.nodes.find((node) => node.kind === 'hookIn')!
    const hookOut = graph.nodes.find((node) => node.kind === 'hookOut')!
    expect(graph.edges.some((edge) => edge.from === hookIn.id)).toBe(false)
    // n2 是事实终点，接到钩子输出；inject 不接入。
    expect(graph.edges).toContainEqual({ from: 'n2', to: hookOut.id })
    expect(graph.edges.some((edge) => edge.from === 'n1' && edge.to === hookOut.id)).toBe(false)
  })

  it('migrateConfig 覆盖全部图', () => {
    const config = { version: 2, enabled: true, graphs: [legacyGraph(), legacyGraph()], scripts: [] }
    const result = migrateConfig(config)
    expect(result.addedNodes).toBe(4)
  })
})

describe('graphBoundary 调试编号', () => {
  it('无名调试节点按图内自增补默认名，删除不重排', () => {
    const graph = legacyGraph()
    graph.nodes.push({ ...defaultNode('debug'), id: 'd2' })
    retitleDebugNodes(graph)
    expect(graph.nodes.find((node) => node.id === 'd1')?.name).toBe('调试 #1')
    expect(graph.nodes.find((node) => node.id === 'd2')?.name).toBe('调试 #2')
    // 删掉 #1 后新节点从 #3 开始（不复用空位）。
    graph.nodes = graph.nodes.filter((node) => node.id !== 'd1')
    expect(nextDebugSeq(graph)).toBe(3)
    expect(debugDefaultName(3)).toBe('调试 #3')
  })

  it('自定义命名不占编号；跨语言默认名都能解析', () => {
    const graph = legacyGraph()
    graph.nodes.find((node) => node.id === 'd1')!.name = '观察点'
    graph.nodes.push({ ...defaultNode('debug'), id: 'd2', name: 'Debug #7' })
    expect(nextDebugSeq(graph)).toBe(8)
  })

  it('addNode 为调试节点直接分配默认名', () => {
    const graph = legacyGraph()
    retitleDebugNodes(graph)
    const added = addNode(graph, 'debug', { x: 0, y: 0 })
    expect(added.name).toBe('调试 #2')
  })
})

describe('graphBoundary 边界保护', () => {
  it('端口规则：debug/hookOut 只进，hookIn 只出，comment 无端口', () => {
    expect(nodeHasSource('debug')).toBe(false)
    expect(nodeHasSource('hookOut')).toBe(false)
    expect(nodeHasSource('hookIn')).toBe(true)
    expect(nodeHasTarget('hookIn')).toBe(false)
    expect(nodeHasTarget('hookOut')).toBe(true)
    expect(isBoundaryKind('hookIn')).toBe(true)
    expect(isBoundaryKind('hookOut')).toBe(true)
    expect(isBoundaryKind('debug')).toBe(false)
  })

  it('边界锚点不可删除/剪切/复制副本', () => {
    resetClipboard()
    const graph = legacyGraph()
    migrateGraph(graph)
    const hookIn = graph.nodes.find((node) => node.kind === 'hookIn')!
    const hookOut = graph.nodes.find((node) => node.kind === 'hookOut')!
    // 删除：锚点保留且其连线不丢。
    const edgeCount = graph.edges.length
    expect(removeNodes(graph, [hookIn.id, hookOut.id, 'a'])).toBe(1)
    expect(graph.nodes.some((node) => node.kind === 'hookIn')).toBe(true)
    expect(graph.edges.length).toBe(edgeCount - 2) // 仅 a 的两条连线被清
    // 复制副本：锚点不产生副本。
    expect(duplicateNodes(graph, [hookIn.id, hookOut.id])).toEqual([])
    // 复制进剪贴板：锚点被过滤。
    expect(copyNodes(graph, [hookIn.id, 'b'])).toBe(1)
  })
})
