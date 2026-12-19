/**
 * 流水线画布数据操作（纯函数，直接改传入的图草稿）：
 * 复制/剪切/粘贴/创建副本/删除/加节点/删连线，以及剪贴板状态。
 */

import {
  defaultNode,
  newId,
  type PipelineGraph,
  type PipelineNode,
  type PipelineNodeKind
} from '@/services/api/pipelineTypes'
import { debugDefaultName, nextDebugSeq } from './graphBoundary'
import { isBoundaryKind } from './nodeCatalog'

export interface CanvasPoint {
  x: number
  y: number
}

let clipboard: PipelineNode[] = []
let pasteCount = 0

export function clipboardSize(): number {
  return clipboard.length
}

/** 仅测试用：清空模块级剪贴板与粘贴计数。 */
export function resetClipboard(): void {
  clipboard = []
  pasteCount = 0
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function gridPosition(index: number): CanvasPoint {
  return { x: 60 + (index % 4) * 230, y: 60 + Math.floor(index / 4) * 110 }
}

/** 复制选中节点到模块剪贴板（边界锚点不入剪贴板）；`positions` 提供画布实际坐标。 */
export function copyNodes(
  graph: PipelineGraph,
  ids: string[],
  positions?: Record<string, CanvasPoint>
): number {
  const picked = graph.nodes.filter((node) => ids.includes(node.id) && !isBoundaryKind(node.kind))
  if (!picked.length) return 0
  clipboard = picked.map((node) => {
    const copy = clone(node)
    copy.position = positions?.[node.id] ?? node.position ?? { x: 60, y: 60 }
    return copy
  })
  pasteCount = 0
  return clipboard.length
}

/** 删除节点及与其相连的连线（边界锚点不可删除），返回删除的节点数。 */
export function removeNodes(graph: PipelineGraph, ids: string[]): number {
  const doomed = new Set(
    ids.filter((id) => {
      const node = graph.nodes.find((item) => item.id === id)
      return !!node && !isBoundaryKind(node.kind)
    })
  )
  if (!doomed.size) return 0
  const before = graph.nodes.length
  graph.nodes = graph.nodes.filter((node) => !doomed.has(node.id))
  graph.edges = graph.edges.filter((edge) => !doomed.has(edge.from) && !doomed.has(edge.to))
  return before - graph.nodes.length
}

export function cutNodes(
  graph: PipelineGraph,
  ids: string[],
  positions?: Record<string, CanvasPoint>
): number {
  const count = copyNodes(graph, ids, positions)
  if (count > 0) removeNodes(graph, ids)
  return count
}

function relocate(
  source: PipelineNode[],
  offset: number,
  anchor?: CanvasPoint
): PipelineNode[] {
  const minX = Math.min(...source.map((node) => node.position?.x ?? 0))
  const minY = Math.min(...source.map((node) => node.position?.y ?? 0))
  const dx = anchor ? anchor.x - minX : offset
  const dy = anchor ? anchor.y - minY : offset
  return source.map((node) => ({
    ...clone(node),
    id: newId(),
    position: { x: (node.position?.x ?? 0) + dx, y: (node.position?.y ?? 0) + dy }
  }))
}

/** 粘贴剪贴板节点；重复粘贴逐次偏移 24px，带 `anchor` 时以锚点为组左上角。 */
export function pasteNodes(graph: PipelineGraph, anchor?: CanvasPoint): PipelineNode[] {
  if (!clipboard.length) return []
  pasteCount = anchor ? 0 : pasteCount + 1
  const pasted = relocate(clipboard, 24 * pasteCount, anchor)
  graph.nodes.push(...pasted)
  return pasted
}

/** 创建选中节点的副本（新 ID，位置偏移 24px；边界锚点不复制）。 */
export function duplicateNodes(
  graph: PipelineGraph,
  ids: string[],
  positions?: Record<string, CanvasPoint>
): PipelineNode[] {
  const picked = graph.nodes.filter((node) => ids.includes(node.id) && !isBoundaryKind(node.kind))
  if (!picked.length) return []
  const copies = picked.map((node) => {
    const copy = clone(node)
    copy.id = newId()
    const position = positions?.[node.id] ?? node.position ?? { x: 60, y: 60 }
    copy.position = { x: position.x + 24, y: position.y + 24 }
    return copy
  })
  graph.nodes.push(...copies)
  return copies
}

export function addNode(
  graph: PipelineGraph,
  kind: PipelineNodeKind,
  position: CanvasPoint
): PipelineNode {
  const node: PipelineNode = { ...defaultNode(kind), position }
  // 调试节点按图内自增编号给默认名（#1、#2…，删除不复用）。
  if (kind === 'debug') node.name = debugDefaultName(nextDebugSeq(graph))
  graph.nodes.push(node)
  return node
}

/** 按身份三元组删除一条连线。 */
export function removeEdge(
  graph: PipelineGraph,
  from: string,
  to: string,
  fromPort = 0
): boolean {
  const index = graph.edges.findIndex(
    (edge) => edge.from === from && edge.to === to && (edge.fromPort ?? 0) === fromPort
  )
  if (index < 0) return false
  graph.edges.splice(index, 1)
  return true
}
