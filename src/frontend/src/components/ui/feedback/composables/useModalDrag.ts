import { ref, type Ref } from 'vue'

/** 页头至少露出的可回拖区域，防止整窗拖丢 */
const DRAG_MARGIN = 80

interface DragBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * GModal 页头拖动：基线 + delta（不累计 delta），偏移经 transform 作用在模态根上。
 * 边界钳制保证页头始终有一条可回抓区域。
 */
export function useModalDrag(modalEl: Ref<HTMLElement | null>) {
  const dragX = ref(0)
  const dragY = ref(0)

  let baseX = 0
  let baseY = 0
  let startClientX = 0
  let startClientY = 0
  let bounds: DragBounds | null = null
  let headerEl: HTMLElement | null = null

  function onDragMove(event: PointerEvent): void {
    if (!bounds) return
    dragX.value = clamp(baseX + event.clientX - startClientX, bounds.minX, bounds.maxX)
    dragY.value = clamp(baseY + event.clientY - startClientY, bounds.minY, bounds.maxY)
  }

  function endDrag(): void {
    if (headerEl) {
      headerEl.removeEventListener('pointermove', onDragMove)
      headerEl.removeEventListener('pointerup', endDrag)
      headerEl.removeEventListener('pointercancel', endDrag)
      headerEl.classList.remove('g-modal__header--dragging')
    }
    headerEl = null
    bounds = null
  }

  /** 结束拖动并复位偏移；关闭弹窗 / 卸载时调用 */
  function resetDrag(): void {
    endDrag()
    dragX.value = 0
    dragY.value = 0
  }

  function onDragStart(event: PointerEvent): void {
    if (event.button !== 0) return
    const target = event.target as HTMLElement | null
    // 关闭按钮与 header-actions 插槽内容保持原有交互
    if (target?.closest('button, a, input, select, textarea, [data-no-drag]')) return
    const current = event.currentTarget as HTMLElement
    const rect = modalEl.value?.getBoundingClientRect()
    if (!rect) return

    baseX = dragX.value
    baseY = dragY.value
    startClientX = event.clientX
    startClientY = event.clientY
    // 允许拖出边缘，但始终保留一条可回抓的页头区域
    bounds = {
      minX: -(rect.left + rect.width - DRAG_MARGIN),
      maxX: window.innerWidth - rect.left - DRAG_MARGIN,
      minY: -(rect.top + rect.height - DRAG_MARGIN),
      maxY: window.innerHeight - rect.top - DRAG_MARGIN
    }

    headerEl = current
    current.classList.add('g-modal__header--dragging')
    // happy-dom 等环境无 PointerEvent 捕获实现，可选调用
    current.setPointerCapture?.(event.pointerId)
    current.addEventListener('pointermove', onDragMove)
    current.addEventListener('pointerup', endDrag)
    current.addEventListener('pointercancel', endDrag)
  }

  return { dragX, dragY, onDragStart, resetDrag }
}
