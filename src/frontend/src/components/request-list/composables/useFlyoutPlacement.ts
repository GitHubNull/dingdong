import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type CSSProperties,
  type Ref
} from 'vue'

export const FLYOUT_PANEL_WIDTH = 300
export const FLYOUT_MAX_HEIGHT = 360
const VIEWPORT_MARGIN = 8
const ANCHOR_GAP = 2

export interface FlyoutAnchorRect {
  left: number
  right: number
  top: number
}

export interface FlyoutPlacementOptions {
  panelWidth?: number
  viewportWidth: number
  viewportHeight: number
  margin?: number
  gap?: number
  maxHeightCap?: number
}

export interface FlyoutPlacement {
  side: 'left' | 'right'
  style: CSSProperties
}

/** 计算子菜单固定定位：右侧放不下向左翻，底部越界上移，高度超限内部滚动。 */
// 面板用 fixed 定位；挂载点的祖先不得新增 transform/filter/will-change，否则会改为相对祖先定位。
export function computeFlyoutPlacement(
  anchor: FlyoutAnchorRect,
  options: FlyoutPlacementOptions
): FlyoutPlacement {
  const margin = options.margin ?? VIEWPORT_MARGIN
  const gap = options.gap ?? ANCHOR_GAP
  const viewportWidth = Math.max(0, options.viewportWidth)
  const viewportHeight = Math.max(0, options.viewportHeight)
  const desiredWidth = options.panelWidth ?? FLYOUT_PANEL_WIDTH
  const width = Math.max(120, Math.min(desiredWidth, viewportWidth - margin * 2))
  const maxHeight = Math.max(
    80,
    Math.min(options.maxHeightCap ?? FLYOUT_MAX_HEIGHT, viewportHeight - margin * 2)
  )
  const openRight = anchor.right + gap + width + margin <= viewportWidth
  const left = openRight
    ? anchor.right + gap
    : Math.max(margin, anchor.left - gap - width)
  let top = anchor.top
  if (top + maxHeight > viewportHeight - margin) {
    top = Math.max(margin, viewportHeight - margin - maxHeight)
  }
  return {
    side: openRight ? 'right' : 'left',
    style: {
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`
    }
  }
}

/** 跟踪锚点元素与视口变化，输出子菜单的固定定位样式。 */
export function useFlyoutPlacement(anchorEl: Ref<HTMLElement | null>) {
  const placement = ref<FlyoutPlacement | null>(null)
  const update = () => {
    const el = anchorEl.value
    if (!el || typeof window === 'undefined') return
    placement.value = computeFlyoutPlacement(el.getBoundingClientRect(), {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight
    })
  }
  watch(anchorEl, update, { immediate: true, flush: 'post' })
  onMounted(() => {
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
  })
  onUnmounted(() => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
  })
  const style = computed<CSSProperties>(
    () => placement.value?.style ?? { visibility: 'hidden' }
  )
  return { placement, style }
}
