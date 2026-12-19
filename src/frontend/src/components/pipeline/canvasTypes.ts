/** 流水线画布类型：vue-flow 元素子集与右键菜单状态。 */

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import type { CanvasPoint } from './pipelineCanvasOps'
import type { NodePortSpec } from './nodePorts'

export type { CanvasPoint }

export interface CanvasNode {
  id: string
  position: CanvasPoint
  data: {
    label: string
    kind: PipelineNodeKind
    enabled: boolean
    comment: string
    text: string
    /** 调试节点实时监听开关态（listenLive）。 */
    live: boolean
    /** 输出端口规格（多端口节点渲染多 Handle）。 */
    ports: NodePortSpec[]
  }
  type: string
  selected?: boolean
}

export interface CanvasEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  animated: boolean
  /** 自定义边插槽类型（#edge-pipeline → FlowEdge）。 */
  type?: string
  /** 边身份三元组（删除/复制按此定位，不用可反解的 id）。 */
  data: {
    from: string
    to: string
    fromPort: number
  }
}

export type PipelineMenuTarget = 'node' | 'edge' | 'pane'

export type PipelineMenuAction =
  | 'edit'
  | 'toggle'
  | 'copy'
  | 'cut'
  | 'duplicate'
  | 'delete-node'
  | 'help'
  | 'delete-edge'
  | 'paste'
  | 'select-all'
  | 'fit-view'

export interface PipelineMenuState {
  show: boolean
  x: number
  y: number
  target: PipelineMenuTarget
  nodeId: string
  /** 目标节点类型（边界锚点据此禁用剪切/副本/删除）。 */
  nodeKind: PipelineNodeKind | ''
  nodeEnabled: boolean
  edgeFrom: string
  edgeTo: string
  edgeFromPort: number
  flowPos: CanvasPoint | null
}

export function emptyMenuState(): PipelineMenuState {
  return {
    show: false,
    x: 0,
    y: 0,
    target: 'pane',
    nodeId: '',
    nodeKind: '',
    nodeEnabled: true,
    edgeFrom: '',
    edgeTo: '',
    edgeFromPort: 0,
    flowPos: null
  }
}
