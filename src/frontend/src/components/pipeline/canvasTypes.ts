/** 流水线画布类型：vue-flow 元素子集与右键菜单状态。 */

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import type { CanvasPoint } from './pipelineCanvasOps'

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
  }
  type: string
  selected?: boolean
}

export interface CanvasEdge {
  id: string
  source: string
  target: string
  animated: boolean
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
  nodeEnabled: boolean
  edgeFrom: string
  edgeTo: string
  flowPos: CanvasPoint | null
}

export function emptyMenuState(): PipelineMenuState {
  return {
    show: false,
    x: 0,
    y: 0,
    target: 'pane',
    nodeId: '',
    nodeEnabled: true,
    edgeFrom: '',
    edgeTo: '',
    flowPos: null
  }
}
