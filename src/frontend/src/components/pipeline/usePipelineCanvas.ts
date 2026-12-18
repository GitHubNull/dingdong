/**
 * 流水线画布组合式逻辑：图草稿 ↔ vue-flow 元素同步、事件接线与子模块编排。
 * 选择/剪贴板/缩放见 useCanvasSelection，右键菜单见 useCanvasMenu。
 */

import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  useVueFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type NodeDragEvent,
  type NodeMouseEvent
} from '@vue-flow/core'

import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import type { PipelineGraph, PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineDebugStore } from '@/stores/pipelineDebug'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineUi } from '@/stores/pipelineUi'
import { gridPosition } from './pipelineCanvasOps'
import {
  emptyMenuState,
  type CanvasEdge,
  type CanvasNode,
  type PipelineMenuState
} from './canvasTypes'
import { useCanvasSelection } from './useCanvasSelection'
import { useCanvasMenu } from './useCanvasMenu'

export type {
  CanvasPoint,
  CanvasNode,
  CanvasEdge,
  PipelineMenuTarget,
  PipelineMenuAction,
  PipelineMenuState
} from './canvasTypes'

export function usePipelineCanvas() {
  const { t } = useI18n()
  const graph = pipelineStore.selectedGraph
  const canvasRef = ref<HTMLElement | null>(null)
  const menu = ref<PipelineMenuState>(emptyMenuState())
  const flowNodes = ref<CanvasNode[]>([])
  const flowEdges = ref<CanvasEdge[]>([])
  const { getSelectedNodes, findNode, addSelectedNodes, viewport, setCenter } = useVueFlow()

  watch(
    () => viewport.value.zoom,
    (value) => {
      pipelineUi.setZoom(value)
    },
    { immediate: true }
  )

  function kindLabel(kind: PipelineNodeKind): string {
    return t(`pipeline.node.kinds.${kind}`)
  }

  function nodeOf(id: string) {
    return graph.value?.nodes.find((node) => node.id === id)
  }

  /** 存储图 → 画布元素；无坐标的节点按列网格自动排布（左→右流向）。 */
  function rebuild(): void {
    const current = graph.value
    if (!current) {
      flowNodes.value = []
      flowEdges.value = []
      return
    }
    const selectedId = pipelineStore.selectedNodeId.value
    flowNodes.value = current.nodes.map(
      (node, index): CanvasNode => ({
        id: node.id,
        position: node.position ?? gridPosition(index),
        data: {
          label: node.name || kindLabel(node.kind),
          kind: node.kind,
          enabled: node.enabled,
          comment: node.comment ?? '',
          text: typeof node.params.text === 'string' ? node.params.text : ''
        },
        type: 'default',
        selected: node.id === selectedId
      })
    )
    flowEdges.value = current.edges.map(
      (edge, index): CanvasEdge => ({
        id: `e-${edge.from}-${edge.to}-${index}`,
        source: edge.from,
        target: edge.to,
        animated: false
      })
    )
  }

  watch(
    () => [graph.value?.id, pipelineStore.revision.value] as const,
    () => {
      menu.value.show = false
      rebuild()
    },
    { immediate: true }
  )

  /** 图内容被外部改动时重建；不含坐标，拖拽位置由 onNodeDragStop 单独回写。 */
  const fingerprint = computed(() =>
    JSON.stringify({
      nodes: (graph.value?.nodes ?? []).map((node) => [
        node.id,
        node.name,
        node.kind,
        node.enabled,
        node.comment ?? '',
        typeof node.params.text === 'string' ? node.params.text : ''
      ]),
      edges: graph.value?.edges ?? []
    })
  )
  watch(fingerprint, rebuild)

  const selection = useCanvasSelection({ canvasRef, menu })
  const menuOps = useCanvasMenu({
    canvasRef,
    menu,
    copySelection: selection.copySelection,
    cutSelection: selection.cutSelection,
    duplicateSelection: selection.duplicateSelection,
    deleteSelection: selection.deleteSelection,
    selectAll: selection.selectAll,
    pasteClipboard: selection.pasteClipboard,
    fitCanvas: selection.fitCanvas,
    addNode: selection.addNode
  })

  function onConnect(connection: Connection): void {
    const current = graph.value
    if (!current || !connection.source || !connection.target) return
    if (connection.source === connection.target) return
    const duplicated = current.edges.some(
      (edge) => edge.from === connection.source && edge.to === connection.target
    )
    if (duplicated) return
    current.edges.push({ from: connection.source, to: connection.target })
  }

  function onNodeClick(event: NodeMouseEvent): void {
    pipelineStore.selectNode(event.node.id)
  }

  function onNodeDoubleClick(event: NodeMouseEvent): void {
    pipelineStore.selectNode(event.node.id)
    pipelineStore.setRightTab('config')
  }

  function onPaneClick(): void {
    pipelineStore.selectNode('')
  }

  function onNodeDragStop(event: NodeDragEvent): void {
    for (const dragged of event.nodes) {
      const node = nodeOf(dragged.id)
      if (node) node.position = { x: dragged.position.x, y: dragged.position.y }
    }
  }

  function onNodesChange(changes: NodeChange[]): void {
    const current = graph.value
    if (!current) return
    for (const change of changes) {
      if (change.type === 'remove') {
        const index = current.nodes.findIndex((node) => node.id === change.id)
        if (index >= 0) {
          current.nodes.splice(index, 1)
          current.edges = current.edges.filter(
            (edge) => edge.from !== change.id && edge.to !== change.id
          )
          if (pipelineStore.selectedNodeId.value === change.id) pipelineStore.selectNode('')
        }
      }
    }
  }

  function onEdgesChange(changes: EdgeChange[]): void {
    const current = graph.value
    if (!current) return
    for (const change of changes) {
      if (change.type === 'remove') {
        const match = change.id.match(/^e-(.+)-(.+)-\d+$/)
        if (!match) continue
        const [, from, to] = match
        const index = current.edges.findIndex((edge) => edge.from === from && edge.to === to)
        if (index >= 0) current.edges.splice(index, 1)
      }
    }
  }

  async function triggerInject(nodeId: string): Promise<void> {
    const current = graph.value
    if (!current) return
    try {
      const payload = JSON.parse(JSON.stringify(current)) as PipelineGraph
      const result = await pipelineStore.injectRun(payload, nodeId)
      pipelineDebugStore.pushRun('inject', payload, result)
      pipelineStore.setRightTab('debug')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(i18n.global.t('pipeline.node.injectFailed', { message }))
    }
  }

  function focusNode(nodeId: string, attempt = 0): void {
    const node = findNode(nodeId)
    if (!node) {
      if (attempt < 8) requestAnimationFrame(() => focusNode(nodeId, attempt + 1))
      return
    }
    const width = node.dimensions?.width || 104
    const height = node.dimensions?.height || 30
    const zoom = Math.min(1.5, Math.max(0.8, viewport.value.zoom))
    void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
      zoom,
      duration: 220
    })
  }

  watch(
    () => pipelineStore.selectedNodeId.value,
    (id) => {
      if (!id) return
      if (getSelectedNodes.value.some((node) => node.id === id)) return
      const node = findNode(id)
      if (node) addSelectedNodes([node])
    }
  )

  return {
    canvasRef,
    graph,
    flowNodes,
    flowEdges,
    menu,
    hasPaste: menuOps.hasPaste,
    onConnect,
    onNodeClick,
    onNodeDoubleClick,
    onPaneClick,
    onNodeDragStop,
    onNodeContextMenu: menuOps.onNodeContextMenu,
    onEdgeContextMenu: menuOps.onEdgeContextMenu,
    onPaneContextMenu: menuOps.onPaneContextMenu,
    onMenuAction: menuOps.onMenuAction,
    onMenuAddNode: menuOps.onMenuAddNode,
    onNodesChange,
    onEdgesChange,
    onDrop: selection.onDrop,
    addNode: selection.addNode,
    zoomIn: selection.zoomIn,
    zoomOut: selection.zoomOut,
    resetZoom: selection.resetZoom,
    fitView: selection.fitCanvas,
    focusNode,
    triggerInject
  }
}
