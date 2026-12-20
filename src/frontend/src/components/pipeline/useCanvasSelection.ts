/**
 * 画布选择与节点操作：选中/剪贴板/删除/缩放/新增/拖入，并接线画布快捷键。
 */

import { nextTick, type Ref } from 'vue'
import { useVueFlow } from '@vue-flow/core'

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'
import {
  addNode as addGraphNode,
  copyNodes,
  cutNodes,
  duplicateNodes,
  gridPosition,
  pasteNodes,
  removeEdge,
  removeNodes
} from './pipelineCanvasOps'
import { handleIdToPort } from './nodePorts'
import type { CanvasPoint, PipelineMenuState } from './canvasTypes'
import { flowPointFromClient } from './canvasGeometry'
import { useCanvasShortcuts } from './useCanvasShortcuts'

export interface CanvasSelectionDeps {
  canvasRef: Ref<HTMLElement | null>
  menu: Ref<PipelineMenuState>
}

export function useCanvasSelection({ canvasRef, menu }: CanvasSelectionDeps) {
  const graph = pipelineStore.selectedGraph
  const {
    nodes,
    getSelectedNodes,
    getSelectedEdges,
    findNode,
    addSelectedNodes,
    removeSelectedElements,
    zoomIn,
    zoomOut,
    zoomTo,
    fitView,
    project
  } = useVueFlow()

  function nodeOf(id: string) {
    return graph.value?.nodes.find((node) => node.id === id)
  }

  function canvasPositions(ids: string[]): Record<string, CanvasPoint> {
    const result: Record<string, CanvasPoint> = {}
    for (const id of ids) {
      const flowNode = findNode(id)
      if (flowNode) result[id] = { x: flowNode.position.x, y: flowNode.position.y }
    }
    return result
  }

  function selectedNodeIds(): string[] {
    const ids = getSelectedNodes.value.map((node) => node.id)
    if (ids.length) return ids
    // 仅选中连线时不得回退到旧节点，否则 Delete/复制会误伤此前选中的节点。
    if (getSelectedEdges.value.length) return []
    const single = pipelineStore.selectedNodeId.value
    return single && nodeOf(single) ? [single] : []
  }

  function selectAfter(ids: string[]): void {
    if (!ids.length) return
    pipelineStore.selectNode(ids[0])
    void nextTick(() => {
      const targets = []
      for (const id of ids) {
        const node = findNode(id)
        if (node) targets.push(node)
      }
      if (targets.length) addSelectedNodes(targets)
    })
  }

  function copySelection(): void {
    const current = graph.value
    if (!current) return
    const ids = selectedNodeIds()
    if (!ids.length) return
    copyNodes(current, ids, canvasPositions(ids))
  }

  function cutSelection(): void {
    const current = graph.value
    if (!current) return
    const ids = selectedNodeIds()
    if (!ids.length) return
    cutNodes(current, ids, canvasPositions(ids))
    if (ids.includes(pipelineStore.selectedNodeId.value)) pipelineStore.selectNode('')
  }

  function duplicateSelection(): void {
    const current = graph.value
    if (!current) return
    const ids = selectedNodeIds()
    if (!ids.length) return
    const copies = duplicateNodes(current, ids, canvasPositions(ids))
    selectAfter(copies.map((node) => node.id))
  }

  function pasteClipboard(anchor?: CanvasPoint): void {
    const current = graph.value
    if (!current) return
    const pasted = pasteNodes(current, anchor)
    if (pasted.length) selectAfter(pasted.map((node) => node.id))
  }

  function deleteSelection(): void {
    const current = graph.value
    if (!current) return
    const ids = selectedNodeIds()
    const edges = getSelectedEdges.value.map((edge) => ({
      from: edge.data?.from ?? edge.source,
      to: edge.data?.to ?? edge.target,
      fromPort: edge.data?.fromPort ?? handleIdToPort(edge.sourceHandle)
    }))
    let changed = false
    if (ids.length) {
      removeNodes(current, ids)
      changed = true
    }
    for (const edge of edges) {
      if (removeEdge(current, edge.from, edge.to, edge.fromPort)) changed = true
    }
    if (!changed) return
    if (ids.includes(pipelineStore.selectedNodeId.value)) pipelineStore.selectNode('')
  }

  function selectAll(): void {
    if (nodes.value.length) addSelectedNodes(nodes.value)
  }

  function clearSelection(): void {
    if (menu.value.show) {
      menu.value.show = false
      return
    }
    removeSelectedElements()
    pipelineStore.selectNode('')
  }

  function zoomInCanvas(): void {
    void zoomIn({ duration: 120 })
  }

  function zoomOutCanvas(): void {
    void zoomOut({ duration: 120 })
  }

  function resetZoomCanvas(): void {
    void zoomTo(1, { duration: 120 })
  }

  function fitCanvas(): void {
    void fitView({ padding: 0.2, duration: 120 })
  }

  useCanvasShortcuts({
    deleteSelection,
    copySelection,
    cutSelection,
    pasteClipboard: () => pasteClipboard(),
    duplicateSelection,
    selectAll,
    clearSelection,
    undo: () => {
      pipelineStore.undo()
    },
    redo: () => {
      pipelineStore.redo()
    },
    zoomIn: zoomInCanvas,
    zoomOut: zoomOutCanvas,
    resetZoom: resetZoomCanvas,
    fitView: fitCanvas,
    isBlocked: () => menu.value.show
  })

  function spawnPosition(): CanvasPoint {
    const current = graph.value
    const rect = canvasRef.value?.getBoundingClientRect()
    if (!rect || rect.width === 0) return gridPosition(current?.nodes.length ?? 0)
    const center = project({ x: rect.width / 2, y: rect.height / 2 })
    const offset = ((current?.nodes.length ?? 0) % 6) * 24
    return { x: center.x - 52 + offset, y: center.y - 15 + offset }
  }

  function addNode(kind: PipelineNodeKind, position?: CanvasPoint): void {
    const current = graph.value
    if (!current) return
    const node = addGraphNode(current, kind, position ?? spawnPosition())
    selectAfter([node.id])
  }

  function onDrop(event: DragEvent): void {
    const kind = event.dataTransfer?.getData('application/dd-pipeline-node') as
      | PipelineNodeKind
      | ''
    if (!kind) return
    const point = flowPointFromClient(canvasRef, project, event.clientX, event.clientY)
    addNode(kind, { x: point.x - 52, y: point.y - 15 })
  }

  return {
    nodeOf,
    copySelection,
    cutSelection,
    duplicateSelection,
    pasteClipboard,
    deleteSelection,
    selectAll,
    fitCanvas,
    zoomIn: zoomInCanvas,
    zoomOut: zoomOutCanvas,
    resetZoom: resetZoomCanvas,
    addNode,
    onDrop
  }
}
