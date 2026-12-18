import { beforeEach, describe, expect, it } from 'vitest'

import {
  addNode,
  clipboardSize,
  copyNodes,
  cutNodes,
  duplicateNodes,
  gridPosition,
  pasteNodes,
  removeEdge,
  removeNodes,
  resetClipboard
} from '@/components/pipeline/pipelineCanvasOps'
import { defaultGraph, defaultNode, type PipelineGraph } from '@/services/api/pipelineTypes'

function graphWith(count = 2): PipelineGraph {
  const graph = defaultGraph('preDisplay')
  for (let i = 0; i < count; i += 1) {
    const node = defaultNode('debug')
    node.name = `n${i}`
    node.position = { x: 100 + i * 100, y: 50 + i * 50 }
    graph.nodes.push(node)
  }
  if (count >= 2) {
    graph.edges.push({ from: graph.nodes[0].id, to: graph.nodes[1].id })
  }
  return graph
}

describe('pipelineCanvasOps', () => {
  beforeEach(() => {
    resetClipboard()
  })

  it('gridPosition 按 4 列网格排布', () => {
    expect(gridPosition(0)).toEqual({ x: 60, y: 60 })
    expect(gridPosition(3)).toEqual({ x: 750, y: 60 })
    expect(gridPosition(4)).toEqual({ x: 60, y: 170 })
  })

  it('copyNodes 复制选中节点并重置粘贴计数', () => {
    const graph = graphWith(2)
    const count = copyNodes(graph, [graph.nodes[0].id])
    expect(count).toBe(1)
    expect(clipboardSize()).toBe(1)
    const first = pasteNodes(graph)
    const second = pasteNodes(graph)
    expect(clipboardSize()).toBe(1)
    expect(first[0].position).toEqual({ x: 124, y: 74 })
    expect(second[0].position).toEqual({ x: 148, y: 98 })
  })

  it('copyNodes 使用显式画布坐标作为粘贴基线', () => {
    const graph = graphWith(1)
    const id = graph.nodes[0].id
    copyNodes(graph, [id], { [id]: { x: 0, y: 0 } })
    const pasted = pasteNodes(graph)
    expect(pasted[0].position).toEqual({ x: 24, y: 24 })
  })

  it('pasteNodes 带锚点时按组左上角定位', () => {
    const graph = graphWith(2)
    copyNodes(graph, [graph.nodes[0].id, graph.nodes[1].id])
    const pasted = pasteNodes(graph, { x: 500, y: 300 })
    expect(pasted).toHaveLength(2)
    expect(pasted[0].position).toEqual({ x: 500, y: 300 })
    expect(pasted[1].position).toEqual({ x: 600, y: 350 })
    expect(pasted[0].id).not.toBe(graph.nodes[0].id)
  })

  it('cutNodes 复制后删除节点及关联连线', () => {
    const graph = graphWith(2)
    const count = cutNodes(graph, [graph.nodes[0].id])
    expect(count).toBe(1)
    expect(graph.nodes).toHaveLength(1)
    expect(graph.edges).toHaveLength(0)
    expect(clipboardSize()).toBe(1)
  })

  it('removeNodes 只删除命中节点与相连连线', () => {
    const graph = graphWith(3)
    graph.edges.push({ from: graph.nodes[1].id, to: graph.nodes[2].id })
    const removed = removeNodes(graph, [graph.nodes[1].id])
    expect(removed).toBe(1)
    expect(graph.nodes.map((node) => node.name)).toEqual(['n0', 'n2'])
    expect(graph.edges).toHaveLength(0)
  })

  it('duplicateNodes 为新节点生成新 ID 并偏移 24px', () => {
    const graph = graphWith(1)
    const copies = duplicateNodes(graph, [graph.nodes[0].id])
    expect(copies).toHaveLength(1)
    expect(copies[0].id).not.toBe(graph.nodes[0].id)
    expect(copies[0].position).toEqual({ x: 124, y: 74 })
    expect(graph.nodes).toHaveLength(2)
  })

  it('addNode 使用节点默认参数并写入指定位置', () => {
    const graph = graphWith(0)
    const node = addNode(graph, 'inject', { x: 12, y: 34 })
    expect(node.kind).toBe('inject')
    expect(node.params).toMatchObject({ method: 'GET' })
    expect(node.position).toEqual({ x: 12, y: 34 })
    expect(graph.nodes).toContain(node)
  })

  it('removeEdge 命中返回 true，否则 false', () => {
    const graph = graphWith(2)
    const from = graph.nodes[0].id
    const to = graph.nodes[1].id
    expect(removeEdge(graph, from, to)).toBe(true)
    expect(graph.edges).toHaveLength(0)
    expect(removeEdge(graph, from, to)).toBe(false)
  })
})
