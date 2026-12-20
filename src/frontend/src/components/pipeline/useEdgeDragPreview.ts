/** 节点拖拽连线预览：拖动节点期间点亮其所有关联边，松开手后由 FlowEdge 渐隐收尾。 */

import { reactive } from 'vue'

export const DRAG_PREVIEW_FADE_MS = 320

const draggingNodeIds = reactive(new Set<string>())

function start(nodeIds: string[]): void {
  for (const id of nodeIds) {
    if (id) draggingNodeIds.add(id)
  }
}

function stop(nodeIds: string[]): void {
  for (const id of nodeIds) draggingNodeIds.delete(id)
}

function clear(): void {
  draggingNodeIds.clear()
}

function isDragging(...nodeIds: string[]): boolean {
  return nodeIds.some((id) => draggingNodeIds.has(id))
}

export function useEdgeDragPreview() {
  return { draggingNodeIds, start, stop, clear, isDragging }
}
