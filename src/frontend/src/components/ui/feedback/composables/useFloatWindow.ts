/** 浮窗至少保留在视口内的可回抓区域（px） */
export const FLOAT_MARGIN = 80

export interface FloatGeometry {
  x: number
  y: number
  width: number
  height: number
}

export interface FloatLimits {
  minWidth: number
  minHeight: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function trackPointer(move: (event: PointerEvent) => void, done?: () => void): void {
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    done?.()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

/**
 * 浮窗标题栏拖动：基线 + delta 更新 x/y。
 * 允许拖出左右边缘，但钳制保证始终有一条可回抓区域；上边缘不出视口。
 */
export function startFloatDrag(event: PointerEvent, geo: FloatGeometry, done?: () => void): void {
  if (event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, a, input, select, textarea, [data-no-drag]')) return
  const startX = event.clientX
  const startY = event.clientY
  const baseX = geo.x
  const baseY = geo.y
  trackPointer(e => {
    geo.x = clamp(baseX + e.clientX - startX, -(geo.width - FLOAT_MARGIN), window.innerWidth - FLOAT_MARGIN)
    geo.y = clamp(baseY + e.clientY - startY, 0, window.innerHeight - FLOAT_MARGIN)
  }, done)
}

/** 浮窗右下角 resize handle：基线 + delta 更新 width/height，钳制最小尺寸与视口边界 */
export function startFloatResize(event: PointerEvent, geo: FloatGeometry, limits: FloatLimits, done?: () => void): void {
  if (event.button !== 0) return
  event.stopPropagation()
  event.preventDefault()
  const startX = event.clientX
  const startY = event.clientY
  const baseW = geo.width
  const baseH = geo.height
  trackPointer(e => {
    geo.width = clamp(baseW + e.clientX - startX, limits.minWidth, Math.max(limits.minWidth, window.innerWidth - geo.x))
    geo.height = clamp(baseH + e.clientY - startY, limits.minHeight, Math.max(limits.minHeight, window.innerHeight - geo.y))
  }, done)
}
