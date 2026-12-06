/**
 * 底部工具栏模块入口组拖拽对齐：按住模块组拖动，松手按指针落在工具栏的
 * 左/中/右三分区吸附，经 stores/toolbarAlignment 持久化到 ui.yaml。
 * 位移小于阈值视为普通点击，不拦截按钮交互；Escape 取消本次拖拽。
 */

import { computed, onBeforeUnmount, ref } from 'vue'
import type { CSSProperties } from 'vue'

import type { ToolbarAlignment } from '@/services/api'
import { setToolbarAlignment, toolbarAlignment } from '@/stores/toolbarAlignment'

const DRAG_THRESHOLD_PX = 4
const ZONES: ToolbarAlignment[] = ['left', 'center', 'right']

export function useToolbarDragAlign() {
  const containerRef = ref<HTMLElement | null>(null)
  const dragging = ref(false)
  const dragOffset = ref(0)
  const hoverZone = ref<ToolbarAlignment | null>(null)

  let startX = 0
  let activePointer = -1
  let moved = false

  // 居中档的基础位移由 inline style 承担（拖拽时与 delta 复合，避免覆盖 CSS transform）
  const primaryStyle = computed<CSSProperties>(() => {
    const base = toolbarAlignment.value === 'center' ? '-50%' : '0px'
    if (!dragging.value) {
      return toolbarAlignment.value === 'center' ? { transform: 'translateX(-50%)' } : {}
    }
    return {
      transform: `translateX(calc(${base} + ${dragOffset.value}px))`,
      transition: 'none'
    }
  })

  function zoneOf(clientX: number): ToolbarAlignment {
    const el = containerRef.value
    if (!el) return toolbarAlignment.value
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return toolbarAlignment.value
    const ratio = (clientX - rect.left) / rect.width
    if (ratio < 1 / 3) return 'left'
    if (ratio > 2 / 3) return 'right'
    return 'center'
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return
    activePointer = event.pointerId
    startX = event.clientX
    moved = false
    dragOffset.value = 0
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('keydown', onKeyDown)
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== activePointer) return
    const delta = event.clientX - startX
    if (!moved && Math.abs(delta) < DRAG_THRESHOLD_PX) return
    moved = true
    dragging.value = true
    dragOffset.value = delta
    hoverZone.value = zoneOf(event.clientX)
  }

  function onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== activePointer) return
    if (moved) {
      const zone = zoneOf(event.clientX)
      if (zone !== toolbarAlignment.value) void setToolbarAlignment(zone)
      suppressNextClick()
    }
    cleanup()
  }

  function onPointerCancel(event: PointerEvent): void {
    if (event.pointerId !== activePointer) return
    cleanup()
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && dragging.value) cleanup()
  }

  function suppressNextClick(): void {
    window.addEventListener(
      'click',
      (event) => {
        event.stopPropagation()
        event.preventDefault()
      },
      { capture: true, once: true }
    )
  }

  function cleanup(): void {
    activePointer = -1
    moved = false
    dragging.value = false
    dragOffset.value = 0
    hoverZone.value = null
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    window.removeEventListener('keydown', onKeyDown)
  }

  onBeforeUnmount(cleanup)

  return { containerRef, dragging, dragOffset, hoverZone, primaryStyle, zones: ZONES, onPointerDown }
}
