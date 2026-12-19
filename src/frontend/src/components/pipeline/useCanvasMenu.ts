/**
 * 画布右键菜单：节点/连线/空白三类的打开与动作分发。
 */

import { ref, type Ref } from 'vue'
import {
  useVueFlow,
  type EdgeMouseEvent,
  type NodeMouseEvent
} from '@vue-flow/core'

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'
import { clipboardSize, removeEdge } from './pipelineCanvasOps'
import { handleIdToPort } from './nodePorts'
import type {
  CanvasPoint,
  PipelineMenuAction,
  PipelineMenuState,
  PipelineMenuTarget
} from './canvasTypes'
import { flowPointFromClient, pointerPosition } from './canvasGeometry'

export interface CanvasMenuDeps {
  canvasRef: Ref<HTMLElement | null>
  menu: Ref<PipelineMenuState>
  copySelection: () => void
  cutSelection: () => void
  duplicateSelection: () => void
  deleteSelection: () => void
  selectAll: () => void
  pasteClipboard: (anchor?: CanvasPoint) => void
  fitCanvas: () => void
  addNode: (kind: PipelineNodeKind, position?: CanvasPoint) => void
}

export function useCanvasMenu(deps: CanvasMenuDeps) {
  const { menu } = deps
  const graph = pipelineStore.selectedGraph
  const { findNode, addSelectedNodes, project } = useVueFlow()
  const hasPaste = ref(false)

  function nodeOf(id: string) {
    return graph.value?.nodes.find((node) => node.id === id)
  }

  function openMenu(
    target: PipelineMenuTarget,
    event: MouseEvent | TouchEvent,
    extra: Partial<PipelineMenuState>
  ): void {
    const pointer = pointerPosition(event)
    hasPaste.value = clipboardSize() > 0
    menu.value = {
      show: true,
      x: pointer.x,
      y: pointer.y,
      target,
      nodeId: extra.nodeId ?? '',
      nodeKind: extra.nodeKind ?? '',
      nodeEnabled: extra.nodeEnabled ?? true,
      edgeFrom: extra.edgeFrom ?? '',
      edgeTo: extra.edgeTo ?? '',
      edgeFromPort: extra.edgeFromPort ?? 0,
      flowPos: extra.flowPos ?? null
    }
  }

  function onNodeContextMenu(event: NodeMouseEvent): void {
    event.event.preventDefault()
    const node = nodeOf(event.node.id)
    if (!node) return
    if (!event.node.selected) {
      const flowNode = findNode(event.node.id)
      if (flowNode) addSelectedNodes([flowNode])
    }
    pipelineStore.selectNode(event.node.id)
    openMenu('node', event.event, {
      nodeId: event.node.id,
      nodeKind: node.kind,
      nodeEnabled: node.enabled
    })
  }

  function onEdgeContextMenu(event: EdgeMouseEvent): void {
    event.event.preventDefault()
    openMenu('edge', event.event, {
      edgeFrom: event.edge.data?.from ?? event.edge.source,
      edgeTo: event.edge.data?.to ?? event.edge.target,
      edgeFromPort: event.edge.data?.fromPort ?? handleIdToPort(event.edge.sourceHandle)
    })
  }

  function onPaneContextMenu(event: MouseEvent): void {
    event.preventDefault()
    const pointer = pointerPosition(event)
    openMenu('pane', event, {
      flowPos: flowPointFromClient(deps.canvasRef, project, pointer.x, pointer.y)
    })
  }

  function toggleMenuNode(): void {
    const node = nodeOf(menu.value.nodeId)
    if (node) node.enabled = !node.enabled
  }

  function onMenuAction(action: PipelineMenuAction): void {
    switch (action) {
      case 'edit':
        pipelineStore.selectNode(menu.value.nodeId)
        pipelineStore.setRightTab('config')
        break
      case 'toggle':
        toggleMenuNode()
        break
      case 'copy':
        deps.copySelection()
        break
      case 'cut':
        deps.cutSelection()
        break
      case 'duplicate':
        deps.duplicateSelection()
        break
      case 'delete-node':
        deps.deleteSelection()
        break
      case 'help': {
        const node = nodeOf(menu.value.nodeId)
        if (node) pipelineStore.openHelp(`node-${node.kind}`)
        break
      }
      case 'delete-edge':
        if (graph.value && menu.value.edgeFrom) {
          removeEdge(
            graph.value,
            menu.value.edgeFrom,
            menu.value.edgeTo,
            menu.value.edgeFromPort
          )
        }
        break
      case 'paste':
        deps.pasteClipboard(menu.value.flowPos ?? undefined)
        break
      case 'select-all':
        deps.selectAll()
        break
      case 'fit-view':
        deps.fitCanvas()
        break
    }
  }

  function onMenuAddNode(kind: PipelineNodeKind): void {
    deps.addNode(kind, menu.value.flowPos ?? undefined)
  }

  return {
    hasPaste,
    onNodeContextMenu,
    onEdgeContextMenu,
    onPaneContextMenu,
    onMenuAction,
    onMenuAddNode
  }
}
