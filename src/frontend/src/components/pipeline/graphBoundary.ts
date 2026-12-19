/**
 * 图边界锚点迁移（幂等，直接改传入草稿）：
 * 1. 清理终点节点非法连线（debug/hookOut/comment 出边、指向 comment/hookIn 的入边）；
 * 2. 为无名调试节点补默认名编号（图内自增，删除不复用）；
 * 3. 补齐「钩子输入/钩子输出」锚点并按旧隐式语义等价接线——
 *    钩子输入接入所有现有起点（无入边），钩子输出接入所有现有事实终点
 *    （出边只到调试探针视为终点）；已含锚点的图（含导入）不重复接线。
 */

import { i18n } from '@/i18n'
import {
  defaultNode,
  type PipelineConfig,
  type PipelineEdge,
  type PipelineGraph,
  type PipelineNode,
  type PipelineNodePosition
} from '@/services/api/pipelineTypes'
import { isBoundaryKind } from './nodeCatalog'

const BOUNDARY_X_GAP = 230
const DEFAULT_Y = 140

function kindOf(graph: PipelineGraph, id: string) {
  return graph.nodes.find((node) => node.id === id)?.kind
}

function isIllegalEdge(graph: PipelineGraph, edge: PipelineEdge): boolean {
  const from = kindOf(graph, edge.from)
  const to = kindOf(graph, edge.to)
  if (from === 'debug' || from === 'hookOut' || from === 'comment') return true
  return to === 'hookIn' || to === 'comment'
}

export function debugDefaultName(seq: number): string {
  return i18n.global.t('pipeline.node.debugDefaultName', { n: seq })
}

/** 图内调试节点已占用的默认名编号（解析「调试 #N」/「Debug #N」；自定义名不占号）。 */
function usedDebugSeqs(graph: PipelineGraph): Set<number> {
  const used = new Set<number>()
  for (const node of graph.nodes) {
    if (node.kind !== 'debug') continue
    const match = /^(?:调试|Debug) #(\d+)$/.exec(node.name.trim())
    if (match) used.add(Number(match[1]))
  }
  return used
}

/** 下一个调试编号：已用最大值 + 1（从 1 开始，删除中间节点不重排、不复用）。 */
export function nextDebugSeq(graph: PipelineGraph): number {
  let max = 0
  for (const seq of usedDebugSeqs(graph)) max = Math.max(max, seq)
  return max + 1
}

/** 为无名调试节点按图内顺序补默认名（可限定候选集，如刚粘贴/复制的节点）；返回改名数。 */
export function retitleDebugNodes(graph: PipelineGraph, candidates?: PipelineNode[]): number {
  const targets = (candidates ?? graph.nodes).filter(
    (node) => node.kind === 'debug' && !node.name.trim()
  )
  let seq = nextDebugSeq(graph)
  for (const node of targets) {
    node.name = debugDefaultName(seq)
    seq += 1
  }
  return targets.length
}

function anchorY(graph: PipelineGraph, anchors: PipelineNode[]): number {
  const ys = anchors
    .map((node) => node.position?.y)
    .filter((y): y is number => typeof y === 'number')
  if (ys.length) return ys.reduce((sum, y) => sum + y, 0) / ys.length
  const all = graph.nodes
    .map((node) => node.position?.y)
    .filter((y): y is number => typeof y === 'number')
  return all.length ? all.reduce((sum, y) => sum + y, 0) / all.length : DEFAULT_Y
}

function entryPosition(graph: PipelineGraph, roots: PipelineNode[]): PipelineNodePosition {
  const xs = graph.nodes
    .map((node) => node.position?.x)
    .filter((x): x is number => typeof x === 'number')
  const minX = xs.length ? Math.min(...xs) : BOUNDARY_X_GAP + 60
  return { x: minX - BOUNDARY_X_GAP, y: anchorY(graph, roots) }
}

function exitPosition(graph: PipelineGraph, leaves: PipelineNode[]): PipelineNodePosition {
  const xs = graph.nodes
    .map((node) => node.position?.x)
    .filter((x): x is number => typeof x === 'number')
  const maxX = xs.length ? Math.max(...xs) : 60
  return { x: maxX + BOUNDARY_X_GAP, y: anchorY(graph, leaves) }
}

/** 起点：无入边且非手动种子/注释/边界节点（含孤立调试探针，保持其实时观察语义）。 */
function rootNodes(graph: PipelineGraph): PipelineNode[] {
  return graph.nodes.filter(
    (node) =>
      !isBoundaryKind(node.kind) &&
      node.kind !== 'inject' &&
      node.kind !== 'comment' &&
      !graph.edges.some((edge) => edge.to === node.id)
  )
}

/** 事实终点：没有流向「非调试」节点的出边（调试探针是旁路观察，不算下游）。 */
function leafNodes(graph: PipelineGraph): PipelineNode[] {
  return graph.nodes.filter((node) => {
    if (isBoundaryKind(node.kind)) return false
    if (node.kind === 'inject' || node.kind === 'comment' || node.kind === 'debug') return false
    return !graph.edges.some((edge) => {
      if (edge.from !== node.id) return false
      const target = kindOf(graph, edge.to)
      return !!target && target !== 'debug' && !isBoundaryKind(target)
    })
  })
}

export interface BoundaryMigration {
  addedNodes: number
  addedEdges: number
  removedEdges: number
  retitledDebug: number
}

export function migrateGraph(graph: PipelineGraph): BoundaryMigration {
  const result: BoundaryMigration = { addedNodes: 0, addedEdges: 0, removedEdges: 0, retitledDebug: 0 }
  const before = graph.edges.length
  graph.edges = graph.edges.filter((edge) => !isIllegalEdge(graph, edge))
  result.removedEdges = before - graph.edges.length
  result.retitledDebug = retitleDebugNodes(graph)

  if (!graph.nodes.some((node) => node.kind === 'hookIn')) {
    const roots = rootNodes(graph)
    const hookIn: PipelineNode = { ...defaultNode('hookIn'), position: entryPosition(graph, roots) }
    graph.nodes.unshift(hookIn)
    result.addedNodes += 1
    for (const root of roots) {
      graph.edges.push({ from: hookIn.id, to: root.id })
      result.addedEdges += 1
    }
  }
  if (!graph.nodes.some((node) => node.kind === 'hookOut')) {
    const leaves = leafNodes(graph)
    const hookOut: PipelineNode = { ...defaultNode('hookOut'), position: exitPosition(graph, leaves) }
    graph.nodes.push(hookOut)
    result.addedNodes += 1
    for (const leaf of leaves) {
      graph.edges.push({ from: leaf.id, to: hookOut.id })
      result.addedEdges += 1
    }
  }
  return result
}

export function migrateConfig(config: PipelineConfig): BoundaryMigration {
  const total: BoundaryMigration = { addedNodes: 0, addedEdges: 0, removedEdges: 0, retitledDebug: 0 }
  for (const graph of config.graphs) {
    const step = migrateGraph(graph)
    total.addedNodes += step.addedNodes
    total.addedEdges += step.addedEdges
    total.removedEdges += step.removedEdges
    total.retitledDebug += step.retitledDebug
  }
  return total
}
