export interface HexVisibleRange {
  start: number
  end: number
}

export interface HexViewportInput {
  scrollTop: number
  viewportHeight: number
  rowHeight: number
  headerHeight: number
  totalLines: number
  overscan?: number
}

/** 计算十六进制虚拟列表应渲染的行区间（含上下缓冲行）。 */
export function computeHexVisibleRange(input: HexViewportInput): HexVisibleRange {
  const total = Math.max(0, Math.floor(input.totalLines))
  const rowHeight = Math.max(0, input.rowHeight)
  if (!total || !rowHeight) return { start: 0, end: 0 }
  const overscan = Math.max(0, Math.floor(input.overscan ?? 12))
  const firstVisible = Math.floor(Math.max(0, input.scrollTop - input.headerHeight) / rowHeight)
  const visibleRows = Math.max(1, Math.ceil(Math.max(0, input.viewportHeight) / rowHeight) + 1)
  const start = Math.min(total, Math.max(0, firstVisible - overscan))
  const end = Math.max(start, Math.min(total, firstVisible + visibleRows + overscan))
  return { start, end }
}

/** 让指定数据行尽量滚动到视口垂直居中位置。 */
export function hexLineScrollTop(
  lineIndex: number,
  rowHeight: number,
  headerHeight: number,
  viewportHeight: number
): number {
  const targetTop = headerHeight + Math.max(0, lineIndex) * rowHeight
  return Math.max(0, targetTop - Math.max(0, (viewportHeight - rowHeight) / 2))
}
