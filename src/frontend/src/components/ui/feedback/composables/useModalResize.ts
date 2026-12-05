import { onUnmounted, ref, type Ref } from 'vue'

export interface ModalResizeLimits {
  minWidth: number
  minHeight: number
}

const DEFAULT_LIMITS: ModalResizeLimits = { minWidth: 480, minHeight: 320 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * GModal 右下角拖拽调整尺寸：以按下时 getBoundingClientRect 为基线 + delta，
 * 天然兼容 size 类、props 宽高与拖动偏移三种几何来源。
 * resizeWidth/Height 为 null 表示未手动调整，几何继续跟随 size/props。
 */
export function useModalResize(
  modalEl: Ref<HTMLElement | null>,
  limits?: Partial<ModalResizeLimits>
) {
  const min = { ...DEFAULT_LIMITS, ...limits }
  const resizeWidth = ref<number | null>(null)
  const resizeHeight = ref<number | null>(null)
  const isResizing = ref(false)

  let baseWidth = 0
  let baseHeight = 0
  let startClientX = 0
  let startClientY = 0

  function onMove(event: PointerEvent): void {
    // 与 .g-modal 的 maxWidth 95vw / max-h 90vh 约定一致
    const maxWidth = Math.round(window.innerWidth * 0.95)
    const maxHeight = Math.round(window.innerHeight * 0.9)
    resizeWidth.value = clamp(
      Math.round(baseWidth + event.clientX - startClientX),
      min.minWidth,
      maxWidth
    )
    resizeHeight.value = clamp(
      Math.round(baseHeight + event.clientY - startClientY),
      min.minHeight,
      maxHeight
    )
  }

  function endResize(): void {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', endResize)
    window.removeEventListener('pointercancel', endResize)
    isResizing.value = false
  }

  /** 结束拖拽并清空手动尺寸；关窗 / 卸载时调用 */
  function resetResize(): void {
    endResize()
    resizeWidth.value = null
    resizeHeight.value = null
  }

  function onResizeStart(event: PointerEvent): void {
    if (event.button !== 0) return
    const rect = modalEl.value?.getBoundingClientRect()
    if (!rect) return
    event.preventDefault()
    event.stopPropagation()

    baseWidth = rect.width
    baseHeight = rect.height
    startClientX = event.clientX
    startClientY = event.clientY
    isResizing.value = true

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', endResize)
    window.addEventListener('pointercancel', endResize)
  }

  onUnmounted(endResize)

  return { resizeWidth, resizeHeight, isResizing, onResizeStart, resetResize }
}
