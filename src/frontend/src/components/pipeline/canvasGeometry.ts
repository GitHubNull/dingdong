/** 画布坐标辅助：屏幕坐标 ↔ 画布流坐标、指针坐标提取。 */

import type { Ref } from 'vue'
import type { CanvasPoint } from './canvasTypes'

type Project = (position: { x: number; y: number }) => { x: number; y: number }

export function flowPointFromClient(
  canvasRef: Ref<HTMLElement | null>,
  project: Project,
  clientX: number,
  clientY: number
): CanvasPoint {
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return { x: clientX, y: clientY }
  return project({ x: clientX - rect.left, y: clientY - rect.top })
}

export function pointerPosition(event: MouseEvent | TouchEvent): CanvasPoint {
  if ('clientX' in event) return { x: event.clientX, y: event.clientY }
  const touch = event.touches[0] ?? event.changedTouches[0]
  return { x: touch?.clientX ?? 0, y: touch?.clientY ?? 0 }
}
