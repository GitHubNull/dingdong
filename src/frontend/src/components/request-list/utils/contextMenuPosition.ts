export interface MenuSize {
  width: number
  height: number
}

export interface ViewportSize {
  width: number
  height: number
}

/** 将菜单左上角坐标收敛到视口内；菜单大于视口时贴边。 */
export function clampMenuPosition(
  x: number,
  y: number,
  size: MenuSize,
  viewport: ViewportSize,
  margin = 8
): { left: number; top: number } {
  const maxLeft = Math.max(margin, viewport.width - size.width - margin)
  const maxTop = Math.max(margin, viewport.height - size.height - margin)
  return {
    left: Math.max(margin, Math.min(x, maxLeft)),
    top: Math.max(margin, Math.min(y, maxTop))
  }
}
