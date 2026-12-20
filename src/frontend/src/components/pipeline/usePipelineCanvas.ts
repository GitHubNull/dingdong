/**
 * 流水线画布组合式逻辑：图草稿 ↔ vue-flow 元素同步、事件接线与子模块编排。
 * 选择/剪贴板/缩放见 useCanvasSelection，右键菜单见 useCanvasMenu。
 */

import { computed, onBeforeUnmount, ref, watch } from 'vue'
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
import { pipelineTrace } from '@/stores/pipelineTrace'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineUi } from '@/stores/pipelineUi'
import { gridPosition } from './pipelineCanvasOps'
import {
  emptyMenuState,
  type CanvasEdge,
  type CanvasNode,
  type PipelineMenuState
} from './canvasTypes'
import { nodeHasSource, nodeHasTarget } from './nodeCatalog'
import { handleIdToPort, nodeOutputPorts, portToHandleId } from './nodePorts'
import { useCanvasSelection } from './useCanvasSelection'
import { useCanvasMenu } from './useCanvasMenu'
import { useEdgeDragPreview } from './useEdgeDragPreview'
import { useNodeClickFlow } from './useNodeClickFlow'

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
  const dragPreview = useEdgeDragPreview()
  const clickFlow = useNodeClickFlow()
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
    dragPreview.clear()
    clickFlow.clear()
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
          text: typeof node.params.text === 'string' ? node.params.text : '',
          live: node.params.listenLive === true,
          ports: nodeOutputPorts(node.kind, node.params)
        },
        type: 'default',
        selected: node.id === selectedId
      })
    )
    flowEdges.value = current.edges.map((edge, index): CanvasEdge => {
      const fromPort = edge.fromPort ?? 0
      return {
        id: `e-${index}`,
        source: edge.from,
        target: edge.to,
        sourceHandle: portToHandleId(fromPort),
        type: 'pipeline',
        animated: false,
        data: { from: edge.from, to: edge.to, fromPort }
      }
    })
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
        node.params.listenLive === true,
        typeof node.params.text === 'string' ? node.params.text : '',
        nodeOutputPorts(node.kind, node.params)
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
    // 终点节点（debug/hookOut/comment）无输出端、hookIn/comment 无输入端：兜底拒绝。
    const sourceKind = current.nodes.find((node) => node.id === connection.source)?.kind
    const targetKind = current.nodes.find((node) => node.id === connection.target)?.kind
    if (!sourceKind || !targetKind) return
    if (!nodeHasSource(sourceKind) || !nodeHasTarget(targetKind)) return
    const fromPort = handleIdToPort(connection.sourceHandle)
    const duplicated = current.edges.some(
      (edge) =>
        edge.from === connection.source &&
        (edge.fromPort ?? 0) === fromPort &&
        edge.to === connection.target
    )
    if (duplicated) return
    current.edges.push({ from: connection.source, to: connection.target, fromPort })
  }

  function onNodeClick(event: NodeMouseEvent): void {
    pipelineStore.selectNode(event.node.id)
    clickFlow.trigger([event.node.id])
  }

  function onNodeDoubleClick(event: NodeMouseEvent): void {
    pipelineStore.selectNode(event.node.id)
    clickFlow.trigger([event.node.id])
    pipelineStore.setRightTab('config')
  }

  function onPaneClick(): void {
    pipelineStore.selectNode('')
  }

  function draggedIds(event: NodeDragEvent): string[] {
    return event.nodes.length ? event.nodes.map((node) => node.id) : [event.node.id]
  }

  function onNodeDragStart(event: NodeDragEvent): void {
    dragPreview.start(draggedIds(event))
  }

  function onNodeDragStop(event: NodeDragEvent): void {
    dragPreview.stop(draggedIds(event))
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
        // 边界锚点（钩子输入/输出）不可删除。
        if (index >= 0 && current.nodes[index].kind !== 'hookIn' && current.nodes[index].kind !== 'hookOut') {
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
        const match = change.id.match(/^e-(\d+)$/)
        if (!match) continue
        const index = Number(match[1])
        if (index >= 0 && index < current.edges.length) current.edges.splice(index, 1)
      }
    }
  }

  /** 调试节点卡片尾部开关：切换实时监听（真实流量是否推送到调试面板）。 */
  function toggleDebugLive(nodeId: string): void {
    const node = nodeOf(nodeId)
    if (!node || node.kind !== 'debug') return
    node.params.listenLive = !(node.params.listenLive === true)
  }

  async function triggerInject(nodeId: string): Promise<void> {
    const current = graph.value
    if (!current) return
    try {
      const payload = JSON.parse(JSON.stringify(current)) as PipelineGraph
      const result = await pipelineStore.injectRun(payload, nodeId)
      pipelineDebugStore.pushRun('inject', payload, result)
      pipelineTrace.playTestOrInject('inject', current.id, result)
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

  onBeforeUnmount(() => {
    clickFlow.clear()
  })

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
    onNodeDragStart,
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
    triggerInject,
    toggleDebugLive
  }
}
